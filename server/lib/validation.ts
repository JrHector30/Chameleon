import type { z } from 'zod';
import { AppError } from './errors.ts';

/**
 * Valida `body` con Zod y lanza un AppError 400 uniforme.
 * Se usa en los controladores antes de tocar la base de datos.
 */
export function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.output<T> {
  const result = schema.safeParse(body);
  if (result.success) return result.data;

  throw new AppError(
    400,
    'VALIDATION_ERROR',
    'Datos inválidos',
    result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    })),
  );
}
