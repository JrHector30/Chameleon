import { z } from 'zod';

const nombre = z.string().trim().min(2).max(60);

export const crearCategoriaSchema = z.object({
  nombre,
  orden: z.number().int().min(0).max(999).optional(),
});

export const actualizarCategoriaSchema = z
  .object({
    nombre: nombre.optional(),
    orden: z.number().int().min(0).max(999).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo a actualizar.',
  });

export type CrearCategoriaInput = z.infer<typeof crearCategoriaSchema>;
export type ActualizarCategoriaInput = z.infer<typeof actualizarCategoriaSchema>;
