import { prisma } from '../../db.js';
import { notFound } from '../../lib/errors.js';
import { eliminarImagenPlato } from '../../lib/storage.js';
import type { ActualizarPlatoInput, CrearPlatoInput } from './platos.schemas.js';
import type { ModoImagen } from './imagen.service.js';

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

export async function guardarImagenDePlato(
  tenantId: string,
  platoId: string,
  imagen: { url: string; key: string; modo: ModoImagen },
) {
  const actual = await prisma.plato.findFirst({
    where: { id: platoId, tenantId },
    select: { imagenKey: true },
  });
  if (!actual) throw notFound('PLATO_NO_ENCONTRADO', 'El plato no existe.');

  const plato = await prisma.plato.update({
    where: { id: platoId },
    data: {
      imagenUrl: imagen.url,
      imagenKey: imagen.key,
      imagenModo: imagen.modo,
      imagenActualizada: new Date(),
    },
    include: platoInclude,
  });

  if (actual.imagenKey && actual.imagenKey !== imagen.key) {
    await eliminarImagenPlato(actual.imagenKey);
  }
  return plato;
}

export async function quitarImagenDePlato(tenantId: string, platoId: string) {
  const actual = await prisma.plato.findFirst({
    where: { id: platoId, tenantId },
    select: { imagenKey: true },
  });
  if (!actual) throw notFound('PLATO_NO_ENCONTRADO', 'El plato no existe.');

  const plato = await prisma.plato.update({
    where: { id: platoId },
    data: {
      imagenUrl: null,
      imagenKey: null,
      imagenModo: null,
      imagenActualizada: null,
    },
    include: platoInclude,
  });

  await eliminarImagenPlato(actual.imagenKey);
  return plato;
}
