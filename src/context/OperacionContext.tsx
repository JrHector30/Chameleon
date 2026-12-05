import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Socket } from 'socket.io-client';
import { useLiveQuery } from 'dexie-react-hooks';
import { mensajeError } from '../lib/api';
import { api } from '../lib/api';
import {
  BOOTSTRAP_ID,
  db,
  encolar,
  limpiarCacheLocal,
} from '../lib/local-db';
import {
  getSyncSnapshot,
  pullFromServer,
  pullMesas,
  retryFailed,
  subscribeSync,
  syncNow,
  type SyncSnapshot,
} from '../lib/sync';
import { crearSocket } from '../lib/realtime';
import { firebaseConfigurado, suscribirEventos } from '../lib/firebase-events';
import type {
  ApiBootstrap,
  ApiComanda,
  ApiDetalleComanda,
  ApiMesa,
  ApiVenta,
  CrearComandaPayload,
  EstadoComandaApi,
  MetodoPagoApi,
} from '../types/api';

interface OperacionContextValue {
  bootstrap: ApiBootstrap | null;
  mesas: ApiMesa[];
  comandas: ApiComanda[];
  ventas: ApiVenta[];
  loading: boolean;
  error: string | null;
  socketConnected: boolean;
  online: boolean;
  sync: SyncSnapshot;
  refresh: () => Promise<void>;
  refreshMesas: () => Promise<void>;
  crearComanda: (payload: CrearComandaPayload) => Promise<ApiComanda>;
  crearMesa: (capacidad: number, numero?: number) => Promise<ApiMesa>;
  eliminarMesa: (mesaId: string) => Promise<void>;
  unirMesas: (mesaPadreId: string, mesaIds: string[]) => Promise<void>;
  desunirMesas: (mesaPadreId: string) => Promise<void>;
  actualizarEstadoComanda: (
    comandaId: string,
    estado: EstadoComandaApi,
  ) => Promise<ApiComanda>;
  actualizarEstadoDetalle: (
    comandaId: string,
    detalleId: string,
    estado: EstadoComandaApi,
  ) => Promise<ApiComanda>;
  checkoutMesa: (mesaId: string, metodoPago: MetodoPagoApi) => Promise<ApiVenta>;
  reintentarSincronizacion: () => Promise<void>;
  descargarDatos: () => Promise<void>;
  limpiarDatosLocales: () => Promise<void>;
  mesaPorNumero: (numero: number) => ApiMesa | undefined;
  comandasDeMesa: (mesaId: string) => ApiComanda[];
}

const OperacionContext = createContext<OperacionContextValue | null>(null);

/** Ids de la mesa raíz + todas sus hijas (grupo unido). */
function idsGrupo(mesas: ApiMesa[], mesaId: string): string[] {
  const mesa = mesas.find((item) => item.id === mesaId);
  if (!mesa) return [mesaId];
  const raiz = mesa.mesaPadreId
    ? mesas.find((item) => item.id === mesa.mesaPadreId) ?? mesa
    : mesa;
  return [raiz.id, ...raiz.mesasHijas.map((hija) => hija.id)];
}

/** Recalcula el estado global de una comanda a partir de sus ítems. */
function estadoGlobal(detalles: ApiDetalleComanda[]): EstadoComandaApi {
  if (detalles.length === 0) return 'PENDIENTE';
  if (detalles.every((detalle) => detalle.estado === 'ENTREGADO')) {
    return 'ENTREGADO';
  }
  if (detalles.every((detalle) => detalle.estado !== 'PENDIENTE')) {
    return detalles.some((detalle) => detalle.estado === 'PREPARANDO')
      ? 'PREPARANDO'
      : 'LISTO';
  }
  if (detalles.some((detalle) => detalle.estado === 'PREPARANDO')) {
    return 'PREPARANDO';
  }
  return 'PENDIENTE';
}

