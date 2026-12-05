import { createRequire } from 'node:module';
import process from 'node:process';
import { GoogleGenAI } from '@google/genai';
import sharp from 'sharp';

/**
 * Pipeline de imagen de platos.
 *
 * 1. Normaliza la entrada (HEIC/HEIF → JPEG, EXIF, límite de tamaño).
 * 2. En modo `auto` pide a Gemini una vista cenital conservando el plato real.
 * 3. Compone el plato circular con borde/relieve blanco y sombra suave.
 * 4. Optimiza a WebP de bajo peso.
 *
 * Si Gemini falla o `IMAGE_PIPELINE_MODE=basic`, se usa la foto original como
 * fallback (`BASICA`). El guardado del plato nunca depende del paso de IA.
 */

const require = createRequire(import.meta.url);
type HeicConvert = (options: {
  buffer: Buffer | ArrayBuffer;
  format: 'JPEG' | 'PNG';
  quality?: number;
}) => Promise<ArrayBuffer>;
const heicConvert = require('heic-convert') as HeicConvert;

export type ModoImagen = 'CENITAL' | 'BASICA';

export interface ResultadoImagen {
  buffer: Buffer;
  modo: ModoImagen;
  advertencia: string | null;
  ancho: number;
  alto: number;
}

const PROMPT_CENITAL = [
  'Transform this photo into a strict, perfectly vertical 90-degree top-down',
  '(overhead, bird\'s-eye) food photograph. The camera must be directly above the',
  'plate with the lens perpendicular to the table: no oblique angle, no tilt, no',
  'side perspective and no remaining inclination. Reconstruct the dish as seen',
  'straight from above and reframe the food from that exact overhead angle.',
  'Preserve identically: the same ingredients, same colors, same textures, same',
  'portion size, same garnishes, same sauces and same plating arrangement.',
  'Do not add, remove, replace or invent any food. Do not change the recipe.',
  'Remove hands, arms, cutlery, glasses, napkins, packaging and the original',
  'table background. Place the dish centered inside a clean circular white',
  'ceramic plate with a plain subtle white rim, the plate forming a perfect',
  'circle that fills about 85% of the frame.',
  'Background: clean, bright, neutral light surface (white or very light warm',
  'gray). Absolutely no black background, no dark backdrop, no dark vignette,',
  'no blackened corners, no spotlight falloff, no heavy shadows and no dark',
  'border around the image. Even, soft studio lighting across the whole frame.',
  'Photorealistic, sharp focus, high detail, square 1:1 composition.',
  'No text, no labels, no watermark, no hands, no people, no double frame.',
].join(' ');

function numeroEnv(nombre: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[nombre]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, Math.round(raw)));
}

function outputSize(): number {
  return numeroEnv('IMAGE_OUTPUT_SIZE', 800, 256, 1600);
}

function webpQuality(): number {
  return numeroEnv('IMAGE_WEBP_QUALITY', 82, 40, 95);
}

function maxWebpBytes(): number {
  return numeroEnv('IMAGE_WEBP_MAX_KB', 180, 40, 900) * 1024;
}

function aiTimeoutMs(): number {
  return numeroEnv('IMAGE_AI_TIMEOUT_MS', 25_000, 3_000, 120_000);
}

/** Zoom central: recorta viñetas/fondos oscuros antes de enmascarar el plato. */
function zoomPlato(): number {
  const raw = Number(process.env.IMAGE_PLATE_ZOOM);
  if (!Number.isFinite(raw)) return 0.86;
  return Math.min(1, Math.max(0.6, raw));
}

function modoPipeline(): 'auto' | 'basic' {
  return process.env.IMAGE_PIPELINE_MODE?.trim().toLowerCase() === 'basic'
    ? 'basic'
    : 'auto';
}

