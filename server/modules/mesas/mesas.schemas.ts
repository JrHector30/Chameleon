import { z } from 'zod';
import { UUID_RE } from '../../lib/tenant.js';

const uuid = z.string().regex(UUID_RE, 'UUID inválido');

export const estadoMesaSchema = z.object({
  estado: z.enum(['LIBRE', 'OCUPADA', 'PAGANDO']),
});

export const unirMesasSchema = z.object({
  mesaIds: z.array(uuid).min(1).max(20),
});

export const crearMesaSchema = z.object({
  numero: z.number().int().min(1).max(999).optional(),
  capacidad: z.number().int().min(1).max(30).default(4),
});

export type EstadoMesaInput = z.infer<typeof estadoMesaSchema>['estado'];
export type UnirMesasInput = z.infer<typeof unirMesasSchema>;
export { uuid };
