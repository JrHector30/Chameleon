import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { getStorage } from 'firebase-admin/storage';
import { badRequest } from './errors.js';
import { firebaseAdminApp } from './firebase-admin.js';

export type StorageDriver = 'local' | 'firebase';

export interface ImagenGuardada {
  url: string;
  key: string;
  driver: StorageDriver;
}

function driver(): StorageDriver {
  const configured = process.env.STORAGE_DRIVER?.trim().toLowerCase();
  if (configured === 'firebase' || configured === 'local') return configured;
  // En Vercel el disco es efímero: el default debe ser Firebase Storage.
  return process.env.VERCEL ? 'firebase' : 'local';
}

function localDir(): string {
  return path.resolve(
    process.env.LOCAL_UPLOAD_DIR?.trim() || 'server/uploads/platos',
  );
}

function localPublicBase(): string {
  return (process.env.PUBLIC_UPLOAD_BASE_URL?.trim() || '/uploads').replace(
    /\/$/,
    '',
  );
}

function clave(tenantId: string, platoId: string): string {
  return `platos/${tenantId}/${platoId}-${Date.now()}-${randomUUID().slice(0, 8)}.webp`;
}

/** Guarda el WebP procesado y devuelve la URL pública y la clave para borrarlo. */
export async function guardarImagenPlato(
  tenantId: string,
  platoId: string,
  buffer: Buffer,
): Promise<ImagenGuardada> {
  const key = clave(tenantId, platoId);

  if (driver() === 'local') {
    const target = path.join(localDir(), key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    return { key, url: `${localPublicBase()}/${key}`, driver: 'local' };
  }

  const app = firebaseAdminApp();
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim();
  if (!app || !bucketName) {
    throw badRequest(
      'STORAGE_NO_CONFIGURADO',
      'Falta FIREBASE_SERVICE_ACCOUNT o FIREBASE_STORAGE_BUCKET para subir imágenes.',
    );
  }

  const bucket = getStorage(app).bucket(bucketName);
  await bucket.file(key).save(buffer, {
    resumable: false,
    contentType: 'image/webp',
    public: true,
    metadata: {
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  const cdn = process.env.CDN_BASE_URL?.trim().replace(/\/$/, '');
  return {
    key,
    url: cdn
      ? `${cdn}/${key}`
      : `https://storage.googleapis.com/${bucketName}/${key}`,
    driver: 'firebase',
  };
}

/** Borra una imagen previa sin romper la operación si ya no existe. */
export async function eliminarImagenPlato(key: string | null | undefined): Promise<void> {
  if (!key) return;

  try {
    if (driver() === 'local') {
      await fs.rm(path.join(localDir(), key), { force: true });
      return;
    }

    const app = firebaseAdminApp();
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim();
    if (!app || !bucketName) return;
    await getStorage(app)
      .bucket(bucketName)
      .file(key)
      .delete({ ignoreNotFound: true });
  } catch (error) {
    console.warn(
      '[storage] No se pudo borrar la imagen anterior:',
      error instanceof Error ? error.message : error,
    );
  }
}

export function directorioUploadsLocal(): string {
  return localDir();
}

export function storageDriver(): StorageDriver {
  return driver();
}
