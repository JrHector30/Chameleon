import process from 'node:process';
import type { RequestHandler, Response } from 'express';
import { AppError } from './errors.js';

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Resuelve el tenant de la petición.
 * MVP: header `x-tenant-id`; si no viene, cae al tenant del seed definido en
 * `DEFAULT_TENANT_ID`. Cuando exista login real, este middleware leerá el
 * tenant del JWT y se elimina el fallback.
 */
export const tenantMiddleware: RequestHandler = (req, _res, next) => {
  const tenantId = req.header('x-tenant-id') ?? process.env.DEFAULT_TENANT_ID;

  if (!tenantId || !UUID_RE.test(tenantId)) {
    next(
      new AppError(
        400,
        'TENANT_REQUIRED',
        'Falta el tenant. Envía el header x-tenant-id con un UUID válido.',
      ),
    );
    return;
  }

  _res.locals.tenantId = tenantId;
  next();
};

export function getTenantId(res: Response): string {
  return res.locals.tenantId as string;
}
