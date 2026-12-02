import { randomUUID } from 'node:crypto';
import { Prisma, type MetodoPago } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, notFound, badRequest } from '../../lib/errors.js';
import { detachMesaTree, getMesaTreeIds } from '../../lib/mesa-tree.js';
import { money, moneySum, qty } from '../../lib/precision.js';
import type { CheckoutInput } from './checkout.schemas.js';

const ventaInclude = {
  mesa: {
    select: { id: true, numero: true, estado: true, mesaPadreId: true },
  },
  caja: { select: { id: true, estado: true } },
  detalles: {
    orderBy: { id: 'asc' },
    include: { plato: { select: { id: true, nombre: true, areaDestino: true } } },
  },
  pagos: true,
} satisfies Prisma.VentaInclude;

export type VentaConDetalle = Prisma.VentaGetPayload<{ include: typeof ventaInclude }>;

export interface CheckoutResult {
  venta: VentaConDetalle;
  alreadyProcessed: boolean;
}

function esP2034(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034'
  );
}

function esP2002(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Checkout atómico ACID (Regla 1).
 *
 * Todo ocurre dentro de UNA transacción:
 *   1. idempotencia por UUID
 *   2. caja abierta
 *   3. lock de mesa
 *   4. explosión de receta + lock ordenado de insumos
 *   5. venta + detalle + pagos
 *   6. descuento de stock + Kardex
 *   7. liberación/desacople recursivo de mesas
 *   8. movimiento de caja (si hay efectivo)
 *
 * Cualquier fallo revierte TODO. Nunca se asienta dinero sin inventario.
 */
export async function checkout(
  tenantId: string,
  input: CheckoutInput,
): Promise<CheckoutResult> {
  const ventaId = input.id ?? randomUUID();

  for (let intento = 1; intento <= 3; intento++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          // 1) Idempotencia: un reintento del mismo ticket devuelve el existente.
          const existente = await tx.venta.findFirst({
            where: { id: ventaId, tenantId },
            include: ventaInclude,
          });
          if (existente) {
            return { venta: existente, alreadyProcessed: true };
          }

          // 2) Caja abierta y del tenant.
          const caja = await tx.cajaTurno.findFirst({
            where: { id: input.cajaId, tenantId },
            select: { id: true, estado: true, usuarioId: true },
          });
          if (!caja) {
            throw notFound('CAJA_NO_ENCONTRADA', 'La caja indicada no existe.');
          }
          if (caja.estado !== 'ABIERTA') {
            throw conflict('CAJA_CERRADA', 'La caja está cerrada. Abre un turno.');
          }

          // 3) Lock de la mesa. Si ya está libre, no hay consumo que cobrar.
          if (input.mesaId) {
            const mesas = await tx.$queryRaw<Array<{ id: string; estado: string }>>`
              SELECT id, estado::text AS estado
                FROM mesas
               WHERE id = ${input.mesaId}::uuid
                 AND "tenantId" = ${tenantId}::uuid
               FOR UPDATE
            `;
            if (mesas.length === 0) {
              throw notFound('MESA_NO_ENCONTRADA', 'La mesa no existe.');
            }
            if (mesas[0].estado === 'LIBRE') {
              // Una mesa raíz puede estar LIBRE mientras una hija unida tiene
              // consumo (p. ej. la comanda se tomó en la hija).
              const idsGrupo = await getMesaTreeIds(tx, tenantId, input.mesaId);
              const abiertas = await tx.comanda.count({
                where: {
                  tenantId,
                  mesaId: { in: idsGrupo },
                  estado: { not: 'ENTREGADO' },
                },
              });
              if (abiertas === 0) {
                throw conflict(
                  'MESA_LIBRE',
                  'La mesa está libre: no hay una comanda abierta para cobrar.',
                );
              }
            }
          }

          // 4) Precios desde la base de datos (nunca desde el cliente).
          const platoIds = [...new Set(input.items.map((item) => item.platoId))];
          const platos = await tx.plato.findMany({
            where: { id: { in: platoIds }, tenantId },
            include: {
              recetas: {
                include: {
                  insumo: {
                    select: { id: true, nombre: true, unidadMedida: true },
                  },
                },
              },
            },
          });
          if (platos.length !== platoIds.length) {
            throw notFound('PLATO_NO_ENCONTRADO', 'Algún plato vendido no existe.');
          }

          const platoPorId = new Map(platos.map((plato) => [plato.id, plato]));
          for (const item of input.items) {
            const plato = platoPorId.get(item.platoId)!;
            if (!plato.disponible) {
              throw conflict(
                'PLATO_NO_DISPONIBLE',
                `El plato "${plato.nombre}" no está disponible.`,
                { platoId: plato.id },
              );
            }
          }

          const lineas = input.items.map((item) => {
            const plato = platoPorId.get(item.platoId)!;
            const precioUnitario = money(plato.precio);
            return {
              platoId: item.platoId,
              cantidad: item.cantidad,
              precioUnitario,
              subtotal: money(precioUnitario.mul(item.cantidad)),
              notas: item.notas ?? null,
            };
          });

          const total = moneySum(lineas.map((linea) => linea.subtotal));

          // 5) Pagos: se validan antes de escribir nada.
          const pagos = input.pagos.map((pago) => ({
            metodoPago: pago.metodoPago as MetodoPago,
            monto: money(pago.monto),
            referencia: pago.referencia ?? null,
          }));
          for (const pago of pagos) {
            if (pago.monto.lessThanOrEqualTo(0)) {
              throw badRequest('PAGO_INVALIDO', 'Cada pago debe ser mayor que cero.');
            }
          }
          const totalPagado = moneySum(pagos.map((pago) => pago.monto));
          if (!totalPagado.equals(total)) {
            throw badRequest(
              'PAGOS_NO_CUADRAN',
              'La suma de los pagos no coincide con el total de la venta.',
              {
                total: total.toFixed(2),
                pagado: totalPagado.toFixed(2),
              },
            );
          }

          // 6) Explosión de receta agregada por insumo.
          const requeridoPorInsumo = new Map<string, Prisma.Decimal>();
          const infoInsumo = new Map<
            string,
            { nombre: string; unidadMedida: string }
          >();

          for (const linea of lineas) {
            const plato = platoPorId.get(linea.platoId)!;
            for (const receta of plato.recetas) {
              const requerido = qty(receta.cantidadRequerida.mul(linea.cantidad));
              if (requerido.lessThanOrEqualTo(0)) continue;
              const previo =
                requeridoPorInsumo.get(receta.insumoId) ?? new Prisma.Decimal(0);
              requeridoPorInsumo.set(receta.insumoId, previo.add(requerido));
              infoInsumo.set(receta.insumoId, {
                nombre: receta.insumo.nombre,
                unidadMedida: receta.insumo.unidadMedida,
              });
            }
          }

          const insumoIds = [...requeridoPorInsumo.keys()].sort();

          if (insumoIds.length > 0) {
            // Lock ordenado por id: elimina deadlocks entre checkouts concurrentes.
            const insumosBloqueados = await tx.$queryRaw<
              Array<{
                id: string;
                stockActual: string;
                costoUnitario: string;
              }>
            >`
              SELECT id,
                     "stockActual"::text AS "stockActual",
                     "costoUnitario"::text AS "costoUnitario"
                FROM insumos
               WHERE id IN (${Prisma.join(
                 insumoIds.map((id) => Prisma.sql`${id}::uuid`),
               )})
                 AND "tenantId" = ${tenantId}::uuid
               ORDER BY id
               FOR UPDATE
            `;

            if (insumosBloqueados.length !== insumoIds.length) {
              throw notFound(
                'INSUMO_NO_ENCONTRADO',
                'Falta un insumo de la receta en el inventario.',
              );
            }

            const faltantes = insumosBloqueados
              .map((insumo) => {
                const requerido = requeridoPorInsumo.get(insumo.id)!;
                const disponible = new Prisma.Decimal(insumo.stockActual);
                if (disponible.greaterThanOrEqualTo(requerido)) return null;
                const info = infoInsumo.get(insumo.id)!;
                return {
                  insumoId: insumo.id,
                  nombre: info.nombre,
                  unidadMedida: info.unidadMedida,
                  requerido: requerido.toFixed(3),
                  disponible: disponible.toFixed(3),
                };
              })
              .filter((item): item is NonNullable<typeof item> => item !== null);

            if (faltantes.length > 0) {
              throw conflict(
                'STOCK_INSUFICIENTE',
                'No hay stock suficiente para completar la venta.',
                { insumos: faltantes },
              );
            }
          }

          // 7) Venta + detalle + desglose de pagos (misma transacción).
          const correlativo = `B001-${new Date()
            .toISOString()
            .slice(0, 10)
            .replace(/-/g, '')}-${ventaId.slice(0, 8).toUpperCase()}`;

          await tx.venta.create({
            data: {
              id: ventaId,
              tenantId,
              mesaId: input.mesaId ?? null,
              mozoId: input.mozoId ?? null,
              cajaId: input.cajaId,
              total,
              metodoPago: pagos[0].metodoPago,
              clienteDoc: input.clienteDoc ?? null,
              correlativo,
              notas: input.notas ?? null,
              detalles: {
                create: lineas.map((linea) => ({
                  platoId: linea.platoId,
                  cantidad: linea.cantidad,
                  precioUnitario: linea.precioUnitario,
                  subtotal: linea.subtotal,
                  notas: linea.notas,
                })),
              },
              pagos: { create: pagos },
            },
          });

          // 8) Descuento de stock + Kardex inmutable.
          if (insumoIds.length > 0) {
            const bloqueados = await tx.insumo.findMany({
              where: { id: { in: insumoIds }, tenantId },
              select: { id: true, stockActual: true, costoUnitario: true },
            });
            const saldoPorId = new Map(
              bloqueados.map((insumo) => [insumo.id, insumo.stockActual]),
            );

            for (const insumoId of insumoIds) {
              const requerido = requeridoPorInsumo.get(insumoId)!;
              const saldoAnterior =
                saldoPorId.get(insumoId) ?? new Prisma.Decimal(0);
              const saldoNuevo = saldoAnterior.sub(requerido);
              const costo = bloqueados.find((i) => i.id === insumoId)?.costoUnitario;

              await tx.insumo.update({
                where: { id: insumoId },
                data: { stockActual: saldoNuevo },
              });
              await tx.movimientoStock.create({
                data: {
                  tenantId,
                  insumoId,
                  ventaId,
                  tipo: 'VENTA',
                  cantidad: requerido.negated(),
                  stockResultante: saldoNuevo,
                  costoUnitario: costo ?? null,
                  nota: `Venta ${ventaId}`,
                },
              });
            }
          }

          // 9) Cerrar comandas abiertas de todo el grupo y liberar/desacoplar.
          if (input.mesaId) {
            const mesaIds = await getMesaTreeIds(tx, tenantId, input.mesaId);
            const comandas = await tx.comanda.findMany({
              where: {
                tenantId,
                mesaId: { in: mesaIds },
                estado: { not: 'ENTREGADO' },
              },
              select: { id: true },
            });
            if (comandas.length > 0) {
              const ids = comandas.map((comanda) => comanda.id);
              await tx.comanda.updateMany({
                where: { id: { in: ids } },
                data: { estado: 'ENTREGADO' },
              });
              await tx.detalleComanda.updateMany({
                where: { comandaId: { in: ids } },
                data: { estado: 'ENTREGADO' },
              });
            }

            await detachMesaTree(tx, tenantId, input.mesaId);
          }

          // 10) Ingreso de caja por el efectivo (idempotente por ventaId único).
          const efectivo = moneySum(
            pagos
              .filter((pago) => pago.metodoPago === 'EFECTIVO')
              .map((pago) => pago.monto),
          );
          if (efectivo.greaterThan(0)) {
            await tx.movimientoCaja.create({
              data: {
                cajaId: input.cajaId,
                usuarioId: caja.usuarioId,
                ventaId,
                tipo: 'VENTA',
                monto: efectivo,
                descripcion: `Cobro de venta ${ventaId}`,
              },
            });
          }

          const venta = await tx.venta.findUniqueOrThrow({
            where: { id: ventaId },
            include: ventaInclude,
          });

          return { venta, alreadyProcessed: false };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5_000,
          timeout: 15_000,
        },
      );
    } catch (error) {
      // Deadlock/serialization: reintento acotado con backoff.
      if (esP2034(error) && intento < 3) {
        await sleep(50 * intento * intento);
        continue;
      }

      // Carrera de dos checkouts con el mismo UUID: devolver el ya asentado.
      if (esP2002(error)) {
        const existente = await prisma.venta.findFirst({
          where: { id: ventaId, tenantId },
          include: ventaInclude,
        });
        if (existente) return { venta: existente, alreadyProcessed: true };
      }

      throw error;
    }
  }

  // Inalcanzable: el bucle o retorna o lanza.
  throw new Error('Checkout no pudo completarse.');
}
