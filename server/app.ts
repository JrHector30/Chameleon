import process from 'node:process';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { tenantMiddleware } from './lib/tenant.js';
import { errorHandler } from './middleware/error-handler.js';
import { bootstrapRouter } from './modules/bootstrap/bootstrap.routes.js';
import { cajaRouter } from './modules/caja/caja.routes.js';
import { categoriasRouter } from './modules/categorias/categorias.routes.js';
import { comandasRouter } from './modules/comandas/comandas.routes.js';
import { checkoutRouter } from './modules/checkout/checkout.routes.js';
import { mesasRouter } from './modules/mesas/mesas.routes.js';
import { platosRouter } from './modules/platos/platos.routes.js';
import { ventasRouter } from './modules/ventas/ventas.routes.js';
import { prisma } from './db.js';
import { realtimeExternoConfigurado } from './lib/event-bus.js';
import { directorioUploadsLocal } from './lib/storage.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim())
        : true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Fotos de platos en desarrollo. En producción las sirve Firebase Storage /
  // CDN, pero mantener el estático local no estorba y simplifica el POS.
  app.use('/uploads', express.static(path.resolve(directorioUploadsLocal())));

  // Health check sin tenant: sirve para monitoreo y para diagnosticar la DB.
  app.get('/api/health', async (_req, res) => {
    let db: 'up' | 'down' = 'up';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'down';
    }
    res.status(db === 'up' ? 200 : 503).json({
      status: db === 'up' ? 'ok' : 'degraded',
      db,
      // En local/Socket.io vale 'socket'; en Vercel debe valer 'firestore'.
      realtime: realtimeExternoConfigurado() ? 'firestore' : 'socket',
      timestamp: new Date().toISOString(),
    });
  });

  const api = express.Router();
  api.use(tenantMiddleware);
  api.use('/bootstrap', bootstrapRouter);
  api.use('/mesas', mesasRouter);
  api.use('/comandas', comandasRouter);
  api.use('/checkout', checkoutRouter);
  api.use('/ventas', ventasRouter);
  api.use('/platos', platosRouter);
  api.use('/categorias', categoriasRouter);
  api.use('/caja', cajaRouter);
  app.use('/api', api);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'ROUTE_NOT_FOUND', message: 'Ruta no encontrada.' },
    });
  });

  app.use(errorHandler);
  return app;
}
