/**
 * Compresión en el navegador antes de subir una foto de plato.
 *
 * Vercel limita el body de las funciones serverless (~4.5 MB), así que nunca
 * enviamos el archivo original: se reescala a 1600 px como máximo y se comprime
 * a JPEG. El servidor vuelve a validar el tamaño y, si el navegador no puede
 * decodificar el formato (p. ej. HEIC en Chrome), se envía el original solo si
 * es razonablemente pequeño para que el API lo convierta.
 */

const MAX_LADO = 1600;
const MAX_BYTES = 3.2 * 1024 * 1024;
const MAX_BYTES_ORIGINAL = 4 * 1024 * 1024;

function canvasABlob(
  canvas: HTMLCanvasElement,
  tipo: string,
  calidad: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo comprimir la imagen.'));
      },
      tipo,
      calidad,
    );
  });
}

function nombreJpg(original: string): string {
  const base = original.replace(/\.[^.]+$/, '') || 'plato';
  return `${base}.jpg`;
}

export async function prepararImagenParaSubida(file: File): Promise<File> {
  if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) {
    throw new Error('El archivo seleccionado no es una imagen.');
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Formato no decodificable por el navegador (HEIC/HEIF): el API lo convierte.
    if (file.size > MAX_BYTES_ORIGINAL) {
      throw new Error(
        'Esta imagen no se puede comprimir en el navegador y supera 4 MB. ' +
          'Conviértela a JPG/PNG o usa una foto más pequeña.',
      );
    }
    return file;
  }

  try {
    const escala = Math.min(1, MAX_LADO / Math.max(bitmap.width, bitmap.height));
    const ancho = Math.max(1, Math.round(bitmap.width * escala));
    const alto = Math.max(1, Math.round(bitmap.height * escala));

    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('El navegador no permite procesar la imagen.');
    ctx.drawImage(bitmap, 0, 0, ancho, alto);

    let calidad = 0.86;
    let blob = await canvasABlob(canvas, 'image/jpeg', calidad);
    while (blob.size > MAX_BYTES && calidad > 0.5) {
      calidad -= 0.08;
      blob = await canvasABlob(canvas, 'image/jpeg', calidad);
    }

    if (blob.size > MAX_BYTES) {
      throw new Error(
        'La imagen sigue siendo demasiado grande después de comprimirla. ' +
          'Prueba con otra foto o recórtala.',
      );
    }

    return new File([blob], nombreJpg(file.name), {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close?.();
  }
}
