import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { getTenantId } from '../../lib/tenant.js';
import { parseBody } from '../../lib/validation.js';
import { emitMesaActualizada } from '../../realtime.js';
import { checkoutSchema } from './checkout.schemas.js';
import { checkout } from './checkout.service.js';

export const checkoutRouter = Router();

checkoutRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(checkoutSchema, req.body);
    const { venta, alreadyProcessed } = await checkout(tenantId, input);

    // Evento de salón para reflejar la mesa liberada en otros terminales.
    if (venta.mesa) await emitMesaActualizada(tenantId, venta.mesa);

    res.status(alreadyProcessed ? 200 : 201).json({ venta, alreadyProcessed });
  }),
);
