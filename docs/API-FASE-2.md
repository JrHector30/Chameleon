# API Chameleon POS — Fase 2 (Core Backend)

API REST + WebSocket para salón, comandas y checkout atómico.
Base: `http://localhost:3001` (Vite proxya `/api` y `/socket.io` en `:3000`).

---

## Arranque

```bash
docker compose up -d          # PostgreSQL 16 en localhost:5432
npm install
npm run db:deploy             # aplica prisma/migrations
npm run db:seed               # datos del restaurante demo
npm run dev:all               # Vite :3000 + API :3001
```

- `npm run dev:api` levanta solo el API.
- `npm run test:smoke` valida el flujo completo contra una API en marcha.
- El seed usa UUIDs fijos (tenant, caja, mesas, platos), reutilizables en pruebas.

### Tenant

Todas las rutas (excepto `/api/health`) requieren:

```http
x-tenant-id: 11111111-1111-4111-8111-111111111111
```

Si se omite, se usa `DEFAULT_TENANT_ID` del `.env` (solo para desarrollo).
Esto se reemplazará por el tenant del JWT cuando exista login.

---

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Estado del API y de la DB |
| GET | `/api/bootstrap` | Tenant, caja abierta, mozo y carta para arrancar la terminal |
| GET | `/api/mesas?estado=` | Salón con uniones y comandas abiertas |
| POST | `/api/mesas` | `{ "numero"?: number, "capacidad": number }` |
| GET | `/api/mesas/:id` | Detalle de una mesa |
| PATCH | `/api/mesas/:id/estado` | `{ "estado": "LIBRE\|OCUPADA\|PAGANDO" }` |
| POST | `/api/mesas/:id/unir` | `{ "mesaIds": ["uuid", ...] }` |
| POST | `/api/mesas/:id/desunir` | Desune las hijas directas |
| POST | `/api/comandas` | Toma de pedido (idempotente por `id`) |
| GET | `/api/comandas?estado=&area=` | Comandas activas (o filtradas) |
| GET | `/api/comandas/kds/lotes?area=COCINA` | Lotes agregados del KDS |
| GET | `/api/comandas/:id` | Detalle |
| PATCH | `/api/comandas/:id/estado` | Estado global de la comanda |
| PATCH | `/api/comandas/:id/detalles/:detalleId/estado` | Estado por ítem |
| POST | `/api/checkout` | Cobro atómico ACID |
| GET | `/api/ventas?desde=&hasta=&limit=` | Ventas del periodo con detalle y pagos |
| GET | `/api/ventas/resumen?desde=&hasta=` | Totales, tickets, medios de pago y top platos |
| GET | `/api/platos` | Carta con categoría |
| POST | `/api/platos` | Crear plato |
| PATCH | `/api/platos/:id` | Precio, disponibilidad, categoría o área |

### Bootstrap de la terminal

```http
GET /api/bootstrap
```

Devuelve tenant, turno de caja abierto, mozo por defecto y la carta completa.
El frontend lo usa para arrancar sin depender de datos de demostración.

```json
{
  "tenant": { "id": "...", "nombre": "Chameleon Demo" },
  "caja": { "id": "...", "usuarioId": "...", "montoApertura": "100", "abiertaEn": "..." },
  "mozo": { "id": "...", "nombre": "Javier Mozo" },
  "categorias": [{ "id": "...", "nombre": "Sopas", "orden": 1 }],
  "platos": [
    {
      "id": "...",
      "nombre": "Sopa de casa",
      "precio": "18",
      "disponible": true,
      "areaDestino": "COCINA",
      "categoriaId": "..."
    }
  ]
}
```

### Crear comanda

```http
POST /api/comandas
Content-Type: application/json

{
  "id": "uuid-opcional-generado-en-cliente",
  "mesaId": "77777777-7777-4777-8777-777777777701",
  "mozoId": "22222222-2222-4222-8222-222222222203",
  "notas": "Cliente alérgico al maní",
  "items": [
    { "platoId": "55555555-5555-4555-8555-555555555501", "cantidad": 2, "notas": "Sin sal" },
    { "platoId": "55555555-5555-4555-8555-555555555509", "cantidad": 2 }
  ]
}
```

Respuesta `201` (`200` si el UUID ya existía):

```json
{
  "comanda": {
    "id": "...",
    "estado": "PENDIENTE",
    "mesa": { "id": "...", "numero": 1, "estado": "OCUPADA" },
    "detalles": [
      {
        "id": "...",
        "cantidad": 2,
        "precioUnitario": "18",
        "estado": "PENDIENTE",
        "plato": { "id": "...", "nombre": "Sopa de casa", "areaDestino": "COCINA" }
      }
    ]
  },
  "created": true
}
```

> Los precios se leen siempre de la base de datos; el cliente no los envía.

### Checkout atómico

```http
POST /api/checkout
Content-Type: application/json

{
  "id": "uuid-opcional-generado-en-cliente",
  "mesaId": "77777777-7777-4777-8777-777777777701",
  "mozoId": "22222222-2222-4222-8222-222222222203",
  "cajaId": "33333333-3333-4333-8333-333333333301",
  "clienteDoc": "12345678",
  "items": [
    { "platoId": "55555555-5555-4555-8555-555555555501", "cantidad": 2 },
    { "platoId": "55555555-5555-4555-8555-555555555509", "cantidad": 2 }
  ],
  "pagos": [
    { "metodoPago": "EFECTIVO", "monto": 36 },
    { "metodoPago": "TARJETA", "monto": 20, "referencia": "POS-001" }
  ]
}
```

