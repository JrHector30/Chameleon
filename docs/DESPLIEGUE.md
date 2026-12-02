# Despliegue a producción — Vercel + Firebase + GitHub

Arquitectura recomendada:

```
GitHub ──► CI (lint, build, smoke)
   │
   ├──► Vercel: SPA React + API Express serverless (/api/*)
   │        │
   │        ├──► PostgreSQL gestionado (Neon / Supabase / Cloud SQL)
   │        └──► Firestore (bus de eventos del KDS)
   │
   └──► Firebase Hosting (opcional, mismo build de Vite)
```

**Por qué Firestore:** Socket.io necesita un proceso persistente y Vercel
ejecuta el API como función serverless. El backend publica los eventos del KDS
en Firestore y las terminales se suscriben; Socket.io sigue disponible para
desarrollo local o un host persistente (Render, Railway, VPS).

---

## 1. Requisitos

- Repositorio en GitHub con el código.
- Cuenta de Vercel.
- Proyecto Firebase con Firestore habilitado.
- PostgreSQL accesible desde internet (Neon es la opción más simple).
- Node 22 (LTS), fijado en `package.json` con `"engines": { "node": "22.x" }`,
  y `npm` en local para migraciones.

---

## 2. Base de datos gestionada

1. Crea la base en Neon/Supabase y copia la cadena de conexión.
2. Para serverless añade `pgbouncer=true&connection_limit=1` y `sslmode=require`.
3. Aplica el esquema y los datos demo desde local:

```bash
$env:DATABASE_URL="postgresql://.../chameleon?sslmode=require&pgbouncer=true&connection_limit=1"
npm run db:deploy
npm run db:seed
```

> En producción cambia las credenciales demo del seed antes de abrir al público.

---

## 3. Firebase

1. Crea el proyecto en <https://console.firebase.google.com>.
2. **Authentication → Sign-in method → Anonymous**: habilitado (la terminal se
   autentica de forma anónima para leer eventos).
3. **Firestore Database**: crear en modo producción.
4. Publica reglas e índices:

```bash
npm install -g firebase-tools
firebase login
firebase use --add          # selecciona tu proyecto
firebase deploy --only firestore:rules,firestore:indexes
```

5. **Configuración del proyecto → Tus apps → Web**: copia `apiKey`,
   `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`.
6. **Cuentas de servicio → Generar nueva clave privada**. Guarda el JSON y
   conviértelo a base64 para Vercel:

```bash
# Linux/macOS
base64 -w0 service-account.json
# PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("service-account.json"))
```

El API publica en `tenants/{tenantId}/eventos`; las reglas permiten lectura solo
a usuarios autenticados y escritura solo al Admin SDK.

---

## 4. Vercel

1. **Add New Project → Import Git Repository** y selecciona el repo.
2. Framework preset: **Vite**. El `vercel.json` ya define:
   - build: `npm run db:generate && npm run build`
   - output: `dist`
   - rewrite SPA a `/index.html`
   - función catch-all `api/[...ruta].ts` para Express.
   - rewrite explícito `/api/(.*) -> /api/[...ruta]`: en este build de Vercel
     el catch-all por sí solo no captura rutas anidadas como
     `/api/ventas/resumen`; el rewrite las envía todas a la función y conserva
     la URL original para Express.
3. Variables de entorno (Production y Preview):

| Variable | Ejemplo / uso |
|---|---|
| `DATABASE_URL` | PostgreSQL con `pgbouncer=true&connection_limit=1` |
| `DEFAULT_TENANT_ID` | `11111111-1111-4111-8111-111111111111` |
| `FIREBASE_SERVICE_ACCOUNT` | JSON en base64 de la service account |
| `VITE_FIREBASE_API_KEY` | configuración web de Firebase |
| `VITE_FIREBASE_AUTH_DOMAIN` | `tu-proyecto.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `tu-proyecto` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `tu-proyecto.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | … |
| `VITE_FIREBASE_APP_ID` | … |
| `CORS_ORIGIN` | `https://tu-dominio.vercel.app` (opcional) |

4. Deploy. Verifica:

```bash
curl https://TU-APP.vercel.app/api/health
curl https://TU-APP.vercel.app/api/bootstrap -H "x-tenant-id: 11111111-1111-4111-8111-111111111111"
```

