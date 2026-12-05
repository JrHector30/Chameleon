import { Router } from 'express';
import type { EstadoMesa } from '@prisma/client';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId, UUID_RE } from '../../lib/tenant.js';
import { parseBody } from '../../lib/validation.js';
import { emitMesaActualizada } from '../../realtime.js';
import { crearMesaSchema, estadoMesaSchema, unirMesasSchema } from './mesas.schemas.js';
import {
  crearMesa,
  desunirMesas,
  eliminarMesa,
  getMesa,
  listMesas,
  unirMesas,
  updateEstadoMesa,
} from './mesas.service.js';

export const mesasRouter = Router();

const ESTADOS: readonly EstadoMesa[] = ['LIBRE', 'OCUPADA', 'PAGANDO'];

mesasRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const estadoRaw = req.query.estado;
    const estado =
      typeof estadoRaw === 'string' && ESTADOS.includes(estadoRaw as EstadoMesa)
        ? (estadoRaw as EstadoMesa)
        : undefined;

    const mesas = await listMesas(tenantId, estado);
    res.json({ mesas });
  }),
);

mesasRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(crearMesaSchema, req.body);
    const mesa = await crearMesa(tenantId, input);
    await emitMesaActualizada(tenantId, mesa);
    res.status(201).json({ mesa });
  }),
);

mesasRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!UUID_RE.test(req.params.id)) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'UUID inválido.' },
      });
      return;
    }
    const mesa = await getMesa(getTenantId(res), req.params.id);
    res.json({ mesa });
  }),
);

mesasRouter.patch(
  '/:id/estado',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const { estado } = parseBody(estadoMesaSchema, req.body);
    const mesa = await updateEstadoMesa(tenantId, req.params.id, estado);
    await emitMesaActualizada(tenantId, mesa);
    res.json({ mesa });
  }),
);

mesasRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    if (!UUID_RE.test(req.params.id)) {
      res.status(400).json({ error: 'Id de mesa inválido.' });
      return;
    }
    const mesa = await eliminarMesa(tenantId, req.params.id);
    await emitMesaActualizada(tenantId, { ...mesa, eliminada: true });
    res.json({ mesa });
  }),
);

mesasRouter.post(
  '/:id/unir',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const { mesaIds } = parseBody(unirMesasSchema, req.body);
    const mesa = await unirMesas(tenantId, req.params.id, mesaIds);
    await emitMesaActualizada(tenantId, mesa);
    res.json({ mesa });
  }),
);

mesasRouter.post(
  '/:id/desunir',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const mesa = await desunirMesas(tenantId, req.params.id);
    await emitMesaActualizada(tenantId, mesa);
    res.json({ mesa });
  }),
);
