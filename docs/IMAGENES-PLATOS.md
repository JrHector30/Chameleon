# Imágenes de platos (vista cenital + WebP)

Flujo automático al crear o editar un plato: cualquier foto se normaliza,
se intenta convertir a vista cenital conservando el plato real, se compone
en un plato circular con borde blanco y se guarda como WebP optimizado.

## Flujo

```
Ajustes → Carta
  ├─ POST/PATCH /api/platos           → datos del plato
  └─ POST /api/platos/:id/imagen      → foto (multipart, campo "file")
        │
        ├─ Navegador: reescala a 1600 px y comprime a JPEG (< 3.2 MB)
        ├─ multer (memoria, límite IMAGE_MAX_UPLOAD_MB)
        ├─ sharp: HEIC → JPEG, EXIF, 2048 px, sin metadatos
        ├─ Gemini 2.5 Flash Image (solo modo auto) → vista cenital
        ├─ Fallback sharp → recorte circular de la foto original
        ├─ Composición 800×800: máscara circular, borde/relieve blanco,
        │  sombra suave y fondo transparente
        ├─ WebP calidad 82 (baja calidad hasta cumplir IMAGE_WEBP_MAX_KB)
        ├─ Storage local o Firebase Storage
        └─ Prisma: imagenUrl, imagenKey, imagenModo, imagenActualizada
```

El guardado de los **datos del plato es independiente de la imagen**. Si la IA
falla, el plato queda guardado y la respuesta incluye `advertencia` para que la
UI permita reintentar.

## Dependencias

```bash
npm install sharp multer heic-convert
npm install -D @types/multer
```

`@google/genai` y `firebase-admin` ya estaban en el proyecto.

## Variables de entorno

```env
# Pipeline
IMAGE_PIPELINE_MODE=auto          # auto | basic
GEMINI_API_KEY=
GEMINI_IMAGE_MODEL=gemini-2.5-flash-image
IMAGE_AI_TIMEOUT_MS=25000
IMAGE_MAX_UPLOAD_MB=12
IMAGE_OUTPUT_SIZE=800
IMAGE_PLATE_ZOOM=0.86
IMAGE_WEBP_QUALITY=82
IMAGE_WEBP_MAX_KB=180

# Storage
STORAGE_DRIVER=local              # local | firebase (Vercel usa firebase por defecto)
LOCAL_UPLOAD_DIR=./server/uploads/platos
PUBLIC_UPLOAD_BASE_URL=/uploads

# Producción
FIREBASE_SERVICE_ACCOUNT=
FIREBASE_STORAGE_BUCKET=
CDN_BASE_URL=
```

- **Sin `GEMINI_API_KEY`** el pipeline funciona igual en modo `BASICA`.
- **`IMAGE_PIPELINE_MODE=basic`** fuerza el fallback local sin llamar a Gemini.
- En **Vercel** el filesystem es efímero: configura `STORAGE_DRIVER=firebase`.
- `PUBLIC_UPLOAD_BASE_URL` puede ser `/uploads` porque Vite proxya `/uploads`
  al API en desarrollo.

## Base de datos

El modelo `Plato` incorpora:

```prisma
imagenUrl         String?
imagenKey         String?
imagenModo        String?   // CENITAL | BASICA
imagenActualizada DateTime?
```

Migración incluida: `prisma/migrations/20261205180000_plato_imagen_pipeline`.

```bash
npx prisma migrate dev       # desarrollo
npx prisma migrate deploy    # producción
npx prisma generate
```

## Firebase Storage

1. Crea el bucket y habilita lectura pública para `platos/**` (o usa
   `CDN_BASE_URL` con un CDN delante).
2. Configura `FIREBASE_SERVICE_ACCOUNT` (JSON o base64) y
   `FIREBASE_STORAGE_BUCKET`.
3. `STORAGE_DRIVER=firebase`.

Regla mínima de lectura pública:

```text
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /platos/{allPaths=**} {
      allow read: if true;
      allow write: if false; // solo el API con Admin SDK
    }
  }
}
```

## Límite de Vercel

El body de una función serverless ronda 4.5 MB. Por eso el navegador **siempre**
reduce la foto a 1600 px y la comprime a JPEG antes de crear el `FormData`.
Si el navegador no puede decodificar el formato (HEIC en Chrome), se envía el
original solo si pesa menos de 4 MB y el API lo convierte. El servidor también
rechaza archivos mayores a `IMAGE_MAX_UPLOAD_MB`.

## Probar el flujo

```bash
npm run dev            # web :3000 + api :3001
npm run lint
npm run build
npm run test:pages
```

### Prueba manual (modo básico, sin API key)

1. Ajustes → Carta y Precios → **Editar** en cualquier plato.
2. Sube una foto JPG/PNG/WebP.
3. Pulsa **Guardar cambios**.
4. Verifica que el modal muestra la vista previa circular y que al cerrar la
   lista usa la foto.
5. Edita de nuevo → **Quitar foto** para restaurar la ilustración.

### Prueba por API

```bash
curl -X POST http://localhost:3001/api/platos/<ID>/imagen \
  -H "x-tenant-id: 11111111-1111-4111-8111-111111111111" \
  -F "file=@foto.jpg"

curl -X DELETE http://localhost:3001/api/platos/<ID>/imagen \
  -H "x-tenant-id: 11111111-1111-4111-8111-111111111111"
```

Respuesta de subida:

```json
{
  "plato": { "imagenUrl": "/uploads/platos/....webp", "imagenModo": "CENITAL" },
  "imagen": {
    "modo": "CENITAL",
    "advertencia": null,
    "ancho": 800,
    "alto": 800,
    "bytes": 48000,
    "storage": "local",
    "url": "/uploads/platos/....webp"
  }
}
```

### Probar sin gastar llamadas a Gemini

```bash
IMAGE_PIPELINE_MODE=basic npm run dev
```

## Notas

- La vista cenital es **image-to-image generativo**, no reconstrucción 3D: las
  zonas ocultas en la foto original no existen. El prompt prohíbe cambiar
  ingredientes, porciones y emplatado, pero puede haber variaciones menores.
- Si eso no es aceptable para un plato concreto, usa `IMAGE_PIPELINE_MODE=basic`
  o sube una foto ya tomada desde arriba.
- La imagen anterior y su archivo de storage se eliminan al reemplazarla.
- `DishImage` cae automáticamente a `DishArtwork` si la URL falla.
- **Limpieza de fondo:** solo se aplica cuando Gemini devuelve la vista
  cenital; se detecta el plato por brillo y se aísla con una máscara elíptica
  sobre un lienzo transparente. Si no hay separación clara (plato blanco sobre
  fondo blanco), se recorta el centro (`IMAGE_PLATE_ZOOM`) para eliminar
  viñetas y esquinas oscuras.
- **Modo básico:** si no hay cuota/IA, se conserva el encuadre original de la
  foto (sin zoom ni agrandado) y solo se aplica el recorte circular con borde
  blanco fino. No se puede reconstruir la vista desde arriba sin IA.
- **Sin doble marco:** el borde blanco final es fino y no se dibuja ningún
  segundo aro; el fondo del WebP es transparente. En la UI, `DishImage` no
  añade borde, sombra ni fondo propio, y el modal usa un fondo claro neutro.
- Para forzar solo el recorte local y evitar llamadas a Gemini:
  `IMAGE_PIPELINE_MODE=basic`.