export const OperacionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [initializado, setInitializado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [sync, setSync] = useState<SyncSnapshot>(() => getSyncSnapshot());
  // Evita numerar dos mesas nuevas con el mismo número si se crean en rápida
  // sucesión antes de que llegue el refresco del servidor.
  const ultimoNumeroMesaRef = useRef(0);

  // --- Lectura reactiva desde IndexedDB (fuente inmediata de la UI) ---
  const bootstrapRow = useLiveQuery(() => db.bootstrap.get(BOOTSTRAP_ID), []);
  const bootstrap = useMemo<ApiBootstrap | null>(() => {
    if (!bootstrapRow) return null;
    const { id: _id, ...rest } = bootstrapRow;
    return rest;
  }, [bootstrapRow]);

  const mesasLive = useLiveQuery(() => db.mesas.toArray(), []);
  const mesas = useMemo(() => {
    // El backend garantiza números únicos; si una creación local quedó
    // duplicada por un reintento, mostramos solo la primera.
    const vistos = new Set<number>();
    return (mesasLive ?? [])
      .slice()
      .sort((a, b) => a.numero - b.numero)
      .filter((mesa) => {
        if (vistos.has(mesa.numero)) return false;
        vistos.add(mesa.numero);
        return true;
      });
  }, [mesasLive]);

  const comandasLive = useLiveQuery(() => db.comandas.toArray(), []);
  const comandas = useMemo(
    () =>
      (comandasLive ?? [])
        .slice()
        .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn)),
    [comandasLive],
  );

  const ventasLive = useLiveQuery(() => db.ventas.toArray(), []);
  const ventas = useMemo(
    () =>
      (ventasLive ?? [])
        .slice()
        .sort((a, b) => b.vendidaEn.localeCompare(a.vendidaEn)),
    [ventasLive],
  );

  /** Refresco completo: servidor → IndexedDB (preserva cambios pendientes). */
  const refresh = useCallback(async () => {
    try {
      await pullFromServer();
      setError(null);
    } catch (caught) {
      setError(mensajeError(caught));
    } finally {
      setInitializado(true);
    }
  }, []);

  /** Refresco parcial de mesas (eventos Live). */
  const refreshMesas = useCallback(async () => {
    try {
      await pullMesas();
    } catch {
      // Sin red: la caché local sigue siendo válida.
    }
  }, []);

  // Carga inicial desde la caché + intento de sincronización.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Suscripción al estado de la cola de salida.
  useEffect(() => subscribeSync(setSync), []);

  // Tiempo real: Firestore en producción serverless, Socket.io en local.
  useEffect(() => {
    if (firebaseConfigurado) {
      let cancelado = false;
      let cerrar: (() => void) | undefined;

      void suscribirEventos(
        (evento) => {
          if (evento.tipo === 'comanda:creada' || evento.tipo === 'comanda:actualizada') {
            const comanda = evento.payload as ApiComanda;
            if (comanda?.id) {
              void db.comandas.put(comanda).then(() => refreshMesas());
            }
            return;
          }
          if (evento.tipo === 'mesa:actualizada') {
            void refreshMesas();
          }
        },
        setSocketConnected,
      )
        .then((unsubscribe) => {
          if (cancelado) {
            unsubscribe();
            return;
          }
          cerrar = unsubscribe;
          void refresh();
        })
        .catch(() => setSocketConnected(false));

      return () => {
        cancelado = true;
        cerrar?.();
      };
    }

    const socket: Socket = crearSocket();

    socket.on('connect', () => {
      setSocketConnected(true);
      void refresh();
    });
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on('comanda:creada', (comanda: ApiComanda) => {
      void db.comandas.put(comanda).then(() => refreshMesas());
    });
    socket.on('comanda:actualizada', (comanda: ApiComanda) => {
      void db.comandas.put(comanda).then(() => refreshMesas());
    });
    socket.on('mesa:actualizada', () => {
      void refreshMesas();
    });

    return () => {
      socket.disconnect();
    };
  }, [refresh, refreshMesas]);

  // Red: al recuperar conexión se vacía la cola en orden.
  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void syncNow();
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Reintento periódico mientras haya trabajo pendiente.
    const timer = window.setInterval(() => {
      if (getSyncSnapshot().pending > 0 && document.visibilityState === 'visible') {
        void syncNow();
      }
    }, 6000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(timer);
    };
  }, []);

  const crearComanda = useCallback(
    async (payload: CrearComandaPayload) => {
      if (!bootstrap?.caja) {
        throw new Error(
          'No hay una caja abierta. Abre un turno antes de enviar pedidos a cocina.',
        );
      }
      const mozo = bootstrap?.mozo;
      if (!mozo) {
        throw new Error('No hay un mozo configurado. Revisa el seed o inicia sesión.');
      }

      const id = crypto.randomUUID();
      const creadaEn = new Date().toISOString();
      const mesa = mesas.find((item) => item.id === payload.mesaId);
      const platos = new Map(
        (bootstrap?.platos ?? []).map((plato) => [plato.id, plato]),
      );

      const detalles: ApiDetalleComanda[] = payload.items.flatMap((item) => {
        const plato = platos.get(item.platoId);
        if (!plato) return [];
        return [
          {
            id: crypto.randomUUID(),
            cantidad: item.cantidad,
            precioUnitario: plato.precio,
            estado: 'PENDIENTE',
            notas: item.notas ?? null,
            plato: {
              id: plato.id,
              nombre: plato.nombre,
              areaDestino: plato.areaDestino,
            },
          },
        ];
      });

      const comanda: ApiComanda = {
        id,
        mesaId: payload.mesaId,
        mozoId: mozo.id,
        estado: 'PENDIENTE',
        notas: payload.notas ?? null,
        creadaEn,
        mesa: mesa ? { id: mesa.id, numero: mesa.numero, estado: 'OCUPADA' } : undefined,
        mozo: { id: mozo.id, nombre: mozo.nombre },
        detalles,
      };

      await db.transaction('rw', db.comandas, db.mesas, async () => {
        await db.comandas.put(comanda);
        const grupo = idsGrupo(mesas, payload.mesaId);
        for (const mesaId of grupo) {
          const actual = await db.mesas.get(mesaId);
          if (actual && actual.estado === 'LIBRE') {
            await db.mesas.put({ ...actual, estado: 'OCUPADA' });
          }
        }
      });

      await encolar(
        'comanda.crear',
        {
          id,
          mesaId: payload.mesaId,
          mozoId: mozo.id,
          notas: payload.notas,
          items: payload.items,
        },
        [id, payload.mesaId, ...idsGrupo(mesas, payload.mesaId)],
      );
      void syncNow();

      return comanda;
    },
    [bootstrap, mesas],
  );

  const crearMesa = useCallback(
    async (capacidad: number, numero?: number) => {
      const maxLocal =
        mesas.length > 0 ? Math.max(...mesas.map((mesa) => mesa.numero)) : 0;
      const base = Math.max(maxLocal, ultimoNumeroMesaRef.current);
      const siguiente = numero ?? (base > 0 ? base + 1 : 1);
      ultimoNumeroMesaRef.current = siguiente;
      const id = crypto.randomUUID();

      const mesaLocal: ApiMesa = {
        id,
        numero: siguiente,
        capacidad,
        estado: 'LIBRE',
        mesaPadreId: null,
        mesaPadre: null,
        mesasHijas: [],
        comandas: [],
      };

      await db.mesas.put(mesaLocal);
      await encolar('mesa.crear', { localId: id, numero: siguiente, capacidad }, [
        id,
      ]);
      void syncNow();
      return mesaLocal;
    },
    [mesas],
  );

  const eliminarMesa = useCallback(
    async (mesaId: string) => {
      const mesa = mesas.find((item) => item.id === mesaId);
      if (!mesa) throw new Error('La mesa no existe en esta terminal.');
      if (comandas.some((comanda) => comanda.mesaId === mesaId)) {
        throw new Error('La mesa tiene consumo pendiente y no puede eliminarse.');
      }
      if (mesa.mesasHijas.length > 0) {
        throw new Error('Desune las mesas del grupo antes de eliminar la principal.');
      }

      await api.eliminarMesa(mesaId);
      await db.mesas.delete(mesaId);
      await pullMesas();
    },
    [mesas, comandas],
  );

  const unirMesas = useCallback(
    async (mesaPadreId: string, mesaIds: string[]) => {
      await db.transaction('rw', db.mesas, async () => {
        const padre = await db.mesas.get(mesaPadreId);
        if (!padre) return;
        const hijas = [];
        for (const id of mesaIds) {
          if (id === mesaPadreId) continue;
          const hija = await db.mesas.get(id);
          if (!hija) continue;
          const actualizada = { ...hija, mesaPadreId };
          await db.mesas.put(actualizada);
          hijas.push({
            id: actualizada.id,
            numero: actualizada.numero,
            capacidad: actualizada.capacidad,
            estado: actualizada.estado,
          });
        }
        await db.mesas.put({ ...padre, mesasHijas: [...padre.mesasHijas, ...hijas] });
      });

      await encolar('mesa.unir', { mesaPadreId, mesaIds }, [mesaPadreId, ...mesaIds]);
      void syncNow();
    },
    [],
  );

  const desunirMesas = useCallback(
    async (mesaPadreId: string) => {
      await db.transaction('rw', db.mesas, async () => {
        const padre = await db.mesas.get(mesaPadreId);
        if (!padre) return;
        for (const hija of padre.mesasHijas) {
          const actual = await db.mesas.get(hija.id);
          if (actual) await db.mesas.put({ ...actual, mesaPadreId: null });
        }
        await db.mesas.put({ ...padre, mesasHijas: [] });
      });

      await encolar('mesa.desunir', { mesaPadreId }, [mesaPadreId]);
      void syncNow();
    },
    [],
  );

  const actualizarEstadoComanda = useCallback(
    async (comandaId: string, estado: EstadoComandaApi) => {
      const actual = await db.comandas.get(comandaId);
      if (!actual) throw new Error('Comanda no encontrada en la terminal.');

      const optimista: ApiComanda = {
        ...actual,
        estado,
        detalles: actual.detalles.map((detalle) => ({ ...detalle, estado })),
      };
      await db.comandas.put(optimista);
      await encolar('comanda.estado', { comandaId, estado }, [comandaId]);
      void syncNow();
      return optimista;
    },
    [],
  );

  const actualizarEstadoDetalle = useCallback(
    async (comandaId: string, detalleId: string, estado: EstadoComandaApi) => {
      const actual = await db.comandas.get(comandaId);
      if (!actual) throw new Error('Comanda no encontrada en la terminal.');

      const detalles = actual.detalles.map((detalle) =>
        detalle.id === detalleId ? { ...detalle, estado } : detalle,
      );
      const optimista: ApiComanda = {
        ...actual,
        detalles,
        estado: estadoGlobal(detalles),
      };

      await db.comandas.put(optimista);
      await encolar(
        'detalle.estado',
        { comandaId, detalleId, estado },
        [comandaId],
      );
      void syncNow();
      return optimista;
    },
    [],
  );

  /**
   * Cobro local-first: se aplica de inmediato en IndexedDB (mesa libre, comandas
   * cerradas) y el checkout atómico se encola para el backend.
   */
  const checkoutMesa = useCallback(
    async (mesaId: string, metodoPago: MetodoPagoApi) => {
      const caja = bootstrap?.caja;
      if (!caja) {
        throw new Error('No hay una caja abierta. Abre turno antes de cobrar.');
      }

      const grupo = idsGrupo(mesas, mesaId);
      const raiz = mesas.find((item) => item.id === mesaId)?.mesaPadreId
        ? mesas.find(
            (item) => item.id === mesas.find((m) => m.id === mesaId)?.mesaPadreId,
          )
        : mesas.find((item) => item.id === mesaId);

      const deMesa = comandas.filter((comanda) => grupo.includes(comanda.mesaId));
      if (deMesa.length === 0) {
        throw new Error('La mesa no tiene consumo pendiente de cobro.');
      }

      const items = new Map<string, { cantidad: number; nombre: string; areaDestino: 'BAR' | 'COCINA'; precio: string }>();
      let total = 0;

      for (const comanda of deMesa) {
        for (const detalle of comanda.detalles) {
          const previo = items.get(detalle.plato.id);
          items.set(detalle.plato.id, {
            cantidad: (previo?.cantidad ?? 0) + detalle.cantidad,
            nombre: detalle.plato.nombre,
            areaDestino: detalle.plato.areaDestino,
            precio: detalle.precioUnitario,
          });
          total += Number(detalle.precioUnitario) * detalle.cantidad;
        }
      }

      total = Math.round(total * 100) / 100;
      if (total <= 0) throw new Error('El total a cobrar debe ser mayor que cero.');

      const ventaId = crypto.randomUUID();
      const vendidaEn = new Date().toISOString();
      const totalStr = total.toFixed(2);

      const venta: ApiVenta = {
        id: ventaId,
        total: totalStr,
        metodoPago,
        vendidaEn,
        mesa: raiz ? { id: raiz.id, numero: raiz.numero, estado: 'LIBRE' } : null,
        detalles: [...items.entries()].map(([platoId, item]) => ({
          id: crypto.randomUUID(),
          platoId,
          cantidad: item.cantidad,
          precioUnitario: item.precio,
          subtotal: (Number(item.precio) * item.cantidad).toFixed(2),
          notas: null,
          plato: { id: platoId, nombre: item.nombre, areaDestino: item.areaDestino },
        })),
        pagos: [
          {
            id: crypto.randomUUID(),
            metodoPago,
            monto: totalStr,
            referencia: null,
          },
        ],
      };

      await db.transaction('rw', db.ventas, db.comandas, db.mesas, async () => {
        await db.ventas.put(venta);
        for (const comanda of deMesa) {
          await db.comandas.delete(comanda.id);
        }
        for (const id of grupo) {
          const mesa = await db.mesas.get(id);
          if (mesa) await db.mesas.put({ ...mesa, estado: 'LIBRE' });
        }
      });

      await encolar(
        'checkout',
        {
          id: ventaId,
          mesaId: raiz?.id ?? mesaId,
          mozoId: bootstrap?.mozo?.id,
          cajaId: caja.id,
          items: [...items.entries()].map(([platoId, item]) => ({
            platoId,
            cantidad: item.cantidad,
          })),
          pagos: [{ metodoPago, monto: totalStr }],
        },
        [ventaId, ...grupo],
      );
      void syncNow();

      return venta;
    },
    [bootstrap, comandas, mesas],
  );

  const reintentarSincronizacion = useCallback(async () => {
    setError(null);
    await retryFailed();
  }, []);

  const descargarDatos = useCallback(async () => {
    await syncNow();
    await refresh();
  }, [refresh]);

  const limpiarDatosLocales = useCallback(async () => {
    await limpiarCacheLocal();
    await refresh();
  }, [refresh]);

  const mesaPorNumero = useCallback(
    (numero: number) => mesas.find((mesa) => mesa.numero === numero),
    [mesas],
  );

  const comandasDeMesa = useCallback(
    (mesaId: string) => comandas.filter((comanda) => comanda.mesaId === mesaId),
    [comandas],
  );

  const value = useMemo<OperacionContextValue>(
    () => ({
      bootstrap,
      mesas,
      comandas,
      ventas,
      loading: !initializado,
      error,
      socketConnected,
      online,
      sync,
      refresh,
      refreshMesas,
      crearComanda,
      crearMesa,
      eliminarMesa,
      unirMesas,
      desunirMesas,
      actualizarEstadoComanda,
      actualizarEstadoDetalle,
      checkoutMesa,
      reintentarSincronizacion,
      descargarDatos,
      limpiarDatosLocales,
      mesaPorNumero,
      comandasDeMesa,
    }),
    [
      bootstrap,
      mesas,
      comandas,
      ventas,
      initializado,
      error,
      socketConnected,
      online,
      sync,
      refresh,
      refreshMesas,
      crearComanda,
      crearMesa,
      eliminarMesa,
      unirMesas,
      desunirMesas,
      actualizarEstadoComanda,
      actualizarEstadoDetalle,
      checkoutMesa,
      reintentarSincronizacion,
      descargarDatos,
      limpiarDatosLocales,
      mesaPorNumero,
      comandasDeMesa,
    ],
  );

  return (
    <OperacionContext.Provider value={value}>
      {children}
    </OperacionContext.Provider>
  );
};

export function useOperacion(): OperacionContextValue {
  const context = useContext(OperacionContext);
  if (!context) {
    throw new Error('useOperacion debe usarse dentro de <OperacionProvider>.');
  }
  return context;
}