Dentro de una única `prisma.$transaction`:

1. Idempotencia por `Venta.id` (UUID del cliente).
2. Caja existente y `ABIERTA`.
3. `SELECT ... FOR UPDATE` de la mesa.
4. Explosión de receta y **lock ordenado por `insumoId`**.
5. Venta + `DetalleVenta` + `PagoVenta`.
6. Descuento de stock + insert de Kardex (`MovimientoStock`).
7. Liberación y desacople recursivo de mesas unidas (CTE).
8. `MovimientoCaja` por el efectivo.

Si cualquier paso falla → **rollback total**. Reintentos automáticos solo ante
`P2034` (deadlock), con backoff 50/150 ms.

La respuesta incluye `alreadyProcessed`:

- `201` → cobro nuevo.
- `200` + `alreadyProcessed: true` → el UUID ya estaba asentado (reintento offline).

### KDS en tiempo real

Conectar:

```ts
import { io } from 'socket.io-client';

const socket = io('http://localhost:3001', {
  transports: ['websocket'],
  query: { tenantId: TENANT, area: 'COCINA' }, // BAR | COCINA
});
```

Eventos emitidos tras el commit:

| Evento | Room | Payload |
|---|---|---|
| `comanda:creada` | `tenant:{id}` y `tenant:{id}:kds:{area}` | Comanda con detalles |
| `comanda:actualizada` | Ídem | Comanda con estado recalculado |
| `mesa:actualizada` | `tenant:{id}` | Mesa liberada/actualizada |

También se puede enviar `socket.emit('join', { tenantId, area })` después de conectar.

---

## Errores

Formato uniforme:

```json
{
  "error": {
    "code": "STOCK_INSUFICIENTE",
    "message": "No hay stock suficiente para completar la venta.",
    "details": { "insumos": [{ "nombre": "Mantequilla", "requerido": "0.600", "disponible": "0.150" }] }
  }
}
```

| HTTP | Código | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body/query inválido |
| 400 | `PAGOS_NO_CUADRAN` | Σ pagos ≠ total |
| 400 | `PAGO_INVALIDO` | Pago ≤ 0 |
| 404 | `MESA_NO_ENCONTRADA` | Mesa inexistente o de otro tenant |
| 404 | `PLATO_NO_ENCONTRADO` | Plato inexistente |
| 404 | `CAJA_NO_ENCONTRADA` | Caja inexistente |
| 409 | `MESA_LIBRE` | Se intenta cobrar una mesa sin consumo |
| 409 | `STOCK_INSUFICIENTE` | Rollback por inventario |
| 409 | `PLATO_NO_DISPONIBLE` | Plato deshabilitado |
| 409 | `CAJA_CERRADA` | Turno cerrado |
| 409 | `UNION_CICLICA` | Unión de mesas inválida |
| 503 | `DB_UNAVAILABLE` | Sin conexión a PostgreSQL |
| 503 | `TRANSACTION_CONFLICT` | Deadlock tras 3 intentos |

---

## Estructura

```
server/
├── index.ts                 # HTTP + Socket.io + shutdown
├── app.ts                   # Express, middlewares y rutas
├── db.ts                    # Prisma singleton
├── realtime.ts              # rooms y emisión de eventos
├── lib/
│   ├── errors.ts            # AppError + helpers
│   ├── async-handler.ts
│   ├── precision.ts         # Decimal: dinero y cantidades
│   ├── mesa-tree.ts         # CTE de desacople y detección de ciclos
│   ├── tenant.ts
│   └── validation.ts        # Zod → 400 uniforme
├── middleware/error-handler.ts
└── modules/
    ├── mesas/               # schemas + service + routes
    ├── comandas/            # pedidos + KDS
    └── checkout/            # transacción ACID
```

## Reportes y carta

```http
GET /api/ventas?desde=2026-12-01T00:00:00-05:00&hasta=2026-12-02T00:00:00-05:00
GET /api/ventas/resumen?desde=...&hasta=...
```

`/api/ventas` devuelve las ventas con `correlativo`, `pagos` y `detalles`.
`/api/ventas/resumen` agrega total, tickets, ticket promedio, medios de pago,
top de platos y ventas por hora (lo usan Dashboard y Facturas).

```http
PATCH /api/platos/:id
Content-Type: application/json

{ "precio": "19.50", "disponible": false }
```

La carta editable de **Ajustes** usa `GET /api/platos`, `POST /api/platos` y
`PATCH /api/platos/:id`; los cambios se reflejan en Comandar tras el refresh.

## Verificación

```bash
npm run test:smoke
```

Cubre: health, salón, comanda idempotente, evento WebSocket, agrupación KDS,
checkout con pagos mixtos, Kardex, caja, reintento idempotente, rollback por
stock, pagos descuadrados y desacople recursivo de mesas unidas.

> Nota: la suite se ejecutó también contra un PostgreSQL embebido (PGlite) en
> modo de prueba; en local usa `docker compose`.
