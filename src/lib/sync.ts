import { ApiError, api } from './api';
import {
  db,
  entidadesPendientes,
  fusionarServidor,
  getMeta,
  setMeta,
  type OutboxItem,
} from './local-db';

export interface SyncSnapshot {
  pending: number;
  failed: number;
  syncing: boolean;
  lastSyncAt: number | null;
  lastError: string | null;
}

const listeners = new Set<(snapshot: SyncSnapshot) => void>();
let enCurso = false;
let snapshot: SyncSnapshot = {
  pending: 0,
  failed: 0,
  syncing: false,
  lastSyncAt: null,
  lastError: null,
};

export function getSyncSnapshot(): SyncSnapshot {
  return snapshot;
}

export function subscribeSync(
  listener: (snapshot: SyncSnapshot) => void,
): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => listeners.delete(listener);
}

function emit(): void {
  listeners.forEach((listener) => listener(snapshot));
}

async function refrescarSnapshot(): Promise<void> {
  const [pendientes, fallidos, lastSyncAt] = await Promise.all([
    db.outbox.where('estado').anyOf('pendiente', 'sincronizando').count(),
    db.outbox.where('estado').equals('error').count(),
    getMeta<number>('lastSyncAt'),
  ]);
  snapshot = { ...snapshot, pending: pendientes, failed: fallidos, lastSyncAt };
  emit();
}

function esErrorPermanente(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 408 || error.status === 429) return false;
  return error.status >= 400 && error.status < 500;
}

function backoff(intentos: number): number {
  return Math.min(30_000, 1_000 * 2 ** Math.min(intentos, 5));
}

