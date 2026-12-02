# Chameleon POS — Arquitectura y Fase 1

> Documento de diseño previo a la Fase 2. Aquí se fija el contrato de datos y
> la estrategia transaccional. **No** contiene todavía controladores ni rutas.

---

## 1. Confirmación de arquitectura

```
┌──────────────────────────────────────────────────────────────┐
│                         CLIENTE (PWA)                        │
│  React 19 + Vite + Tailwind + Lucide                         │
│  ┌────────────────────┐   ┌───────────────────────────────┐  │
│  │ Estado reactivo    │   │ Dexie / IndexedDB             │  │
│  │ Salón 2D · KDS     │◄──┤ tables · menu · turnos        │  │
│  └─────────┬──────────┘   │ syncQueue (outbox)            │  │
│            │              └──────────────┬────────────────┘  │
└────────────┼─────────────────────────────┼───────────────────┘
             │ WebSocket (KDS < 100 ms)    │ REST + UUID v4
             ▼                             ▼
┌──────────────────────────────────────────────────────────────┐
│                    API Node.js + Express + TS                │
│  ┌──────────────┐  ┌────────────────┐  ┌──────────────────┐  │
│  │ Mesas/Pedidos│  │ /api/checkout  │  │ Sync dispatcher  │  │
│  └──────────────┘  │ ACID (triple)  │  └──────────────────┘  │
│                    └───────┬────────┘                        │
│  Socket.io: rooms por tenant + área (BAR | COCINA)           │
└────────────────────────────┼─────────────────────────────────┘
                             │ Prisma $transaction
                             ▼
                  ┌───────────────────────┐
                  │   PostgreSQL          │
                  │   (fuente de verdad)  │
                  └───────────────────────┘
```

**Decisiones clave**

| Tema | Decisión | Motivo |
|---|---|---|
| IDs | UUID v4 generados en el cliente | Idempotencia sin coordinación; PK = clave de deduplicación |
| Dinero | `Decimal(12,2)` | Nunca `Float` en operaciones financieras |
| Stock | `Insumo.stockActual` + `MovimientoStock` (Kardex) | Saldo rápido + auditoría inmutable |
| Unión de mesas | Auto-relación `Mesa.mesaPadreId` | Permite árbol de uniones y desacople recursivo |
| Pagos mixtos | `PagoVenta` (desglose) + `Venta.metodoPago` (principal) | Regla 1 exige desglose; el campo principal simplifica reportes |
| Sync | `SyncQueue` local (Dexie) + espejo servidor | Reconciliación auditable y reintentable |

---

## 2. Estrategia transaccional — Checkout atómico (Regla 1)

El endpoint `POST /api/checkout` ejecuta **una sola** `prisma.$transaction`.
Nada del cobro se escribe fuera de ella.

### 2.1 Aislamiento y locks

- Nivel: `ReadCommitted` + **bloqueo pesimista** de filas con
  `SELECT ... FOR UPDATE`. Es el balance correcto para horas pico: evita
  `SerializationFailure` masivos que provoca `Serializable` bajo alta contención.
- Los `Insumo` se bloquean **siempre en el mismo orden** (`ORDER BY id`) para
  eliminar deadlocks por orden de adquisición.
- `maxWait: 5_000` y `timeout: 15_000`. Si se agota, se devuelve `503` y el
  cliente deja la operación en `syncQueue` para reintentar.
- Reintento automático (máx. 3, backoff 50/150/400 ms) **solo** ante `P2034`
  (deadlock/serialization). Nunca se reintenta un error de negocio.

### 2.2 Pasos dentro de la transacción

```
BEGIN
 1. Idempotencia: SELECT Venta WHERE id = :ventaIdCliente
    → si existe, COMMIT y devolver 200 con la venta ya creada (no se duplica).
 2. Validar CajaTurno abierta y del mismo tenant.
 3. Bloquear la mesa (FOR UPDATE) y sus mesas unidas.
    → si ya está LIBRE, abortar (409 MESA_YA_LIBERADA).
 4. Agregar consumo: por cada DetalleVenta, expandir RecetaInsumo
    (cantidadPlato × cantidadRequerida), sumando por insumoId.
 5. SELECT ... FOR UPDATE de los insumos implicados, ORDER BY id.
    → si stockActual < requerido: ROLLBACK (409 STOCK_INSUFICIENTE).
 6. Crear Venta + DetalleVenta + PagoVenta.
    → validar SUM(PagoVenta.monto) = Venta.total y cada monto > 0.
 7. Por cada insumo: UPDATE stockActual -= requerido
    + INSERT MovimientoStock (cantidad negativa, stockResultante).
 8. Liberar mesa: estado = LIBRE, mesaPadreId = NULL; desacoplar
    recursivamente descendientes con CTE.
 9. Si hay efectivo: INSERT MovimientoCaja (tipo VENTA, ventaId único).
10. INSERT SyncQueue(syncStatus = SYNCED) como registro de auditoría.
COMMIT
```

Cualquier fallo en 2–10 ⇒ **rollback total**: no se asienta dinero, no se
descuenta stock, la mesa sigue ocupada.

