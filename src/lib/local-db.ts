import Dexie, { type Table } from 'dexie';
import type { ApiBootstrap, ApiComanda, ApiMesa, ApiVenta } from '../types/api';

/**
 * Capa local-first (Regla 2).
 *
 * IndexedDB es la fuente de verdad inmediata de la terminal: la UI siempre lee
 * de aquí, incluso sin red. Las mutaciones se aplican de forma optimista y se
 * encolan en `outbox` para sincronizarse con el backend en orden.
 */

export type OutboxTipo =
  | 'comanda.crear'
  | 'comanda.estado'
  | 'detalle.estado'
  | 'mesa.crear'
  | 'mesa.unir'
  | 'mesa.desunir'
  | 'checkout';

/** Orden de sincronización: órdenes → mesas → pagos/kardex → arqueos. */
export const PRIORIDAD: Record<OutboxTipo, number> = {
  'mesa.crear': 5,
  'comanda.crear': 10,
  'comanda.estado': 20,
  'detalle.estado': 20,
  'mesa.unir': 25,
  'mesa.desunir': 25,
  checkout: 30,
};

export type OutboxEstado = 'pendiente' | 'sincronizando' | 'error';

export interface OutboxItem {
  id: string;
  tipo: OutboxTipo;
  prioridad: number;
  payload: Record<string, unknown>;
  /** Entidades afectadas: sirven para preservar estado optimista al refrescar. */
  entidades: string[];
  createdAt: number;
  intentos: number;
  proximoIntento: number;
  estado: OutboxEstado;
  ultimoError?: string;
}

export interface LocalMeta {
  key: string;
  value: unknown;
  updatedAt: number;
}

export type LocalBootstrap = ApiBootstrap & { id: string };

class ChameleonDB extends Dexie {
  bootstrap!: Table<LocalBootstrap, string>;
  mesas!: Table<ApiMesa, string>;
  comandas!: Table<ApiComanda, string>;
  ventas!: Table<ApiVenta, string>;
  outbox!: Table<OutboxItem, string>;
  meta!: Table<LocalMeta, string>;

  constructor() {
    super('chameleon_pos_v2');
    this.version(1).stores({
      bootstrap: 'id',
      mesas: 'id, numero, estado, mesaPadreId',
      comandas: 'id, mesaId, estado, creadaEn',
      ventas: 'id, mesaId, vendidaEn',
      outbox: 'id, tipo, prioridad, estado, proximoIntento, createdAt',
      meta: 'key',
    });
  }
}

export const db = new ChameleonDB();

export const BOOTSTRAP_ID = 'default';

export async function guardarBootstrap(bootstrap: ApiBootstrap): Promise<void> {
  await db.bootstrap.put({ id: BOOTSTRAP_ID, ...bootstrap });
}

export async function getBootstrapLocal(): Promise<ApiBootstrap | null> {
  const row = await db.bootstrap.get(BOOTSTRAP_ID);
  if (!row) return null;
  const { id: _id, ...bootstrap } = row;
  return bootstrap;
}

export async function upsertMesa(mesa: ApiMesa): Promise<void> {
  await db.mesas.put(mesa);
}

export async function upsertComanda(comanda: ApiComanda): Promise<void> {
  await db.comandas.put(comanda);
}

export async function upsertVenta(venta: ApiVenta): Promise<void> {
  await db.ventas.put(venta);
}

export async function encolar(
  tipo: OutboxTipo,
  payload: Record<string, unknown>,
  entidades: string[],
): Promise<OutboxItem> {
  const item: OutboxItem = {
    id: crypto.randomUUID(),
    tipo,
    prioridad: PRIORIDAD[tipo],
    payload,
    entidades,
    createdAt: Date.now(),
    intentos: 0,
    proximoIntento: 0,
    estado: 'pendiente',
  };
  await db.outbox.add(item);
  return item;
}

/** Entidades con cambios pendientes: no se deben pisar con datos del servidor. */
export async function entidadesPendientes(): Promise<Set<string>> {
  const items = await db.outbox.toArray();
  return new Set(items.flatMap((item) => item.entidades));
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value, updatedAt: Date.now() });
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const row = await db.meta.get(key);
  return row ? (row.value as T) : null;
}

/**
 * Reemplaza la caché con la verdad del servidor, preservando únicamente las
 * entidades que tienen operaciones pendientes en la cola.
 */
export async function fusionarServidor(
  bootstrap: ApiBootstrap,
  mesas: ApiMesa[],
  comandas: ApiComanda[],
): Promise<void> {
  const pendientes = await entidadesPendientes();

  await db.transaction('rw', db.bootstrap, db.mesas, db.comandas, async () => {
    await guardarBootstrap(bootstrap);

    const mesasRemotas = new Set(mesas.map((mesa) => mesa.id));
    for (const mesa of mesas) {
      if (!pendientes.has(mesa.id)) await db.mesas.put(mesa);
    }
    for (const local of await db.mesas.toArray()) {
      if (!mesasRemotas.has(local.id) && !pendientes.has(local.id)) {
        await db.mesas.delete(local.id);
      }
    }

    const comandasRemotas = new Set(comandas.map((comanda) => comanda.id));
    for (const comanda of comandas) {
      if (!pendientes.has(comanda.id)) await db.comandas.put(comanda);
    }
    for (const local of await db.comandas.toArray()) {
      if (!comandasRemotas.has(local.id) && !pendientes.has(local.id)) {
        await db.comandas.delete(local.id);
      }
    }
  });
}

export async function limpiarCacheLocal(): Promise<void> {
  await db.transaction(
    'rw',
    [db.bootstrap, db.mesas, db.comandas, db.ventas, db.outbox, db.meta],
    async () => {
      await Promise.all([
        db.bootstrap.clear(),
        db.mesas.clear(),
        db.comandas.clear(),
        db.ventas.clear(),
        db.outbox.clear(),
        db.meta.clear(),
      ]);
    },
  );
}