/** Trae la verdad del servidor y la fusiona con la cola local. */
export async function pullFromServer(): Promise<void> {
  const hasta = new Date();
  const desde = new Date(hasta.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [bootstrap, comandas, mesas, ventasRes] = await Promise.all([
    api.bootstrap(),
    api.comandas(),
    api.mesas(),
    api.ventas(desde.toISOString(), hasta.toISOString(), 300),
  ]);
  await fusionarServidor(bootstrap, mesas.mesas, comandas.comandas);
  if (ventasRes.ventas.length > 0) {
    await db.ventas.bulkPut(ventasRes.ventas);
  }
}

/** Refresco parcial del salón (eventos `mesa:actualizada`). */
export async function pullMesas(): Promise<void> {
  const [{ mesas }, pendientes] = await Promise.all([
    api.mesas(),
    entidadesPendientes(),
  ]);

  await db.transaction('rw', db.mesas, async () => {
    const remotas = new Set(mesas.map((mesa) => mesa.id));
    for (const mesa of mesas) {
      if (!pendientes.has(mesa.id)) await db.mesas.put(mesa);
    }
    for (const local of await db.mesas.toArray()) {
      if (!remotas.has(local.id) && !pendientes.has(local.id)) {
        await db.mesas.delete(local.id);
      }
    }
  });
}

async function ejecutar(item: OutboxItem): Promise<void> {
  const payload = item.payload as Record<string, any>;

  switch (item.tipo) {
    case 'comanda.crear': {
      const { comanda } = await api.crearComanda(payload as any);
      await db.comandas.put(comanda);
      return;
    }

    case 'comanda.estado': {
      const { comanda } = await api.actualizarEstadoComanda(
        payload.comandaId,
        payload.estado,
      );
      await db.comandas.put(comanda);
      return;
    }

    case 'detalle.estado': {
      const { comanda } = await api.actualizarEstadoDetalle(
        payload.comandaId,
        payload.detalleId,
        payload.estado,
      );
      await db.comandas.put(comanda);
      return;
    }

    case 'mesa.crear': {
      const { mesa } = await api.crearMesa(payload.capacidad, payload.numero);
      const localId = payload.localId as string;

      await db.transaction('rw', db.mesas, db.comandas, db.outbox, async () => {
        await db.mesas.delete(localId);
        await db.mesas.put(mesa);

        const comandasLocales = await db.comandas
          .where('mesaId')
          .equals(localId)
          .toArray();
        for (const comanda of comandasLocales) {
          await db.comandas.put({
            ...comanda,
            mesaId: mesa.id,
            mesa: { id: mesa.id, numero: mesa.numero, estado: mesa.estado },
          });
        }

        // Remapea las operaciones en cola que apuntaban a la mesa local.
        const pendientes = await db.outbox.toArray();
        for (const pendiente of pendientes) {
          const p = pendiente.payload as Record<string, any>;
          let cambio = false;

          if (p.mesaId === localId) {
            p.mesaId = mesa.id;
            cambio = true;
          }
          if (p.mesaPadreId === localId) {
            p.mesaPadreId = mesa.id;
            cambio = true;
          }
          if (Array.isArray(p.mesaIds)) {
            const remapeadas = p.mesaIds.map((id: string) =>
              id === localId ? mesa.id : id,
            );
            if (remapeadas.some((id: string, index: number) => id !== p.mesaIds[index])) {
              p.mesaIds = remapeadas;
              cambio = true;
            }
          }
          if (Array.isArray(p.entidades)) {
            const entidades = p.entidades.map((id: string) =>
              id === localId ? mesa.id : id,
            );
            if (entidades.some((id: string, index: number) => id !== p.entidades[index])) {
              p.entidades = entidades;
              cambio = true;
            }
          }

          if (cambio) {
            await db.outbox.update(pendiente.id, { payload: p });
          }
        }
      });
      return;
    }

    case 'mesa.unir': {
      await api.unirMesas(payload.mesaPadreId, payload.mesaIds);
      return;
    }

    case 'mesa.desunir': {
      await api.desunirMesas(payload.mesaPadreId);
      return;
    }

    case 'checkout': {
      const { venta } = await api.checkout(payload as any);
      await db.ventas.put(venta);
      await setMeta('lastSale', { id: venta.id, total: venta.total, vendidaEn: venta.vendidaEn });
      return;
    }
  }
}

/**
 * Procesa la cola en orden de prioridad:
 * órdenes → mesas → pagos/kardex (checkout) → arqueos.
 * Es idempotente: comandas y ventas llevan UUID del cliente.
 */
export async function syncNow(): Promise<void> {
  if (enCurso) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await refrescarSnapshot();
    return;
  }

  enCurso = true;
  snapshot = { ...snapshot, syncing: true };
  emit();
  await refrescarSnapshot();

  try {
    const ahora = Date.now();
    const items = (await db.outbox.toArray())
      .filter((item) => item.estado !== 'sincronizando')
      .filter((item) => item.proximoIntento <= ahora)
      .sort((a, b) => a.prioridad - b.prioridad || a.createdAt - b.createdAt);

    for (const item of items) {
      await db.outbox.update(item.id, { estado: 'sincronizando' });
      try {
        await ejecutar(item);
        await db.outbox.delete(item.id);
        snapshot = { ...snapshot, lastError: null };
      } catch (error) {
        const mensaje = error instanceof Error ? error.message : 'Error de sincronización';

        if (esErrorPermanente(error)) {
          // El servidor rechazó la operación: se revierte el estado optimista
          // y se conserva el ítem como error para poder reintentarlo.
          await db.outbox.update(item.id, {
            estado: 'error',
            ultimoError: mensaje,
            entidades: [],
            proximoIntento: Date.now() + 60_000,
          });
          snapshot = { ...snapshot, lastError: mensaje };
        } else {
          const intentos = item.intentos + 1;
          await db.outbox.update(item.id, {
            estado: 'pendiente',
            intentos,
            ultimoError: mensaje,
            proximoIntento: Date.now() + backoff(intentos),
          });
          snapshot = { ...snapshot, lastError: mensaje };
        }
      }
      await refrescarSnapshot();
    }

    const restantes = await db.outbox.count();
    if (restantes === 0) {
      await pullFromServer();
      await setMeta('lastSyncAt', Date.now());
    }

    if (items.length > 0 && restantes === 0) {
      snapshot = { ...snapshot, lastError: null };
    }
  } catch (error) {
    snapshot = {
      ...snapshot,
      lastError: error instanceof Error ? error.message : 'Sin conexión con el API',
    };
  } finally {
    enCurso = false;
    snapshot = { ...snapshot, syncing: false };
    await refrescarSnapshot();
  }
}

/** Reintenta los ítems marcados como error (p. ej. tras corregir stock). */
export async function retryFailed(): Promise<void> {
  const fallidos = await db.outbox.where('estado').equals('error').toArray();
  await db.transaction('rw', db.outbox, async () => {
    for (const item of fallidos) {
      await db.outbox.update(item.id, {
        estado: 'pendiente',
        intentos: 0,
        proximoIntento: 0,
        ultimoError: undefined,
      });
    }
  });
  await syncNow();
}
