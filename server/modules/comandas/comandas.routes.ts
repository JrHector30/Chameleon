import { Router } from 'express';
import type { AreaDestino, EstadoComanda } from '@prisma/client';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId, UUID_RE } from '../../lib/tenant.js';
import { parseBody } from '../../lib/validation.js';
import {
  actualizarEstadoComanda,
  actualizarEstadoDetalle,
  crearComanda,
  getComanda,
  listarComandas,
  lotesKds,
} from './comandas.service.js';
import {
  crearComandaSchema,
  estadoComandaSchema,
  kdsQuerySchema,
  listarComandasQuerySchema,
} from './comandas.schemas.js';

export const comandasRouter = Router();

comandasRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(crearComandaSchema, req.body);
    const { comanda, created } = await crearComanda(tenantId, input);
    res.status(created ? 201 : 200).json({ comanda, created });
  }),
);

comandasRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const query = parseBody(listarComandasQuerySchema, req.query);
    const comandas = await listarComandas(tenantId, {
      estado: query.estado as EstadoComanda | undefined,
      area: query.area as AreaDestino | undefined,
    });
    res.json({ comandas });
  }),
);

// Debe declararse antes de /:id para que "kds" no se interprete como UUID.
comandasRouter.get(
  '/kds/lotes',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const { area } = parseBody(kdsQuerySchema, req.query);
    const lotes = await lotesKds(tenantId, area);
    res.json({ area, lotes });
  }),
);

comandasRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!UUID_RE.test(req.params.id)) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'UUID inválido.' },
      });
      return;
    }
    const comanda = await getComanda(getTenantId(res), req.params.id);
    res.json({ comanda });
  }),
);

comandasRouter.patch(
  '/:id/estado',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const { estado } = parseBody(estadoComandaSchema, req.body);
    const comanda = await actualizarEstadoComanda(tenantId, req.params.id, estado);
    res.json({ comanda });
  }),
);

comandasRouter.patch(
  '/:id/detalles/:detalleId/estado',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const { estado } = parseBody(estadoComandaSchema, req.body);
    const comanda = await actualizarEstadoDetalle(
      tenantId,
      req.params.id,
      req.params.detalleId,
      estado,
    );
    res.json({ comanda });
  }),
);
