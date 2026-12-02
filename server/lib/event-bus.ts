import process from 'node:process';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

/**
 * Bus de eventos para producción serverless (Vercel).
 *
 * Socket.io necesita un proceso persistente. En Vercel el API es una función
 * sin estado, así que los eventos también se publican en Firestore y las
 * terminales se suscriben allí. Si no hay credenciales de Firebase, todo sigue
 * funcionando con Socket.io en local/autohospedado.
 */

let firestore: Firestore | null = null;
let inicializado = false;

function firestoreAdmin(): Firestore | null {
  if (inicializado) return firestore;
  inicializado = true;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;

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
      console.warn('[event-bus] FIREBASE_SERVICE_ACCOUNT sin project_id/client_email.');
      return null;
    }

    const app = getApps().length
      ? getApps()[0]
      : initializeApp({
          credential: cert(credentials as Record<string, string>),
          projectId: credentials.project_id,
        });

    firestore = getFirestore(app);
    console.log('[event-bus] Firestore habilitado para tiempo real.');
  } catch (error) {
    console.warn(
      '[event-bus] No se pudo inicializar Firebase:',
      error instanceof Error ? error.message : error,
    );
  }

  return firestore;
}

export function realtimeExternoConfigurado(): boolean {
  return Boolean(firestoreAdmin());
}

export interface EventoRealtime {
  tipo: string;
  payload: unknown;
  area?: string | null;
  creadoEn: number;
}

/**
 * Publica un evento en Firestore. Se espera la escritura a propósito: en Vercel
 * la función se congela al responder, así que una promesa "fire-and-forget"
 * podría no llegar nunca. Un fallo de Firestore nunca debe tumbar una comanda
 * o un cobro ya confirmado en PostgreSQL.
 */
export async function publicarEvento(
  tenantId: string,
  tipo: string,
  payload: unknown,
  area?: string | null,
): Promise<void> {
  const db = firestoreAdmin();
  if (!db) return;

  // Firestore no acepta `undefined`: se normaliza a JSON puro.
  const limpio = JSON.parse(JSON.stringify(payload ?? null)) as unknown;

  try {
    await db
      .collection('tenants')
      .doc(tenantId)
      .collection('eventos')
      .add({
        tipo,
        payload: limpio,
        area: area ?? null,
        creadoEn: Date.now(),
      } satisfies EventoRealtime);
  } catch (error) {
    console.warn(
      '[event-bus] No se pudo publicar el evento:',
      error instanceof Error ? error.message : error,
    );
  }
}
