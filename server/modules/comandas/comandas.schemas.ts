import { z } from 'zod';
import { UUID_RE } from '../../lib/tenant.js';

const uuid = z.string().regex(UUID_RE, 'UUID inválido');

const itemSchema = z.object({
  platoId: uuid,
  cantidad: z.number().int().min(1).max(99),
  notas: z.string().trim().max(200).optional(),
});

export const crearComandaSchema = z.object({
  // UUID generado por el cliente para idempotencia offline-first.
  id: uuid.optional(),
  mesaId: uuid,
  mozoId: uuid,
  notas: z.string().trim().max(300).optional(),
  items: z.array(itemSchema).min(1).max(100),
});

export const estadoComandaSchema = z.object({
  estado: z.enum(['PENDIENTE', 'PREPARANDO', 'LISTO', 'ENTREGADO']),
});

export const listarComandasQuerySchema = z.object({
  estado: z.enum(['PENDIENTE', 'PREPARANDO', 'LISTO', 'ENTREGADO']).optional(),
  area: z.enum(['BAR', 'COCINA']).optional(),
});

export const kdsQuerySchema = z.object({
  area: z.enum(['BAR', 'COCINA']),
});

export type CrearComandaInput = z.infer<typeof crearComandaSchema>;
export type EstadoComandaInput = z.infer<typeof estadoComandaSchema>['estado'];
