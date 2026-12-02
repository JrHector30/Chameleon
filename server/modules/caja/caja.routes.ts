import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId, UUID_RE } from '../../lib/tenant.js';
import { badRequest } from '../../lib/errors.js';
import { parseBody } from '../../lib/validation.js';
import {
  abrirCajaSchema,
  cerrarCajaSchema,
  movimientoCajaSchema,
} from './caja.schemas.js';
import {
  abrirCaja,
  cajaActual,
  cerrarCaja,
  getCaja,
  listarCajas,
  registrarMovimiento,
} from './caja.service.js';

export const cajaRouter = Router();

function cajaId(raw: string): string {
  if (!UUID_RE.test(raw)) {
    throw badRequest('ID_INVALIDO', 'El id de la caja no es un UUID válido.');
  }
  return raw;
}

// Debe declararse antes de /:id para que "actual" no se interprete como UUID.
cajaRouter.get(
  '/actual',
  asyncHandler(async (_req, res) => {
    const tenantId = getTenantId(res);
    res.json({ caja: await cajaActual(tenantId) });
  }),
);

cajaRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const tenantId = getTenantId(res);
    res.json({ cajas: await listarCajas(tenantId) });
  }),
);

cajaRouter.post(
  '/abrir',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(abrirCajaSchema, req.body);
    const caja = await abrirCaja(tenantId, input);
    res.status(201).json({ caja });
  }),
);

cajaRouter.post(
  '/:id/cerrar',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(cerrarCajaSchema, req.body);
    const caja = await cerrarCaja(tenantId, cajaId(req.params.id), input);
    res.json({ caja });
  }),
);

cajaRouter.post(
  '/:id/movimientos',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(movimientoCajaSchema, req.body);
    const caja = await registrarMovimiento(tenantId, cajaId(req.params.id), input);
    res.status(201).json({ caja });
  }),
);

cajaRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const caja = await getCaja(tenantId, cajaId(req.params.id));
    res.json({ caja });
  }),
);
