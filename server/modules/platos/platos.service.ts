import { prisma } from '../../db.js';
import { notFound } from '../../lib/errors.js';
import type { ActualizarPlatoInput, CrearPlatoInput } from './platos.schemas.js';

const platoInclude = {
  categoria: { select: { id: true, nombre: true, orden: true } },
} as const;

export async function listPlatos(tenantId: string) {
  return prisma.plato.findMany({
    where: { tenantId },
    include: platoInclude,
    orderBy: [{ categoria: { orden: 'asc' } }, { nombre: 'asc' }],
  });
}

export async function crearPlato(tenantId: string, input: CrearPlatoInput) {
  const categoria = await prisma.categoria.findFirst({
    where: { id: input.categoriaId, tenantId },
    select: { id: true },
  });
  if (!categoria) throw notFound('CATEGORIA_NO_ENCONTRADA', 'La categoría no existe.');

  return prisma.plato.create({
    data: {
      tenantId,
      categoriaId: input.categoriaId,
      nombre: input.nombre,
      precio: input.precio,
      disponible: input.disponible,
      areaDestino: input.areaDestino,
    },
    include: platoInclude,
  });
}

export async function actualizarPlato(
  tenantId: string,
  platoId: string,
  input: ActualizarPlatoInput,
) {
  if (input.categoriaId) {
    const categoria = await prisma.categoria.findFirst({
      where: { id: input.categoriaId, tenantId },
      select: { id: true },
    });
    if (!categoria) {
      throw notFound('CATEGORIA_NO_ENCONTRADA', 'La categoría no existe.');
    }
  }

  const { count } = await prisma.plato.updateMany({
    where: { id: platoId, tenantId },
    data: input,
  });
  if (count === 0) throw notFound('PLATO_NO_ENCONTRADO', 'El plato no existe.');

  return prisma.plato.findFirstOrThrow({
    where: { id: platoId, tenantId },
    include: platoInclude,
  });
}