---

## 5. GitHub Actions

`.github/workflows/ci.yml` ejecuta en cada push/PR:

1. PostgreSQL 16 como servicio.
2. `npm ci` + `prisma generate`.
3. Migraciones + seed.
4. `npm run lint` y `npm run build`.
5. API en segundo plano + smoke test de Fase 2.

Configura el remoto y sube:

```bash
git init
git add .
git commit -m "feat: POS Chameleon fases 1-4 + despliegue"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/chameleon-pos.git
git push -u origin main
```

---

## 6. Firebase Hosting (opcional)

Si prefieres servir el frontend desde Firebase en lugar de Vercel:

```bash
npm run build
firebase deploy --only hosting
```

`firebase.json` publica `dist` y reescribe todo a `index.html`. En ese caso el
API sigue en Vercel y el frontend debe apuntar a él:

```env
VITE_API_URL=https://TU-APP.vercel.app
```

> Con `VITE_API_URL` configurado, el cliente llama directo al API y Socket.io
> (si se usa) se conecta a esa URL.

---

## 7. Checklist de producción

- [ ] Migraciones aplicadas con `prisma migrate deploy` (nunca `migrate dev`).
- [ ] `DATABASE_URL` con PgBouncer y `connection_limit=1`.
- [ ] Reglas de Firestore desplegadas y Anonymous Auth activo.
- [ ] `FIREBASE_SERVICE_ACCOUNT` cargado solo en el API (nunca en el frontend).
- [ ] Variables `VITE_*` revisadas: son públicas por diseño.
- [ ] Tenant demo reemplazado por datos reales.
- [ ] `/api/health` responde `{ status: "ok", db: "up", realtime: "firestore" }`.
- [ ] Una comanda de prueba aparece en el KDS y genera un documento en
      `tenants/{tenantId}/eventos`.
- [ ] Backup automático de PostgreSQL activado.

---

## 8. Problemas frecuentes en producción

### `FUNCTION_INVOCATION_FAILED` en `/api/*`

Suele ser un error de resolución de módulos en el runtime ESM de Vercel, no la
base de datos. Revisa los logs:

```bash
vercel logs TU-APP.vercel.app --json --since 30m
```

Si aparece `ERR_MODULE_NOT_FOUND: /var/task/server/db`, algún import relativo
quedó sin extensión. En este proyecto **todos** los imports del servidor usan
`.js` (aunque el archivo fuente sea `.ts`), que es lo que Node ESM espera tras
la compilación de Vercel.

### 404 de Vercel en rutas anidadas (`/api/ventas/resumen`)

El catch-all `api/[...ruta].ts` no captura más de un segmento en este build.
La solución está en `vercel.json`:

```json
{ "source": "/api/(.*)", "destination": "/api/[...ruta]" }
```

Sin ese rewrite, `/api/ventas` funciona pero `/api/ventas/resumen` devuelve el
404 de la plataforma.

### `/api/health` responde `realtime: "socket"`

El API no pudo inicializar Firebase. Verifica que `FIREBASE_SERVICE_ACCOUNT`
esté en Production (JSON en una línea o base64) y que la service account tenga
el rol `roles/datastore.user`. Un `realtime: "firestore"` confirma que las
credenciales cargaron.

### El KDS no se actualiza aunque la comanda se guardó

Comprueba en Firestore que se creó un documento en
`tenants/{tenantId}/eventos`. Si el backend escribe pero el navegador no lee:

1. Reglas de Firestore desplegadas.
2. **Anonymous Auth** habilitado en Firebase.
3. Las seis variables `VITE_FIREBASE_*` presentes **antes del build** (Vite las
   incrusta en el bundle; cambiarlas exige redeploy).

---

## 9. Seguridad pendiente antes de abrir al público

El MVP resuelve el tenant con el header `x-tenant-id`. Para producción real:

1. Implementar login (Firebase Auth o JWT propio).
2. Derivar `tenantId` del token, no del header.
3. Añadir roles (admin, cajero, mozo, cocina) y permisos por endpoint.
4. Restringir CORS al dominio final.
5. Rotar la service account y no versionar credenciales.