### 2.3 Desacople recursivo de mesas (CTE)

```sql
WITH RECURSIVE unidas AS (
  SELECT id FROM mesas WHERE id = $1
  UNION ALL
  SELECT m.id FROM mesas m JOIN unidas u ON m."mesaPadreId" = u.id
)
UPDATE mesas
   SET "mesaPadreId" = NULL,
       estado = 'LIBRE',
       "updatedAt" = NOW()
 WHERE id IN (SELECT id FROM unidas);
```

### 2.4 Esqueleto de la transacción (base de la Fase 2)

```ts
await prisma.$transaction(
  async (tx) => {
    // 1. Idempotencia
    const existente = await tx.venta.findUnique({ where: { id: ventaId } });
    if (existente) return existente;

    // 2. Caja abierta
    const caja = await tx.cajaTurno.findFirst({
      where: { id: cajaId, tenantId, estado: 'ABIERTA' },
    });
    if (!caja) throw new CheckoutError('CAJA_CERRADA', 409);

    // 3. Lock de mesa
    await tx.$queryRaw`SELECT id FROM mesas WHERE id = ${mesaId} FOR UPDATE`;

    // 4-5. Explosión de receta + lock ordenado de insumos
    const consumo = agregarConsumo(detalles, recetas);
    const insumos = await tx.$queryRaw<
      { id: string; stockActual: string }[]
    >`SELECT id, "stockActual" FROM insumos
       WHERE id = ANY(${consumo.ids}::uuid[])
       ORDER BY id FOR UPDATE`;
    validarStock(insumos, consumo);

    // 6. Venta + detalle + pagos
    const venta = await tx.venta.create({ data: { ... } });

    // 7. Stock + Kardex
    for (const item of consumo.items) {
      const nuevoSaldo = restar(insumos, item);
      await tx.insumo.update({ ... });
      await tx.movimientoStock.create({ ... });
    }

    // 8. Liberar y desacoplar mesas (CTE)
    await tx.$executeRaw`WITH RECURSIVE ... UPDATE mesas ...`;

    // 9. Movimiento de caja (efectivo)
    if (pagos.some((p) => p.metodoPago === 'EFECTIVO')) {
      await tx.movimientoCaja.create({ data: { ... } });
    }

    return venta;
  },
  { isolationLevel: 'ReadCommitted', maxWait: 5000, timeout: 15000 },
);
```

### 2.5 Idempotencia de escritura

- El cliente envía `ventaId` (UUID v4). El `create` usa ese id.
- Reintento tras timeout: el paso 1 encuentra la venta y devuelve `200` con el
  mismo ticket. Si dos peticiones concurrentes pasan el paso 1, la PK produce
  `P2002` ⇒ se captura y se devuelve la venta existente (nunca `500`).
- `MovimientoCaja.ventaId` es `UNIQUE`: el ingreso de caja tampoco se duplica.

---

## 3. Local-First (Regla 2)

- Dexie guarda `tables`, `menu`, `turnos` y `syncQueue`.
- Sin red (`navigator.onLine === false`) se opera normal: cada operación se
  escribe en IndexedDB con UUID v4 y se encola.
- Al reconectar, el despachador drena en **orden estricto**:
  1. Órdenes (comandas)
  2. Pagos (ventas/checkout)
  3. Kardex (movimientos de stock derivados)
  4. Arqueos (apertura/cierre de caja)
- Cada ítem se marca `SYNCED` solo con `2xx`; con `4xx` de negocio se marca
  `FAILED` (no se reintenta a ciegas) y se muestra en el panel de incidencias.
- El servidor **recalcula** el Kardex desde la receta; el cliente nunca es
  autoridad del stock (evita manipulación y desincronización).

---

## 4. KDS en tiempo real (Regla 3)

- Al confirmar una comanda, el servidor emite por Socket.io al room
  `tenant:{tenantId}:area:{BAR|COCINA}` **después** del commit.
- El KDS calcula el semáforo con `creadaEn`: verde < 10 min, ámbar 10–20,
  rojo > 20.
- Lotes: se agrupa por `platoId` entre comandas `PENDIENTE`/`PREPARANDO` y se
  muestra el contador acumulado (`DetalleComanda` con índice
  `[platoId, estado]`).

---

## 5. Alcance de la Fase 1

| Entregable | Estado |
|---|---|
| `prisma/schema.prisma` | ✅ |
| Conexión Prisma (`server/db.ts`) | ✅ |
| Estrategia transaccional | ✅ (este documento) |
| Migración inicial + seed | ⏳ al aprobar la Fase 2 |
| Endpoints / controladores | ⏳ Fase 2 |
| Dexie / WebSocket | ⏳ Fases 3–4 |

### Variables de entorno

```env
DATABASE_URL="postgresql://chameleon:chameleon@localhost:5432/chameleon?schema=public"
GEMINI_API_KEY="..."   # opcional, solo módulos de IA
```

### Comandos

```bash
npm run db:generate    # genera el cliente Prisma
npm run db:migrate     # crea/aplica migraciones en desarrollo
npm run db:deploy      # aplica migraciones en producción
npm run db:studio      # explorador de datos
```
