import { Router } from 'express';
import multer from 'multer';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId, UUID_RE } from '../../lib/tenant.js';
import { badRequest } from '../../lib/errors.js';
import { guardarImagenPlato } from '../../lib/storage.js';
import { parseBody } from '../../lib/validation.js';
import { actualizarPlatoSchema, crearPlatoSchema } from './platos.schemas.js';
import {
  actualizarPlato,
  crearPlato,
  guardarImagenDePlato,
  listPlatos,
  quitarImagenDePlato,
} from './platos.service.js';
import { limiteSubidaBytes, procesarImagenPlato } from './imagen.service.js';

export const platosRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: limiteSubidaBytes(), files: 1 },
});

function platoId(raw: string): string {
  if (!UUID_RE.test(raw)) {
    throw badRequest('ID_INVALIDO', 'El id del plato no es un UUID válido.');
  }
  return raw;
}

platosRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const tenantId = getTenantId(res);
    res.json({ platos: await listPlatos(tenantId) });
  }),
);

platosRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const plato = await crearPlato(tenantId, parseBody(crearPlatoSchema, req.body));
    res.status(201).json({ plato });
  }),
);

platosRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(actualizarPlatoSchema, req.body);
    const plato = await actualizarPlato(tenantId, platoId(req.params.id), input);
    res.json({ plato });
  }),
);

/**
 * Sube una foto, la transforma (cenital + composición circular) y guarda un
 * WebP optimizado. El plato ya debe existir: el guardado de datos es
 * independiente de la imagen para que un fallo de IA no lo bloquee.
 */
platosRouter.post(
  '/:id/imagen',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const id = platoId(req.params.id);

    if (!req.file?.buffer?.length) {
      throw badRequest(
        'ARCHIVO_REQUERIDO',
        'Envía una imagen en el campo multipart "file".',
      );
    }

    let resultado;
    try {
      resultado = await procesarImagenPlato(
        req.file.buffer,
        req.file.mimetype || 'application/octet-stream',
      );
    } catch (error) {
      throw badRequest(
        'IMAGEN_INVALIDA',
        `No se pudo procesar la imagen. ${
          error instanceof Error ? error.message : ''
        }`.trim(),
      );
    }

    const guardada = await guardarImagenPlato(tenantId, id, resultado.buffer);
    const plato = await guardarImagenDePlato(tenantId, id, {
      url: guardada.url,
      key: guardada.key,
      modo: resultado.modo,
    });

    res.json({
      plato,
      imagen: {
        modo: resultado.modo,
        advertencia: resultado.advertencia,
        ancho: resultado.ancho,
        alto: resultado.alto,
        bytes: resultado.buffer.byteLength,
        storage: guardada.driver,
        url: guardada.url,
      },
    });
  }),
);

platosRouter.delete(
  '/:id/imagen',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const plato = await quitarImagenDePlato(tenantId, platoId(req.params.id));
    res.json({ plato });
  }),
);
