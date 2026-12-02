import { randomUUID } from 'node:crypto';
import { Prisma, type AreaDestino, type EstadoComanda } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, notFound } from '../../lib/errors.js';
import { getMesaTreeIds } from '../../lib/mesa-tree.js';
import { emitComandaActualizada, emitComandaCreada } from '../../realtime.js';
import type { CrearComandaInput, EstadoComandaInput } from './comandas.schemas.js';

const comandaInclude = {
  mesa: { select: { id: true, numero: true, estado: true } },
  mozo: { select: { id: true, nombre: true } },
  detalles: {
    orderBy: { id: 'asc' },
    include: {
      plato: {
        select: {
          id: true,
          nombre: true,
          precio: true,
          areaDestino: true,
          disponible: true,
        },
      },
    },
  },
} satisfies Prisma.ComandaInclude;

export type ComandaConDetalle = Prisma.ComandaGetPayload<{
  include: typeof comandaInclude;
}>;

function areasDe(comanda: ComandaConDetalle): AreaDestino[] {
  return [...new Set(comanda.detalles.map((detalle) => detalle.plato.areaDestino))];
}

function esConflictoUnico(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
  );
}

/**
 * Crea una comanda completa (idempotente por `id`).
 * Los precios SIEMPRE se leen de la base de datos, nunca del cliente.
 */
export async function crearComanda(
  tenantId: string,
  input: CrearComandaInput,
): Promise<{ comanda: ComandaConDetalle; created: boolean }> {
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        if (input.id) {
          const existente = await tx.comanda.findFirst({
            where: { id: input.id, tenantId },
            include: comandaInclude,
          });
          if (existente) return { comanda: existente, created: false };
        }

        const mesa = await tx.mesa.findFirst({
          where: { id: input.mesaId, tenantId },
          select: { id: true, mesaPadreId: true },
        });
        if (!mesa) throw notFound('MESA_NO_ENCONTRADA', 'La mesa no existe.');

        const mozo = await tx.usuario.findFirst({
          where: { id: input.mozoId, tenantId, activo: true },
          select: { id: true, rol: true },
        });
        if (!mozo || !['MOZO', 'ADMIN', 'CAJERO'].includes(mozo.rol)) {
          throw notFound('MOZO_NO_ENCONTRADO', 'El mozo no existe o está inactivo.');
        }

        const platoIds = [...new Set(input.items.map((item) => item.platoId))];
        const platos = await tx.plato.findMany({
          where: { id: { in: platoIds }, tenantId },
          select: {
            id: true,
            nombre: true,
            precio: true,
            disponible: true,
            areaDestino: true,
          },
        });

        if (platos.length !== platoIds.length) {
          throw notFound('PLATO_NO_ENCONTRADO', 'Algún plato de la comanda no existe.');
        }

        const platoPorId = new Map(platos.map((plato) => [plato.id, plato]));
        for (const item of input.items) {
          const plato = platoPorId.get(item.platoId)!;
          if (!plato.disponible) {
            throw conflict(
              'PLATO_NO_DISPONIBLE',
              `El plato "${plato.nombre}" no está disponible.`,
              { platoId: plato.id },
            );
          }
        }

        // La mesa (y todo su grupo unido) pasa a OCUPADA en la misma transacción.
        const mesaRaizId = mesa.mesaPadreId ?? mesa.id;
        const grupoIds = await getMesaTreeIds(tx, tenantId, mesaRaizId);
        await tx.mesa.updateMany({
          where: { id: { in: grupoIds } },
          data: { estado: 'OCUPADA' },
        });

        const comanda = await tx.comanda.create({
          data: {
            id: input.id ?? randomUUID(),
            tenantId,
            mesaId: input.mesaId,
            mozoId: input.mozoId,
            notas: input.notas ?? null,
            detalles: {
              create: input.items.map((item) => ({
                platoId: item.platoId,
                cantidad: item.cantidad,
                precioUnitario: platoPorId.get(item.platoId)!.precio,
                notas: item.notas ?? null,
              })),
            },
          },
          include: comandaInclude,
        });

        return { comanda, created: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    if (result.created) {
      await emitComandaCreada(tenantId, result.comanda, areasDe(result.comanda));
    }
    return result;
  } catch (error) {
    // Carrera de dos peticiones con el mismo UUID: devolver la ya creada.
    if (esConflictoUnico(error) && input.id) {
      const existente = await prisma.comanda.findFirst({
        where: { id: input.id, tenantId },
        include: comandaInclude,
      });
      if (existente) return { comanda: existente, created: false };
    }
    throw error;
  }
}

export async function listarComandas(
  tenantId: string,
  filtros: { estado?: EstadoComanda; area?: AreaDestino },
): Promise<ComandaConDetalle[]> {
  return prisma.comanda.findMany({
    where: {
      tenantId,
      // Una comanda ENTREGADA por cocina sigue viva hasta que se cobra:
      // "entregado" describe el KDS, no el estado de pago.
      ...(filtros.estado ? { estado: filtros.estado } : {}),
      ...(filtros.area ? { detalles: { some: { plato: { areaDestino: filtros.area } } } } : {}),
    },
    orderBy: { creadaEn: 'asc' },
    take: 100,
    include: comandaInclude,
  });
}

