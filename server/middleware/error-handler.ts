import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error as Error);
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details ?? null,
      },
    });
    return;
  }

  // Multer: archivo demasiado grande o campo inesperado.
  if (error && typeof error === 'object' && (error as { name?: string }).name === 'MulterError') {
    const code = (error as { code?: string }).code;
    res.status(code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error: {
        code: code === 'LIMIT_FILE_SIZE' ? 'ARCHIVO_MUY_GRANDE' : 'SUBIDA_INVALIDA',
        message:
          code === 'LIMIT_FILE_SIZE'
            ? 'La imagen supera el tamaño máximo permitido.'
            : 'No se pudo recibir la imagen enviada.',
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Datos inválidos',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'El registro ya existe (restricción única).',
          details: error.meta ?? null,
        },
      });
      return;
    }
    if (error.code === 'P2025') {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Registro no encontrado.' },
      });
      return;
    }
    if (error.code === 'P2034') {
      res.status(503).json({
        error: {
          code: 'TRANSACTION_CONFLICT',
          message: 'Conflicto de concurrencia. Reintenta la operación.',
        },
      });
      return;
    }
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    res.status(503).json({
      error: {
        code: 'DB_UNAVAILABLE',
        message: 'Base de datos no disponible. Revisa DATABASE_URL o la conexión.',
      },
    });
    return;
  }

  console.error('[api] error no controlado:', error);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Error interno del servidor.',
    },
  });
};