function esHeic(mime: string, buffer: Buffer): boolean {
  if (/hei[cf]/i.test(mime)) return true;
  if (buffer.length < 12) return false;
  const brand = buffer.subarray(4, 12).toString('latin1');
  return /ftyphei[cf]/i.test(brand);
}

async function normalizarEntrada(
  input: Buffer,
  mime: string,
): Promise<{ buffer: Buffer; mime: string }> {
  let buffer = input;
  let mimeType = mime || 'application/octet-stream';

  if (esHeic(mimeType, buffer)) {
    const converted = await heicConvert({
      buffer,
      format: 'JPEG',
      quality: 0.92,
    });
    buffer = Buffer.from(converted);
    mimeType = 'image/jpeg';
  }

  // Orientación EXIF, límite razonable y sin metadatos.
  const normalized = await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();

  return { buffer: normalized, mime: 'image/jpeg' };
}

async function generarCenital(
  buffer: Buffer,
  mime: string,
): Promise<Buffer> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no configurada');
  }

  const model =
    process.env.GEMINI_IMAGE_MODEL?.trim() || 'gemini-2.5-flash-image';
  const client = new GoogleGenAI({ apiKey });

  const llamada = client.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: mime,
              data: buffer.toString('base64'),
            },
          },
          { text: PROMPT_CENITAL },
        ],
      },
    ],
    config: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio: '1:1' },
    },
  });

  const respuesta = await Promise.race([
    llamada,
    new Promise<never>((_, reject) => {
      setTimeout(
        () => reject(new Error(`Gemini excedió ${aiTimeoutMs()} ms`)),
        aiTimeoutMs(),
      ).unref?.();
    }),
  ]);

  const partes = respuesta.candidates?.[0]?.content?.parts ?? [];
  for (const parte of partes) {
    const data = parte.inlineData?.data;
    if (data) return Buffer.from(data, 'base64');
  }

  throw new Error('Gemini no devolvió una imagen');
}

async function componerPlatoCircular(
  input: Buffer,
  zoom = zoomPlato(),
): Promise<Buffer> {
  const size = outputSize();
  const centro = size / 2;
  const diametroPlato = Math.round(size * 0.86);
  const radioPlato = diametroPlato / 2;
  const borde = Math.round(size * 0.025);
  const radioExterior = radioPlato + borde;
  const sombraOffset = size * 0.015;

  const mascara = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${diametroPlato}" height="${diametroPlato}">` +
      `<circle cx="${radioPlato}" cy="${radioPlato}" r="${radioPlato}" fill="#fff"/>` +
      `</svg>`,
  );

  // Recorta el centro para eliminar fondos oscuros, viñetas y esquinas negras
  // que la IA pueda haber dejado en el borde del encuadre.
  const meta = await sharp(input, { failOn: 'none' }).metadata();
  const anchoOriginal = meta.width ?? 0;
  const altoOriginal = meta.height ?? 0;
  let recorte: { left: number; top: number; width: number; height: number } | null =
    null;
  if (anchoOriginal > 0 && altoOriginal > 0 && zoom < 1) {
    const anchoCorte = Math.max(1, Math.round(anchoOriginal * zoom));
    const altoCorte = Math.max(1, Math.round(altoOriginal * zoom));
    recorte = {
      left: Math.round((anchoOriginal - anchoCorte) / 2),
      top: Math.round((altoOriginal - altoCorte) / 2),
      width: anchoCorte,
      height: altoCorte,
    };
  }

  let fotoPipeline = sharp(input, { failOn: 'none' });
  if (recorte) fotoPipeline = fotoPipeline.extract(recorte);

  const foto = await fotoPipeline
    .resize(diametroPlato, diametroPlato, { fit: 'cover', position: 'centre' })
    .composite([{ input: mascara, blend: 'dest-in' }])
    .png()
    .toBuffer();

  const sombraSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<circle cx="${centro}" cy="${centro + sombraOffset}" r="${radioExterior}" fill="#000000" opacity="0.22"/>` +
      `</svg>`,
  );
  const sombra = await sharp(sombraSvg)
    .blur(Math.max(6, Math.round(size * 0.03)))
    .png()
    .toBuffer();

  const relieve = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<circle cx="${centro}" cy="${centro}" r="${radioExterior}" fill="#ffffff"/>` +
      `</svg>`,
  );

  const left = Math.round(centro - radioPlato);
  const top = Math.round(centro - radioPlato);

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: sombra },
      { input: relieve },
      { input: foto, left, top },
    ])
    .png()
    .toBuffer();
}

