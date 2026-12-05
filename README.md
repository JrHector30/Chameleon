# Chameleon POS

Sistema de gestión operativa para restaurantes y bares: **POS + KDS + Stock + Caja**,
con arquitectura local-first.

- **Frontend:** React 19 + Vite + Tailwind CSS + Lucide
- **Backend:** Node.js + Express + TypeScript
- **Datos:** PostgreSQL + Prisma ORM
- **Tiempo real:** Socket.io local; Firestore en Vercel serverless
- **Offline-first:** Dexie / IndexedDB + cola de sincronización idempotente

## Arranque rápido

Requisitos: Node.js 20+ y Docker (o un PostgreSQL local).

```bash
# 1. Base de datos
docker compose up -d

# 2. Dependencias
npm install

# 3. Esquema + datos demo
npm run db:deploy
npm run db:seed

# 4. Frontend (:3000) + API (:3001)
npm run dev
```

Abre **http://localhost:3000**. El API queda en **http://localhost:3001** y Vite
proxya `/api` y `/socket.io`.

Copia `.env.example` a `.env` si necesitas cambiar puertos, credenciales o el
tenant por defecto.

## Scripts

| Script | Descripción |
|---|---|
| `npm run dev` | Frontend (:3000) + API (:3001) en paralelo |
| `npm run dev:web` | Solo frontend (Vite :3000) |
| `npm run dev:api` | Solo API (:3001, watch) |
| `npm run dev:all` | Alias de `npm run dev` |
| `npm run build` | Build de producción del frontend |
| `npm run lint` | Typecheck (`tsc --noEmit`) |
| `npm run db:migrate` | Migraciones en desarrollo |
| `npm run db:deploy` | Aplica migraciones existentes |
| `npm run db:seed` | Datos demo (idempotente) |
| `npm run db:studio` | Prisma Studio |
| `npm run test:smoke` | Smoke test end-to-end del backend |
| `npm run test:e2e` | E2E local-first: offline → cola → reconexión → cobro |
| `npm run test:pages` | Render de los 7 módulos con datos reales |
| `npm run deploy:vercel` | Deploy del frontend + API en Vercel |
| `npm run deploy:firebase` | Build + deploy de Firebase Hosting/Firestore |

## Documentación

- [Arquitectura y estrategia transaccional](docs/ARQUITECTURA-FASE-1.md)
- [API Fase 2: mesas, comandas, KDS y checkout](docs/API-FASE-2.md)
- [Fase 3: Salón 2D, Comandar y KDS reactivos](docs/FRONTEND-FASE-3.md)
- [Fase 4: local-first, offline y cola de sincronización](docs/FASE-4-LOCAL-FIRST.md)
- [Imágenes de platos: vista cenital, composición circular y WebP](docs/IMAGENES-PLATOS.md)
- [Despliegue: Vercel + Firebase + GitHub](docs/DESPLIEGUE.md)

## Estructura

```
├── prisma/
│   ├── schema.prisma        # modelo de datos
│   ├── migrations/          # migración inicial
│   └── seed.ts              # restaurante demo
├── server/
│   ├── index.ts             # bootstrap HTTP + WebSocket
│   ├── app.ts               # Express
│   ├── db.ts                # Prisma
│   ├── realtime.ts          # rooms KDS
│   ├── lib/                 # errores, precisión, CTE de mesas
│   └── modules/             # mesas, comandas, checkout
├── scripts/
│   ├── smoke-phase2.ts      # backend end-to-end
│   ├── e2e-local-first.ts   # offline + cola de sincronización
│   └── check-pages.ts       # render de módulos
├── api/
│   └── [...ruta].ts         # función serverless de Vercel
├── src/                     # frontend React
│   ├── context/             # estado reactivo (Dexie, mesas, socket)
│   ├── lib/                 # API, sync, Firebase y mapeos
│   └── components/          # Salón, Comandar, KDS, Dashboard…
├── .github/workflows/ci.yml # CI en GitHub Actions
├── firebase.json            # Hosting + reglas Firestore
└── docs/
```

## Tenant de desarrollo

El seed crea el tenant `11111111-1111-4111-8111-111111111111`.
El API lo usa por defecto (`DEFAULT_TENANT_ID`) o el header `x-tenant-id`.
