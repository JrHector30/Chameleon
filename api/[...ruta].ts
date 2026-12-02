import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.js';

/**
 * Entry point serverless de Vercel.
 * Todas las rutas `/api/*` llegan aquí (catch-all) y las atiende Express.
 */
const app = createApp();

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  app(req as never, res as never);
}
