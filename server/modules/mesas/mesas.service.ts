import { Prisma, type EstadoMesa } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, notFound } from '../../lib/errors.js';
import { isAncestor } from '../../lib/mesa-tree.js';

/**
 * Vista de salón: mesas con su grupo de unión y las comandas aún abiertas.
 * El precio se incluye para que el frontend pueda mostrar el parcial sin
 * pedir el detalle de cada comanda.
 */
const mesaInclude = {
  mesaPadre: { select: { id: true, numero: true } },
  mesasHijas: {
    select: { id: true, numero: true, capacidad: true, estado: true },
    orderBy: { numero: 'asc' },
  },
  comandas: {
    // Incluye las comandas ya entregadas por cocina que aún no se cobran.
    orderBy: { creadaEn: 'asc' },
    select: {
      id: true,
      estado: true,
      creadaEn: true,
      mozo: { select: { id: true, nombre: true } },
      detalles: {
        select: {
          id: true,
          cantidad: true,
          precioUnitario: true,
          estado: true,
          notas: true,
          plato: { select: { id: true, nombre: true, areaDestino: true } },
        },
      },
    },
  },
} satisfies Prisma.MesaInclude;

export type MesaConDetalle = Prisma.MesaGetPayload<{ include: typeof mesaInclude }>;

export async function listMesas(tenantId: string, estado?: EstadoMesa): Promise<MesaConDetalle[]> {
  return prisma.mesa.findMany({
    where: { tenantId, ...(estado ? { estado } : {}) },
    orderBy: { numero: 'asc' },
    include: mesaInclude,
  });
}

export async function crearMesa(
  tenantId: string,
  input: { numero?: number; capacidad: number },
): Promise<MesaConDetalle> {
  return prisma.$transaction(async (tx) => {
    const numero =
      input.numero ??
      ((await tx.mesa.aggregate({ where: { tenantId }, _max: { numero: true } }))._max
        .numero ?? 0) + 1;

    return tx.mesa.create({
      data: { tenantId, numero, capacidad: input.capacidad, estado: 'LIBRE' },
      include: mesaInclude,
    });
  });
}

export async function getMesa(tenantId: string, mesaId: string): Promise<MesaConDetalle> {
  const mesa = await prisma.mesa.findFirst({
    where: { id: mesaId, tenantId },
    include: mesaInclude,
  });
  if (!mesa) throw notFound('MESA_NO_ENCONTRADA', 'La mesa no existe.');
  return mesa;
}

export async function updateEstadoMesa(
  tenantId: string,
  mesaId: string,
  estado: EstadoMesa,
): Promise<MesaConDetalle> {
  const mesa = await prisma.mesa.findFirst({ where: { id: mesaId, tenantId } });
  if (!mesa) throw notFound('MESA_NO_ENCONTRADA', 'La mesa no existe.');

  return prisma.mesa.update({
    where: { id: mesaId },
    data: { estado },
    include: mesaInclude,
  });
}

/**
 * Une mesas al grupo cuya raíz es `mesaPadreId`.
 * Impide ciclos (una mesa no puede unirse a su propio descendiente).
 */
export async function unirMesas(
  tenantId: string,
  mesaPadreId: string,
  mesaIds: string[],
): Promise<MesaConDetalle> {
  const hijas = [...new Set(mesaIds)].filter((id) => id !== mesaPadreId);
  if (hijas.length === 0) {
    throw conflict('UNION_VACIA', 'Debes indicar al menos una mesa distinta de la principal.');
  }

  return prisma.$transaction(async (tx) => {
    const padre = await tx.mesa.findFirst({ where: { id: mesaPadreId, tenantId } });
    if (!padre) throw notFound('MESA_NO_ENCONTRADA', 'La mesa principal no existe.');

    const encontradas = await tx.mesa.findMany({
      where: { id: { in: hijas }, tenantId },
      select: { id: true },
    });
    if (encontradas.length !== hijas.length) {
      throw notFound('MESA_NO_ENCONTRADA', 'Alguna de las mesas a unir no existe.');
    }

    for (const hijaId of hijas) {
      // Si la hija es ancestro del padre, unir crearía un ciclo.
      if (await isAncestor(tx, tenantId, mesaPadreId, hijaId)) {
        throw conflict(
          'UNION_CICLICA',
          'No se puede unir una mesa que ya es padre de la mesa principal.',
        );
      }
    }

    await tx.mesa.updateMany({
      where: { id: { in: hijas }, tenantId },
      data: { mesaPadreId },
    });

    return tx.mesa.findUniqueOrThrow({
      where: { id: mesaPadreId },
      include: mesaInclude,
    });
  });
}

/**
 * Elimina una mesa individual. Solo se permite si está libre, sin comandas,
 * sin ventas asociadas y sin mesas hijas unidas.
 */
export async function eliminarMesa(
  tenantId: string,
  mesaId: string,
): Promise<{ id: string; numero: number }> {
  return prisma.$transaction(async (tx) => {
    const mesa = await tx.mesa.findFirst({
      where: { id: mesaId, tenantId },
      include: {
        _count: { select: { comandas: true, ventas: true, mesasHijas: true } },
      },
    });
    if (!mesa) throw notFound('MESA_NO_ENCONTRADA', 'La mesa no existe.');
    if (mesa.estado !== 'LIBRE') {
      throw conflict('MESA_CON_CONSUMO', 'Cobra la mesa antes de eliminarla.');
    }
    if (mesa._count.comandas > 0) {
      throw conflict('MESA_CON_CONSUMO', 'La mesa tiene comandas sin cobrar.');
    }
    if (mesa._count.ventas > 0) {
      throw conflict(
        'MESA_CON_HISTORIAL',
        'La mesa tiene ventas registradas y no puede eliminarse.',
      );
    }
    if (mesa._count.mesasHijas > 0) {
      throw conflict(
        'MESA_CON_UNION',
        'Desune las mesas del grupo antes de eliminar la principal.',
      );
    }

    await tx.mesa.delete({ where: { id: mesaId } });
    return { id: mesa.id, numero: mesa.numero };
  });
}

/** Desune las mesas hijas directas del grupo. */
export async function desunirMesas(
  tenantId: string,
  mesaPadreId: string,
): Promise<MesaConDetalle> {
  const padre = await prisma.mesa.findFirst({ where: { id: mesaPadreId, tenantId } });
  if (!padre) throw notFound('MESA_NO_ENCONTRADA', 'La mesa no existe.');

  await prisma.$transaction(async (tx) => {
    await tx.mesa.updateMany({
      where: { tenantId, mesaPadreId },
      data: { mesaPadreId: null },
    });
  });

  return getMesa(tenantId, mesaPadreId);
}
