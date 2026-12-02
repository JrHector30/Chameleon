import { z } from 'zod';
import { UUID_RE } from '../../lib/tenant.js';

const uuid = z.string().regex(UUID_RE, 'UUID inválido');

const itemSchema = z.object({
  platoId: uuid,
  cantidad: z.number().int().min(1).max(99),
  notas: z.string().trim().max(200).optional(),
});

const pagoSchema = z.object({
  metodoPago: z.enum(['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA']),
  // Acepta string o number; el servicio lo convierte a Decimal sin float.
  monto: z.union([z.string(), z.number()]),
  referencia: z.string().trim().max(80).optional(),
});

export const checkoutSchema = z.object({
  // UUID v4 del cliente: la PK de Venta es la clave de idempotencia.
  id: uuid.optional(),
  mesaId: uuid.optional(),
  mozoId: uuid.optional(),
  cajaId: uuid,
  clienteDoc: z.string().trim().max(20).optional(),
  notas: z.string().trim().max(300).optional(),
  items: z.array(itemSchema).min(1).max(100),
  pagos: z.array(pagoSchema).min(1).max(10),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
