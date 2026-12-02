import { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';

export const ventaInclude = {
  mesa: {
    select: { id: true, numero: true, estado: true, mesaPadreId: true },
  },
  caja: { select: { id: true, estado: true } },
  detalles: {
    orderBy: { id: 'asc' },
    include: {
      plato: { select: { id: true, nombre: true, areaDestino: true } },
    },
  },
  pagos: true,
} satisfies Prisma.VentaInclude;

export type VentaConDetalle = Prisma.VentaGetPayload<{ include: typeof ventaInclude }>;

export async function listVentas(
  tenantId: string,
  desde: Date,
  hasta: Date,
  limit: number,
): Promise<VentaConDetalle[]> {
  return prisma.venta.findMany({
    where: { tenantId, vendidaEn: { gte: desde, lte: hasta } },
    include: ventaInclude,
    orderBy: { vendidaEn: 'desc' },
    take: limit,
  });
}

export interface ResumenVentas {
  total: string;
  tickets: number;
  ticketPromedio: string;
  porMetodo: Array<{ metodoPago: string; total: string; tickets: number }>;
  topPlatos: Array<{
    platoId: string;
    nombre: string;
    cantidad: number;
    total: string;
  }>;
  porHora: Array<{ hora: string; total: string; tickets: number }>;
}

/**
 * Resumen del periodo para Dashboard y arqueo de caja.
 * Se calcula en memoria sobre el detalle: el volumen de un turno es pequeño y
 * así se evita duplicar la lógica de importes (Decimal) en SQL.
 */
export async function resumenVentas(
  tenantId: string,
  desde: Date,
  hasta: Date,
): Promise<ResumenVentas> {
  const ventas = await prisma.venta.findMany({
    where: { tenantId, vendidaEn: { gte: desde, lte: hasta } },
    include: {
      pagos: true,
      detalles: {
        include: { plato: { select: { id: true, nombre: true } } },
      },
    },
    orderBy: { vendidaEn: 'asc' },
  });

  let total = new Prisma.Decimal(0);
  const metodos = new Map<string, { total: Prisma.Decimal; tickets: number }>();
  const platos = new Map<
    string,
    { nombre: string; cantidad: number; total: Prisma.Decimal }
  >();
  const horas = new Map<string, { total: Prisma.Decimal; tickets: number }>();

  for (const venta of ventas) {
    total = total.add(venta.total);

    for (const pago of venta.pagos) {
      const previo = metodos.get(pago.metodoPago) ?? {
        total: new Prisma.Decimal(0),
        tickets: 0,
      };
      previo.total = previo.total.add(pago.monto);
      previo.tickets += 1;
      metodos.set(pago.metodoPago, previo);
    }

    for (const detalle of venta.detalles) {
      const previo = platos.get(detalle.platoId) ?? {
        nombre: detalle.plato.nombre,
        cantidad: 0,
        total: new Prisma.Decimal(0),
      };
      previo.cantidad += detalle.cantidad;
      previo.total = previo.total.add(detalle.subtotal);
      platos.set(detalle.platoId, previo);
    }

    const fecha = new Date(venta.vendidaEn);
    const hora = `${String(fecha.getHours()).padStart(2, '0')}:00`;
    const previoHora = horas.get(hora) ?? {
      total: new Prisma.Decimal(0),
      tickets: 0,
    };
    previoHora.total = previoHora.total.add(venta.total);
    previoHora.tickets += 1;
    horas.set(hora, previoHora);
  }

  const tickets = ventas.length;
  const ticketPromedio = tickets > 0 ? total.div(tickets) : new Prisma.Decimal(0);

  return {
    total: total.toFixed(2),
    tickets,
    ticketPromedio: ticketPromedio.toFixed(2),
    porMetodo: [...metodos.entries()]
      .map(([metodoPago, value]) => ({
        metodoPago,
        total: value.total.toFixed(2),
        tickets: value.tickets,
      }))
      .sort((a, b) => Number(b.total) - Number(a.total)),
    topPlatos: [...platos.entries()]
      .map(([platoId, value]) => ({
        platoId,
        nombre: value.nombre,
        cantidad: value.cantidad,
        total: value.total.toFixed(2),
      }))
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 8),
    porHora: [...horas.entries()]
      .map(([hora, value]) => ({
        hora,
        total: value.total.toFixed(2),
        tickets: value.tickets,
      }))
      .sort((a, b) => a.hora.localeCompare(b.hora)),
  };
}
