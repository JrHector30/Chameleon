import { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, notFound } from '../../lib/errors.js';
import type {
  ActualizarCategoriaInput,
  CrearCategoriaInput,
} from './categorias.schemas.js';

function esNombreDuplicado(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
  );
}

export async function listCategorias(tenantId: string) {
  return prisma.categoria.findMany({
    where: { tenantId },
    orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
    include: { _count: { select: { platos: true } } },
  });
}

export async function crearCategoria(
  tenantId: string,
  input: CrearCategoriaInput,
) {
  const orden =
    input.orden ??
    ((await prisma.categoria.aggregate({
      where: { tenantId },
      _max: { orden: true },
    }))._max.orden ?? 0) + 1;

  try {
    return await prisma.categoria.create({
      data: { tenantId, nombre: input.nombre, orden },
      include: { _count: { select: { platos: true } } },
    });
  } catch (error) {
    if (esNombreDuplicado(error)) {
      throw conflict('CATEGORIA_DUPLICADA', 'Ya existe una categoría con ese nombre.');
    }
    throw error;
  }
}

export async function actualizarCategoria(
  tenantId: string,
  categoriaId: string,
  input: ActualizarCategoriaInput,
) {
  try {
    const { count } = await prisma.categoria.updateMany({
      where: { id: categoriaId, tenantId },
      data: input,
    });
    if (count === 0) {
      throw notFound('CATEGORIA_NO_ENCONTRADA', 'La categoría no existe.');
    }

    return await prisma.categoria.findFirstOrThrow({
      where: { id: categoriaId, tenantId },
      include: { _count: { select: { platos: true } } },
    });
  } catch (error) {
    if (esNombreDuplicado(error)) {
      throw conflict('CATEGORIA_DUPLICADA', 'Ya existe una categoría con ese nombre.');
    }
    throw error;
  }
}

export async function eliminarCategoria(tenantId: string, categoriaId: string) {
  const categoria = await prisma.categoria.findFirst({
    where: { id: categoriaId, tenantId },
    select: { id: true, _count: { select: { platos: true } } },
  });
  if (!categoria) {
    throw notFound('CATEGORIA_NO_ENCONTRADA', 'La categoría no existe.');
  }
  if (categoria._count.platos > 0) {
    throw conflict(
      'CATEGORIA_CON_PLATOS',
      'No se puede eliminar una categoría que todavía tiene platos. Muévelos o elimínalos primero.',
    );
  }

  await prisma.categoria.delete({ where: { id: categoriaId } });
}
