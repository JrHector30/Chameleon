import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId } from '../../lib/tenant.js';
import { listVentas, resumenVentas } from './ventas.service.js';

export const ventasRouter = Router();

function rango(query: Record<string, unknown>): { desde: Date; hasta: Date } {
  const ahora = new Date();
  const desdeRaw = typeof query.desde === 'string' ? Date.parse(query.desde) : NaN;
  const hastaRaw = typeof query.hasta === 'string' ? Date.parse(query.hasta) : NaN;

  const hasta = Number.isNaN(hastaRaw) ? ahora : new Date(hastaRaw);
  const desde = Number.isNaN(desdeRaw)
    ? new Date(hasta.getTime() - 7 * 24 * 60 * 60 * 1000)
    : new Date(desdeRaw);

  return { desde, hasta };
}

ventasRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const { desde, hasta } = rango(req.query as Record<string, unknown>);
    const limit = Math.min(
      500,
      Math.max(1, Number.parseInt(String(req.query.limit ?? '100'), 10) || 100),
    );

    const ventas = await listVentas(tenantId, desde, hasta, limit);
    res.json({ ventas, desde, hasta });
  }),
);

ventasRouter.get(
  '/resumen',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const { desde, hasta } = rango(req.query as Record<string, unknown>);
    const resumen = await resumenVentas(tenantId, desde, hasta);
    res.json({ resumen, desde, hasta });
  }),
);
