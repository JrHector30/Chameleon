import { z } from 'zod';
import { UUID_RE } from '../../lib/tenant.js';

const uuid = z.string().regex(UUID_RE, 'UUID inválido');
const monto = z.union([z.string(), z.number()]);

export const abrirCajaSchema = z.object({
  montoApertura: monto.default(0),
  usuarioId: uuid.optional(),
  notas: z.string().trim().max(160).optional(),
});

export const cerrarCajaSchema = z.object({
  // Si no se envía, se usa el efectivo esperado calculado por el servidor.
  montoCierre: monto.optional(),
  notas: z.string().trim().max(160).optional(),
});

export const movimientoCajaSchema = z.object({
  tipo: z.enum(['INGRESO', 'EGRESO']),
  monto,
  descripcion: z.string().trim().max(160).optional(),
  usuarioId: uuid.optional(),
});

export type AbrirCajaInput = z.infer<typeof abrirCajaSchema>;
export type CerrarCajaInput = z.infer<typeof cerrarCajaSchema>;
export type MovimientoCajaInput = z.infer<typeof movimientoCajaSchema>;
