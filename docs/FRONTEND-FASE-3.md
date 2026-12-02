# Fase 3 — Frontend reactivo: Salón 2D, Comandar y KDS

El frontend dejó de ser una demo con `localStorage` para los módulos operativos.
**Salón**, **Comandar** y **Cocina (KDS)** comparten un único estado reactivo
alimentado por la API y por Socket.io.

---

## Arquitectura

```
src/
├── App.tsx                      # shell + selección de mesa + carrito
├── context/
│   └── OperacionContext.tsx     # estado global: bootstrap, mesas, comandas, socket
├── lib/
│   ├── api.ts                   # cliente HTTP tipado + errores uniformes
│   ├── realtime.ts              # socket único por terminal
│   └── pos-mapping.ts           # API → vistas (mesa, comanda, arte, semáforo)
├── types/
│   ├── api.ts                   # contratos del backend + carrito
│   └── pos.ts                   # tipos de la UI existente
└── components/
    ├── SalonView.tsx            # plano 2D, uniones, detalle y cobro
    ├── ComandarView.tsx         # carta real, carrito y envío de comanda
    └── CocinaView.tsx           # KDS por área, semáforo y lotes agregados
```

`OperacionProvider` mantiene:

- `bootstrap`: tenant, caja abierta, mozo y carta.
- `mesas`: salón completo con uniones y comandas abiertas.
- `comandas`: comandas activas, actualizadas por WebSocket.
- `socketConnected` / `online`: indicadores de conexión.
- Acciones: `crearComanda`, `crearMesa`, `unirMesas`, `desunirMesas`,
  `actualizarEstadoComanda`, `actualizarEstadoDetalle` y `checkoutMesa`.

No hay polling: la UI se actualiza con `comanda:creada`, `comanda:actualizada`
y `mesa:actualizada`. La latencia medida en el smoke test es de ~20–50 ms.

---

## Salón 2D

- Plano con patrón de cuadrícula y mesas como tarjetas de estado:
  **libre**, **ocupada** y **por cobrar**.
- Las mesas unidas se dibujan dentro de un contenedor punteado con su grupo
  (`Mesa 11 + 12`).
- Panel lateral con el consumo del grupo: comandas, ítems, estado del KDS,
  total y tiempo de la comanda más antigua.
- **Unir mesas**: activa el modo, selecciona 2+ mesas y confirma. La primera es
  la raíz del grupo.
- **Desunir**: libera las hijas directas del grupo.
- **Cobrar**: reúne el consumo de toda la raíz + hijas y ejecuta el checkout
  atómico con el método de pago elegido.
- **Nueva mesa**: crea una mesa real en PostgreSQL.

### Reglas de unión cubiertas

- Si la comanda se toma en una mesa hija, **todo el grupo** pasa a ocupado.
- El checkout de la raíz cierra también las comandas de las hijas y desacopla
  recursivamente el árbol.
- El servidor rechaza uniones cíclicas (`UNION_CICLICA`).

---

## Comandar

- Carta real desde `GET /api/bootstrap` (13 platos del seed).
- Categorías e ilustraciones derivadas del nombre del plato.
- Carrito local por terminal; los precios siempre se leen de la base de datos.
- Selector de mesa con marca `(unida)` para hijas de un grupo.
- Bloque **“Ya consumido en mesa”** con el consumo previo del grupo.
- Notas por plato que viajan al KDS.
- **Enviar Orden** crea la comanda (idempotente por UUID en el backend).
- **Cobrar mesa** ejecuta el checkout con el método seleccionado.
- El IGV se muestra como incluido: los precios del seed son finales.

---

## KDS (Cocina)

- Dos áreas independientes: **Cocina** y **Bar**.
- Vistas **Comandas** y **Lotes agregados**.
- **Semáforo de tiempos** (Regla 3):
  - verde: menos de 10 minutos,
  - ámbar: 10–20 minutos,
  - rojo: más de 20 minutos.
- **Lotes**: suma cantidades por plato entre todas las comandas activas del
  área, indicando en cuántas comandas aparece y la antigüedad del lote.
- Acciones por comanda: iniciar, pausar, marcar lista y entregar.
- Acción por ítem: alterna `LISTO` / `PREPARANDO` y recalcula el estado global.
- Los cambios se propagan al salón por WebSocket.

---

## Métodos de pago

La UI usa los métodos del backend: `EFECTIVO`, `TARJETA`, `YAPE` y `PLIN`.
El efectivo genera movimiento de caja; todos los métodos quedan en `PagoVenta`.

---

## Arranque

```bash
docker compose up -d
npm run db:deploy
npm run db:seed
npm run dev:all
```

- Web: <http://localhost:3000>
- API: <http://localhost:3001>
- Vite proxya `/api` y `/socket.io`.

Si el backend no está disponible, la app muestra un aviso y mantiene la última
información recibida; al reconectar refresca mesas y comandas.

---

## Verificación

```bash
npm run lint      # TypeScript estricto
npm run build     # build de producción
npm run test:smoke
```

El smoke test cubre el backend completo, incluido WebSocket del KDS, uniones,
checkout atómico y rollback. Además se probó manualmente:

- comanda creada en mesa hija de una unión → checkout de la raíz,
- cierre de la comanda hija y liberación de ambas mesas,
- bootstrap con 6 categorías y 13 platos reales.

> Los módulos **Dashboard**, **Facturas** y **Ajustes** siguen usando datos de
> demostración para sus métricas y facturas; su conexión a ventas reales queda
> para las siguientes fases. La ocupación y las comandas activas del Dashboard
> ya son reales.