async function optimizarWebp(input: Buffer): Promise<{ buffer: Buffer; ancho: number; alto: number }> {
  const limite = maxWebpBytes();
  let calidad = webpQuality();
  let buffer = await sharp(input).webp({ quality: calidad, effort: 5 }).toBuffer();

  while (buffer.byteLength > limite && calidad > 55) {
    calidad -= 7;
    buffer = await sharp(input).webp({ quality: calidad, effort: 5 }).toBuffer();
  }

  const meta = await sharp(buffer).metadata();
  return {
    buffer,
    ancho: meta.width ?? outputSize(),
    alto: meta.height ?? outputSize(),
  };
}

async function aislarPlatoYLimpiarFondo(
  input: Buffer,
): Promise<{ buffer: Buffer; aislado: boolean }> {
  try {
    const meta = await sharp(input, { failOn: 'none' }).metadata();
    const ancho = meta.width ?? 0;
    const alto = meta.height ?? 0;
    if (!ancho || !alto) return { buffer: input, aislado: false };

    // Detecta el plato por brillo sobre una miniatura. Funciona bien con
    // platos claros sobre mesas/manteles oscuros y se descarta si el fondo es
    // tan claro como el plato (en ese caso se usa el zoom central).
    const mini = await sharp(input, { failOn: 'none' })
      .resize(96, 96, { fit: 'inside' })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const mw = mini.info.width;
    const mh = mini.info.height;
    const pixeles = mini.data;
    let min = 255;
    let max = 0;
    for (const valor of pixeles) {
      if (valor < min) min = valor;
      if (valor > max) max = valor;
    }

    const umbral = min + (max - min) * 0.55;
    let x0 = mw;
    let y0 = mh;
    let x1 = -1;
    let y1 = -1;
    let brillantes = 0;

    for (let y = 0; y < mh; y += 1) {
      for (let x = 0; x < mw; x += 1) {
        if ((pixeles[y * mw + x] ?? 0) >= umbral) {
          brillantes += 1;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }

    const total = mw * mh;
    if (brillantes < total * 0.04 || x1 < x0 || y1 < y0) {
      return { buffer: input, aislado: false };
    }

    const proporcionAncho = (x1 - x0 + 1) / mw;
    const proporcionAlto = (y1 - y0 + 1) / mh;

    // Sin separación clara (plato blanco sobre fondo blanco) o forma imposible.
    if (
      (proporcionAncho > 0.9 && proporcionAlto > 0.9) ||
      proporcionAncho < 0.15 ||
      proporcionAlto < 0.15
    ) {
      return { buffer: input, aislado: false };
    }
    if (
      Math.max(proporcionAncho, proporcionAlto) /
        Math.min(proporcionAncho, proporcionAlto) >
      3
    ) {
      return { buffer: input, aislado: false };
    }

    // Lleva el bounding box a la imagen original (sin margen de fondo).
    const izquierda = Math.max(0, Math.floor((x0 / mw) * ancho));
    const arriba = Math.max(0, Math.floor((y0 / mh) * alto));
    const derecha = Math.min(ancho, Math.ceil(((x1 + 1) / mw) * ancho));
    const abajo = Math.min(alto, Math.ceil(((y1 + 1) / mh) * alto));
    const anchoPlato = Math.max(1, derecha - izquierda);
    const altoPlato = Math.max(1, abajo - arriba);

    const recortado = await sharp(input, { failOn: 'none' })
      .extract({
        left: izquierda,
        top: arriba,
        width: anchoPlato,
        height: altoPlato,
      })
      .png()
      .toBuffer();

    // Enmascara el rectángulo con una elipse: las esquinas del bounding box
    // contienen mesa/fondo y deben quedar fuera (transparentes) antes de
    // apoyar el plato sobre el lienzo claro.
    const mascaraPlato = await sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${anchoPlato}" height="${altoPlato}">` +
          `<ellipse cx="${anchoPlato / 2}" cy="${altoPlato / 2}" rx="${anchoPlato / 2}" ry="${altoPlato / 2}" fill="#fff"/>` +
          `</svg>`,
      ),
    )
      .blur(Math.max(4, Math.round(Math.min(anchoPlato, altoPlato) * 0.012)))
      .png()
      .toBuffer();
    const recortadoLimpio = await sharp(recortado)
      .composite([{ input: mascaraPlato, blend: 'dest-in' }])
      .png()
      .toBuffer();

    // Lienzo cuadrado transparente con un margen mínimo: el plato debe llenar
    // el círculo igual que en la referencia, sin dejar un marco blanco grueso.
    const lado = Math.max(anchoPlato, altoPlato);
    const margen = Math.round(lado * 0.03);
    const lienzo = lado + margen * 2;
    const buffer = await sharp({
      create: {
        width: lienzo,
        height: lienzo,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: recortadoLimpio, gravity: 'center' }])
      .png()
      .toBuffer();

    return { buffer, aislado: true };
  } catch (error) {
    console.warn(
      '[imagen] No se pudo aislar el fondo; se usa la foto completa:',
      error instanceof Error ? error.message : error,
    );
    return { buffer: input, aislado: false };
  }
}

