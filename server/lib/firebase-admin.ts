import process from 'node:process';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';

/**
 * Inicialización única de Firebase Admin para el API.
 *
 * La usan el bus de eventos (Firestore) y el storage de imágenes. Si no hay
 * `FIREBASE_SERVICE_ACCOUNT`, devuelve `null` y cada consumidor decide su
 * fallback (Socket.io o storage local).
 */
let cache: App | null | undefined;

export function firebaseAdminApp(): App | null {
  if (cache !== undefined) return cache;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    cache = null;
    return cache;
  }

  try {
    const json = raw.trim().startsWith('{')
      ? raw
      : Buffer.from(raw, 'base64').toString('utf8');
    const credentials = JSON.parse(json) as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };

    if (!credentials.project_id || !credentials.client_email) {
      console.warn(
        '[firebase-admin] FIREBASE_SERVICE_ACCOUNT sin project_id/client_email.',
      );
      cache = null;
      return cache;
    }

    cache = getApps().length
      ? getApps()[0]
      : initializeApp({
          credential: cert(credentials as Record<string, string>),
          projectId: credentials.project_id,
        });
  } catch (error) {
    console.warn(
      '[firebase-admin] No se pudo inicializar Firebase:',
      error instanceof Error ? error.message : error,
    );
    cache = null;
  }

  return cache;
}