export async function getComanda(
  tenantId: string,
  comandaId: string,
): Promise<ComandaConDetalle> {
  const comanda = await prisma.comanda.findFirst({
    where: { id: comandaId, tenantId },
    include: comandaInclude,
  });
  if (!comanda) throw notFound('COMANDA_NO_ENCONTRADA', 'La comanda no existe.');
  return comanda;
}

export async function actualizarEstadoComanda(
  tenantId: string,
  comandaId: string,
  estado: EstadoComandaInput,
): Promise<ComandaConDetalle> {
  const comanda = await prisma.$transaction(async (tx) => {
    const existe = await tx.comanda.findFirst({
      where: { id: comandaId, tenantId },
      select: { id: true },
    });
    if (!existe) throw notFound('COMANDA_NO_ENCONTRADA', 'La comanda no existe.');

    await tx.comanda.update({ where: { id: comandaId }, data: { estado } });

    if (estado === 'ENTREGADO') {
      await tx.detalleComanda.updateMany({
        where: { comandaId },
        data: { estado },
      });
    } else {
      await tx.detalleComanda.updateMany({
        where: { comandaId, estado: { not: 'ENTREGADO' } },
        data: { estado },
      });
    }

    return tx.comanda.findUniqueOrThrow({
      where: { id: comandaId },
      include: comandaInclude,
    });
  });

  await emitComandaActualizada(tenantId, comanda, areasDe(comanda));
  return comanda;
}

/**
 * Cambia el estado de un ítem y recalcula el estado agregado de la comanda:
 * todos entregados → ENTREGADO; todos listos → LISTO; alguno en marcha →
 * PREPARANDO; si no, PENDIENTE.
 */
export async function actualizarEstadoDetalle(
  tenantId: string,
  comandaId: string,
  detalleId: string,
  estado: EstadoComandaInput,
): Promise<ComandaConDetalle> {
  const comanda = await prisma.$transaction(async (tx) => {
    const existe = await tx.comanda.findFirst({
      where: { id: comandaId, tenantId },
      select: { id: true },
    });
    if (!existe) throw notFound('COMANDA_NO_ENCONTRADA', 'La comanda no existe.');

    const actualizado = await tx.detalleComanda.updateMany({
      where: { id: detalleId, comandaId },
      data: { estado },
    });
    if (actualizado.count === 0) {
      throw notFound('DETALLE_NO_ENCONTRADO', 'El ítem no pertenece a esta comanda.');
    }

    const detalles = await tx.detalleComanda.findMany({
      where: { comandaId },
      select: { estado: true },
    });

    const todos = (valor: EstadoComanda) =>
      detalles.length > 0 && detalles.every((detalle) => detalle.estado === valor);
    const todosEn = (...valores: EstadoComanda[]) =>
      detalles.length > 0 &&
      detalles.every((detalle) => valores.includes(detalle.estado));

    let estadoComanda: EstadoComanda = 'PENDIENTE';
    if (todos('ENTREGADO')) estadoComanda = 'ENTREGADO';
    else if (todosEn('LISTO', 'ENTREGADO')) estadoComanda = 'LISTO';
    else if (detalles.some((d) => d.estado === 'PREPARANDO' || d.estado === 'LISTO')) {
      estadoComanda = 'PREPARANDO';
    }

    await tx.comanda.update({
      where: { id: comandaId },
      data: { estado: estadoComanda },
    });

    return tx.comanda.findUniqueOrThrow({
      where: { id: comandaId },
      include: comandaInclude,
    });
  });

  await emitComandaActualizada(tenantId, comanda, areasDe(comanda));
  return comanda;
}

/**
 * Agrupación de lotes para el KDS: suma cantidades por plato entre todas las
 * comandas activas del área (Regla 3).
 */
export async function lotesKds(
  tenantId: string,
  area: AreaDestino,
): Promise<
  Array<{
    platoId: string;
    nombre: string;
    areaDestino: string;
    cantidadTotal: number;
    comandas: number;
  }>
> {
  return prisma.$queryRaw`
    SELECT dc."platoId" AS "platoId",
           p.nombre,
           p."areaDestino"::text AS "areaDestino",
           SUM(dc.cantidad)::int AS "cantidadTotal",
           COUNT(DISTINCT dc."comandaId")::int AS "comandas"
      FROM detalles_comanda dc
      JOIN comandas c ON c.id = dc."comandaId"
      JOIN platos p ON p.id = dc."platoId"
     WHERE c."tenantId" = ${tenantId}::uuid
       AND c.estado <> 'ENTREGADO'
       AND p."areaDestino" = ${area}::"AreaDestino"
       AND dc.estado IN ('PENDIENTE', 'PREPARANDO')
     GROUP BY dc."platoId", p.nombre, p."areaDestino"
     ORDER BY "cantidadTotal" DESC, p.nombre ASC
  `;
}