export async function procesarImagenPlato(
  input: Buffer,
  mimeType: string,
): Promise<ResultadoImagen> {
  const normalizada = await normalizarEntrada(input, mimeType);

  let contenido = normalizada.buffer;
  let modo: ModoImagen = 'BASICA';
  let advertencia: string | null = null;

  if (modoPipeline() === 'auto') {
    try {
      contenido = await generarCenital(normalizada.buffer, normalizada.mime);
      modo = 'CENITAL';
    } catch (error) {
      const detalle = error instanceof Error ? error.message : '';
      const sinCuota = /429|RESOURCE_EXHAUSTED|quota|limit:\s*0/i.test(detalle);
      advertencia = sinCuota
        ? 'Gemini no tiene cuota disponible para generar imágenes. Se usó tu foto original sin vista cenital; activa la facturación de Gemini para habilitarla.'
        : 'No se pudo generar la vista cenital; se usó tu foto original.';
      console.warn('[imagen] Fallback a modo básico:', error);
    }
  } else {
    advertencia = 'Modo básico configurado: se usa tu foto original sin vista cenital.';
  }

  // Con vista cenital de IA se limpia/recorta el fondo que deja el modelo.
  // En modo básico se respeta el encuadre original: nada de zoom ni de
  // "agrandar" la foto, solo el recorte circular.
  const preparado =
    modo === 'CENITAL'
      ? await aislarPlatoYLimpiarFondo(contenido)
      : { buffer: contenido, aislado: false };
  const compuesta = await componerPlatoCircular(
    preparado.buffer,
    modo === 'CENITAL' && !preparado.aislado ? zoomPlato() : 1,
  );
  const webp = await optimizarWebp(compuesta);

  return {
    buffer: webp.buffer,
    modo,
    advertencia,
    ancho: webp.ancho,
    alto: webp.alto,
  };
}

export function limiteSubidaBytes(): number {
  return numeroEnv('IMAGE_MAX_UPLOAD_MB', 12, 1, 25) * 1024 * 1024;
}
