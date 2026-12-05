import { Router } from 'express';
import { prisma } from '../../db.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId } from '../../lib/tenant.js';
import { notFound } from '../../lib/errors.js';

export const bootstrapRouter = Router();

/**
 * Datos mínimos para arrancar una terminal de salón:
 * tenant, turno abierto, mozo por defecto y carta.
 *
 * Cuando exista autenticación, el usuario y la caja vendrán del JWT/sesión;
 * por ahora es un bootstrap de desarrollo con el tenant del header.
 */
bootstrapRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const tenantId = getTenantId(res);

    const [tenant, caja, mozo, categorias, platos] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, nombre: true },
      }),
      prisma.cajaTurno.findFirst({
        where: { tenantId, estado: 'ABIERTA' },
        orderBy: { abiertaEn: 'desc' },
        select: {
          id: true,
          usuarioId: true,
          montoApertura: true,
          abiertaEn: true,
        },
      }),
      prisma.usuario.findFirst({
        where: { tenantId, rol: 'MOZO', activo: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true, nombre: true },
      }),
      prisma.categoria.findMany({
        where: { tenantId },
        orderBy: { orden: 'asc' },
        select: { id: true, nombre: true, orden: true },
      }),
      prisma.plato.findMany({
        where: { tenantId },
        orderBy: { nombre: 'asc' },
        select: {
          id: true,
          nombre: true,
          precio: true,
          disponible: true,
          areaDestino: true,
          categoriaId: true,
          imagenUrl: true,
          imagenModo: true,
        },
      }),
    ]);

    if (!tenant) throw notFound('TENANT_NO_ENCONTRADO', 'El tenant no existe.');

    res.json({
      tenant,
      caja,
      mozo,
      categorias,
      platos,
    });
  }),
);
