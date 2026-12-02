import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId, UUID_RE } from '../../lib/tenant.js';
import { badRequest } from '../../lib/errors.js';
import { parseBody } from '../../lib/validation.js';
import { actualizarPlatoSchema, crearPlatoSchema } from './platos.schemas.js';
import { actualizarPlato, crearPlato, listPlatos } from './platos.service.js';

export const platosRouter = Router();

function platoId(raw: string): string {
  if (!UUID_RE.test(raw)) {
    throw badRequest('ID_INVALIDO', 'El id del plato no es un UUID válido.');
  }
  return raw;
}

platosRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const tenantId = getTenantId(res);
    res.json({ platos: await listPlatos(tenantId) });
  }),
);

platosRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const plato = await crearPlato(tenantId, parseBody(crearPlatoSchema, req.body));
    res.status(201).json({ plato });
  }),
);

platosRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(actualizarPlatoSchema, req.body);
    const plato = await actualizarPlato(tenantId, platoId(req.params.id), input);
    res.json({ plato });
  }),
);
