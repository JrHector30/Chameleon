import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId, UUID_RE } from '../../lib/tenant.js';
import { badRequest } from '../../lib/errors.js';
import { parseBody } from '../../lib/validation.js';
import {
  actualizarCategoriaSchema,
  crearCategoriaSchema,
} from './categorias.schemas.js';
import {
  actualizarCategoria,
  crearCategoria,
  eliminarCategoria,
  listCategorias,
} from './categorias.service.js';

export const categoriasRouter = Router();

function categoriaId(raw: string): string {
  if (!UUID_RE.test(raw)) {
    throw badRequest('ID_INVALIDO', 'El id de la categoría no es un UUID válido.');
  }
  return raw;
}

categoriasRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const tenantId = getTenantId(res);
    res.json({ categorias: await listCategorias(tenantId) });
  }),
);

categoriasRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const categoria = await crearCategoria(
      tenantId,
      parseBody(crearCategoriaSchema, req.body),
    );
    res.status(201).json({ categoria });
  }),
);

categoriasRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(actualizarCategoriaSchema, req.body);
    const categoria = await actualizarCategoria(
      tenantId,
      categoriaId(req.params.id),
      input,
    );
    res.json({ categoria });
  }),
);

categoriasRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    await eliminarCategoria(tenantId, categoriaId(req.params.id));
    res.status(204).send();
  }),
);
