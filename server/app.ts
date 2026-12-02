import process from 'node:process';
import cors from 'cors';
import express from 'express';
import { tenantMiddleware } from './lib/tenant.ts';
import { errorHandler } from './middleware/error-handler.ts';
import { bootstrapRouter } from './modules/bootstrap/bootstrap.routes.ts';
import { comandasRouter } from './modules/comandas/comandas.routes.ts';
import { checkoutRouter } from './modules/checkout/checkout.routes.ts';
import { mesasRouter } from './modules/mesas/mesas.routes.ts';
import { platosRouter } from './modules/platos/platos.routes.ts';
import { ventasRouter } from './modules/ventas/ventas.routes.ts';
import { prisma } from './db.ts';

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
  app.use('/api', api);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'ROUTE_NOT_FOUND', message: 'Ruta no encontrada.' },
    });
  });

  app.use(errorHandler);
  return app;
}
