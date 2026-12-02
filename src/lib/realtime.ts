import { io, type Socket } from 'socket.io-client';
import { TENANT_ID } from './api';

/**
 * Un único socket por terminal. El room `tenant:{id}` recibe eventos del salón
 * y de todas las áreas del KDS; los componentes filtran por área.
 */
export function crearSocket(): Socket {
  const url = import.meta.env.VITE_API_URL || undefined;
  return io(url, {
    transports: ['websocket', 'polling'],
    query: { tenantId: TENANT_ID },
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
  });
}
