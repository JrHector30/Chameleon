import { z } from 'zod';
import { UUID_RE } from '../../lib/tenant.js';

const uuid = z.string().regex(UUID_RE, 'UUID inválido');
const precio = z.union([z.string(), z.number()]).transform((value) => String(value));

export const crearPlatoSchema = z.object({
  nombre: z.string().trim().min(2).max(120),
  precio,
  categoriaId: uuid,
  areaDestino: z.enum(['COCINA', 'BAR']).default('COCINA'),
  disponible: z.boolean().default(true),
});

export const actualizarPlatoSchema = z
  .object({
    nombre: z.string().trim().min(2).max(120).optional(),
    precio: precio.optional(),
    categoriaId: uuid.optional(),
    areaDestino: z.enum(['COCINA', 'BAR']).optional(),
    disponible: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo a actualizar.',
  });

export type CrearPlatoInput = z.infer<typeof crearPlatoSchema>;
export type ActualizarPlatoInput = z.infer<typeof actualizarPlatoSchema>;
