import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler';
import { getTenantId } from '../../lib/tenant';
import { parseBody } from '../../lib/validation';
import { emitMesaActualizada } from '../../realtime';
import { checkoutSchema } from './checkout.schemas';
import { checkout } from './checkout.service';

export const checkoutRouter = Router();

checkoutRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getTenantId(res);
    const input = parseBody(checkoutSchema, req.body);
    const { venta, alreadyProcessed } = await checkout(tenantId, input);

    // Evento de salón para reflejar la mesa liberada en otros terminales.
    if (venta.mesa) emitMesaActualizada(tenantId, venta.mesa);

    res.status(alreadyProcessed ? 200 : 201).json({ venta, alreadyProcessed });
  }),
);
