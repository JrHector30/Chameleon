# Fase 4 — Local-first, cola de sincronización y modo offline

La terminal dejó de depender del backend para responder. **IndexedDB (Dexie) es
la fuente de verdad inmediata** y el servidor es el punto de convergencia.

---

## Arquitectura

```
UI (React)
   │  lee en vivo
   ▼
Dexie / IndexedDB  ──►  outbox (cola ordenada)  ──►  API Express + PostgreSQL
   ▲                                                   │
   └──────────── pull / merge ◄────────────────────────┘
```

- `src/lib/local-db.ts`: esquema Dexie, helpers y fusión servidor ↔ local.
- `src/lib/sync.ts`: cola de salida, reintentos, backoff y pull.
- `src/context/OperacionContext.tsx`: estado reactivo con `useLiveQuery`.

### Tablas locales

| Tabla | Uso |
|---|---|
| `bootstrap` | tenant, caja, mozo, carta |
| `mesas` | salón completo con uniones |
| `comandas` | comandas activas |
| `ventas` | ventas recientes (Facturas/Dashboard) |
| `outbox` | operaciones pendientes de enviar |
| `meta` | última sincronización y metadatos |

---

## Cola de salida (Regla 2)

Cada mutación se aplica primero en IndexedDB y luego se encola:

| Prioridad | Operación |
|---:|---|
| 5 | `mesa.crear` |
| 10 | `comanda.crear` |
| 20 | `comanda.estado`, `detalle.estado` |
| 25 | `mesa.unir`, `mesa.desunir` |
| 30 | `checkout` |

Orden efectivo: **órdenes → mesas → pagos/Kardex → arqueos**.

- Comandas y ventas usan **UUID v4 generado en el cliente**; el backend
  deduplica por PK y devuelve `alreadyProcessed`.
- `mesa.crear` usa un id local temporal y, al sincronizar, **remapea** las
  comandas y operaciones en cola al id real del servidor.
- Errores permanentes (4xx, salvo 408/429) se marcan como `error` y se
  reintentan manualmente; errores de red usan backoff exponencial hasta 30 s.
- Mientras una entidad tiene operaciones pendientes, el `pull` **no la pisa**
  con datos del servidor.

### Disparadores de sincronización

1. Al crear cualquier operación.
2. Al recuperar `online`.
3. Cada 6 s si la pestaña está visible y hay pendientes.
4. Manual desde **Ajustes → Terminal**.

---

## Comportamiento offline

| Acción | Sin red |
|---|---|
| Abrir mesa / crear comanda | ✅ local + cola |
| Añadir ítems y notas | ✅ |
| Unir / desunir mesas | ✅ |
| Cambiar estado de comanda/ítem (KDS) | ✅ |
| Cobrar mesa | ✅ se aplica local y se encola |
| Ver Facturas / Dashboard | ✅ con caché local |

El cobro offline deja la mesa libre de inmediato y la venta aparece en Facturas;
al reconectar, el checkout atómico se ejecuta en PostgreSQL con el mismo UUID.

---

## WebSocket y producción

- **Local / autohospedado:** Socket.io (`comanda:creada`,
  `comanda:actualizada`, `mesa:actualizada`).
- **Vercel (serverless):** el API publica los mismos eventos en Firestore y la
  terminal se suscribe con `src/lib/firebase-events.ts`. Esto evita depender de
  conexiones persistentes en una función serverless y mantiene el KDS en vivo.
- Sin configuración Firebase, todo funciona con Socket.io sin cambios.

---

## Verificación

```bash
npm run lint
npm run build
npm run test:e2e     # offline → cola → reconexión → checkout
npm run test:pages   # render de los 6 módulos
```

`test:e2e` usa Chrome headless y comprueba:

1. IndexedDB poblada desde el backend.
2. Comanda creada sin red (queda en `outbox`).
3. Al reconectar se sincroniza y aparece en el API.
4. Cobro sin red aplicado localmente.
5. Checkout sincronizado y mesa `LIBRE`.

---

## Límites conocidos

- El service worker / app-shell offline no está incluido: si se recarga la
  pestaña sin red, el navegador necesita los assets en caché HTTP.
- La sincronización corre con la pestaña abierta (no hay background sync).
- Un error permanente deja la operación en `error` con su mensaje; se reintenta
  desde **Ajustes → Terminal**.
- `Borrar caché local` elimina también la cola pendiente: úsalo solo con la
  terminal sincronizada.
