import { TENANT_ID } from './api';

/**
 * Tiempo real en producción serverless.
 *
 * En Vercel no hay proceso persistente para Socket.io, así que el backend
 * publica los mismos eventos en Firestore. Si el proyecto Firebase está
 * configurado (`VITE_FIREBASE_*`), la terminal se suscribe aquí; si no, usa
 * Socket.io como en desarrollo local.
 */

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as
    | string
    | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const firebaseConfigurado = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

export interface EventoRealtime {
  tipo: string;
  payload: unknown;
}

/**
 * Suscribe la terminal a los eventos del tenant.
 * Devuelve una función para cancelar la suscripción.
 */
export async function suscribirEventos(
  onEvento: (evento: EventoRealtime) => void,
  onEstado: (conectado: boolean) => void,
): Promise<() => void> {
  const { initializeApp, getApps } = await import('firebase/app');
  const { getAuth, onAuthStateChanged, signInAnonymously } = await import(
    'firebase/auth'
  );
  const { collection, getFirestore, limit, onSnapshot, orderBy, query } =
    await import('firebase/firestore');

  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  // Las reglas de Firestore pueden exigir un usuario autenticado.
  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch {
      // Si la lectura es pública, el snapshot funciona igualmente.
    }
  }
  onAuthStateChanged(auth, () => undefined);

  const eventos = query(
    collection(db, 'tenants', TENANT_ID, 'eventos'),
    orderBy('creadoEn', 'asc'),
    limit(20),
  );

  let primeraFoto = true;

  const unsubscribe = onSnapshot(
    eventos,
    (snapshot) => {
      onEstado(true);
      if (primeraFoto) {
        primeraFoto = false;
        return;
      }
      snapshot.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const data = change.doc.data() as { tipo?: string; payload?: unknown };
        if (!data.tipo) return;
        onEvento({ tipo: data.tipo, payload: data.payload ?? null });
      });
    },
    () => onEstado(false),
  );

  return unsubscribe;
}
