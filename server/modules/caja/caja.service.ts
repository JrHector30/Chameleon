import { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { money } from '../../lib/precision.js';
import type {
  AbrirCajaInput,
  CerrarCajaInput,
  MovimientoCajaInput,
} from './caja.schemas.js';

const cajaInclude = {
  usuario: { select: { id: true, nombre: true, rol: true } },
  ventas: {
    orderBy: { vendidaEn: 'asc' as const },
    select: {
      id: true,
      total: true,
      metodoPago: true,
      correlativo: true,
      vendidaEn: true,
      clienteDoc: true,
      notas: true,
      mesa: { select: { numero: true } },
      mozo: { select: { nombre: true } },
      pagos: { select: { metodoPago: true, monto: true, referencia: true } },
      detalles: {
        orderBy: { id: 'asc' as const },
        select: {
          id: true,
          cantidad: true,
          precioUnitario: true,
          subtotal: true,
          notas: true,
          plato: { select: { id: true, nombre: true, areaDestino: true } },
        },
      },
    },
  },
  movimientos: {
    orderBy: { creadoEn: 'asc' as const },
    select: {
      id: true,
      tipo: true,
      monto: true,
      descripcion: true,
      ventaId: true,
      creadoEn: true,
    },
  },
} satisfies Prisma.CajaTurnoInclude;

type CajaConDetalle = Prisma.CajaTurnoGetPayload<{ include: typeof cajaInclude }>;

export interface CajaResumen {
  id: string;
  estado: 'ABIERTA' | 'CERRADA';
  usuario: { id: string; nombre: string; rol: string };
  montoApertura: string;
  montoCierre: string | null;
  abiertaEn: string;
  cerradaEn: string | null;
  totalVentas: string;
  tickets: number;
  efectivoVentas: string;
  otrosPagos: string;
  ingresos: string;
  egresos: string;
  efectivoEsperado: string;
  diferencia: string | null;
  porMetodo: Array<{ metodoPago: string; total: string; tickets: number }>;
  ventas: Array<{
    id: string;
    total: string;
    metodoPago: string;
    correlativo: string | null;
    vendidaEn: string;
    mesaNumero: number | null;
    clienteDoc: string | null;
    notas: string | null;
    mozo: string | null;
    pagos: Array<{ metodoPago: string; monto: string; referencia: string | null }>;
    detalles: Array<{
      id: string;
      cantidad: number;
      precioUnitario: string;
      subtotal: string;
      notas: string | null;
      plato: { id: string; nombre: string; areaDestino: string };
    }>;
  }>;
  movimientos: Array<{
    id: string;
    tipo: string;
    monto: string;
    descripcion: string | null;
    ventaId: string | null;
    creadoEn: string;
  }>;
}

/**
 * Calcula el arqueo de un turno:
 *  - ventas y su desglose por método de pago
 *  - ingresos/egresos manuales de caja
 *  - efectivo esperado = apertura + efectivo vendido + ingresos - egresos
 *  - diferencia = cierre declarado - efectivo esperado
 */
function resumirCaja(caja: CajaConDetalle): CajaResumen {
  let totalVentas = new Prisma.Decimal(0);
  let ingresos = new Prisma.Decimal(0);
  let egresos = new Prisma.Decimal(0);
  const metodos = new Map<string, { total: Prisma.Decimal; tickets: number }>();

  for (const venta of caja.ventas) {
    totalVentas = totalVentas.add(venta.total);
    for (const pago of venta.pagos) {
      const previo = metodos.get(pago.metodoPago) ?? {
        total: new Prisma.Decimal(0),
        tickets: 0,
      };
      previo.total = previo.total.add(pago.monto);
      previo.tickets += 1;
      metodos.set(pago.metodoPago, previo);
    }
  }

  for (const movimiento of caja.movimientos) {
    if (movimiento.tipo === 'INGRESO') {
      ingresos = ingresos.add(movimiento.monto);
    } else if (movimiento.tipo === 'EGRESO') {
      egresos = egresos.add(movimiento.monto);
    }
  }

  const efectivoVentas = metodos.get('EFECTIVO')?.total ?? new Prisma.Decimal(0);
  const otrosPagos = totalVentas.sub(efectivoVentas);
  const efectivoEsperado = caja.montoApertura
    .add(efectivoVentas)
    .add(ingresos)
    .sub(egresos);
  const diferencia =
    caja.montoCierre !== null ? caja.montoCierre.sub(efectivoEsperado) : null;

  return {
    id: caja.id,
    estado: caja.estado,
    usuario: caja.usuario,
    montoApertura: caja.montoApertura.toFixed(2),
    montoCierre: caja.montoCierre?.toFixed(2) ?? null,
    abiertaEn: caja.abiertaEn.toISOString(),
    cerradaEn: caja.cerradaEn?.toISOString() ?? null,
    totalVentas: totalVentas.toFixed(2),
    tickets: caja.ventas.length,
    efectivoVentas: efectivoVentas.toFixed(2),
    otrosPagos: otrosPagos.toFixed(2),
    ingresos: ingresos.toFixed(2),
    egresos: egresos.toFixed(2),
    efectivoEsperado: efectivoEsperado.toFixed(2),
    diferencia: diferencia?.toFixed(2) ?? null,
    porMetodo: [...metodos.entries()]
      .map(([metodoPago, value]) => ({
        metodoPago,
        total: value.total.toFixed(2),
        tickets: value.tickets,
      }))
      .sort((a, b) => Number(b.total) - Number(a.total)),
    ventas: caja.ventas.map((venta) => ({
      id: venta.id,
      total: venta.total.toFixed(2),
      metodoPago: venta.metodoPago,
      correlativo: venta.correlativo,
      vendidaEn: venta.vendidaEn.toISOString(),
      mesaNumero: venta.mesa?.numero ?? null,
      clienteDoc: venta.clienteDoc,
      notas: venta.notas,
      mozo: venta.mozo?.nombre ?? null,
      pagos: venta.pagos.map((pago) => ({
        metodoPago: pago.metodoPago,
        monto: pago.monto.toFixed(2),
        referencia: pago.referencia,
      })),
      detalles: venta.detalles.map((detalle) => ({
        id: detalle.id,
        cantidad: detalle.cantidad,
        precioUnitario: detalle.precioUnitario.toFixed(2),
        subtotal: detalle.subtotal.toFixed(2),
        notas: detalle.notas,
        plato: {
          id: detalle.plato.id,
          nombre: detalle.plato.nombre,
          areaDestino: detalle.plato.areaDestino,
        },
      })),
    })),
    movimientos: caja.movimientos.map((movimiento) => ({
      id: movimiento.id,
      tipo: movimiento.tipo,
      monto: movimiento.monto.toFixed(2),
      descripcion: movimiento.descripcion,
      ventaId: movimiento.ventaId,
      creadoEn: movimiento.creadoEn.toISOString(),
    })),
  };
}

export async function listarCajas(tenantId: string): Promise<CajaResumen[]> {
  const cajas = await prisma.cajaTurno.findMany({
    where: { tenantId },
    orderBy: { abiertaEn: 'desc' },
    take: 60,
    include: cajaInclude,
  });
  return cajas.map(resumirCaja);
}

export async function cajaActual(tenantId: string): Promise<CajaResumen | null> {
  const caja = await prisma.cajaTurno.findFirst({
    where: { tenantId, estado: 'ABIERTA' },
    orderBy: { abiertaEn: 'desc' },
    include: cajaInclude,
  });
  return caja ? resumirCaja(caja) : null;
}

export async function getCaja(
  tenantId: string,
  cajaId: string,
): Promise<CajaResumen> {
  const caja = await prisma.cajaTurno.findFirst({
    where: { id: cajaId, tenantId },
    include: cajaInclude,
  });
  if (!caja) throw notFound('CAJA_NO_ENCONTRADA', 'La caja no existe.');
  return resumirCaja(caja);
}

export async function abrirCaja(
  tenantId: string,
  input: AbrirCajaInput,
): Promise<CajaResumen> {
  const abierta = await prisma.cajaTurno.findFirst({
    where: { tenantId, estado: 'ABIERTA' },
    select: { id: true },
  });
  if (abierta) {
    throw conflict(
      'CAJA_YA_ABIERTA',
      'Ya hay un turno de caja abierto. Ciérralo antes de abrir otro.',
      { cajaId: abierta.id },
    );
  }

  let usuarioId = input.usuarioId;
  if (usuarioId) {
    const usuario = await prisma.usuario.findFirst({
      where: { id: usuarioId, tenantId, activo: true },
      select: { id: true },
    });
    if (!usuario) {
      throw notFound('USUARIO_NO_ENCONTRADO', 'El usuario de caja no existe o está inactivo.');
    }
  } else {
    const usuario = await prisma.usuario.findFirst({
      where: {
        tenantId,
        activo: true,
        rol: { in: ['ADMIN', 'CAJERO'] },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!usuario) {
      throw notFound(
        'CAJERO_NO_ENCONTRADO',
        'No hay un cajero activo para asignar el turno.',
      );
    }
    usuarioId = usuario.id;
  }

  const montoApertura = money(input.montoApertura);

  const caja = await prisma.$transaction(async (tx) => {
    const creada = await tx.cajaTurno.create({
      data: {
        tenantId,
        usuarioId: usuarioId!,
        montoApertura,
        estado: 'ABIERTA',
      },
    });

    await tx.movimientoCaja.create({
      data: {
        cajaId: creada.id,
        usuarioId: usuarioId!,
        tipo: 'APERTURA',
        monto: montoApertura,
        descripcion: input.notas
          ? `Apertura de caja · ${input.notas}`
          : 'Apertura de caja',
      },
    });

    return tx.cajaTurno.findUniqueOrThrow({
      where: { id: creada.id },
      include: cajaInclude,
    });
  });

  return resumirCaja(caja);
}

export async function registrarMovimiento(
  tenantId: string,
  cajaId: string,
  input: MovimientoCajaInput,
): Promise<CajaResumen> {
  const caja = await prisma.cajaTurno.findFirst({
    where: { id: cajaId, tenantId },
    select: { id: true, estado: true, usuarioId: true },
  });
  if (!caja) throw notFound('CAJA_NO_ENCONTRADA', 'La caja no existe.');
  if (caja.estado !== 'ABIERTA') {
    throw conflict('CAJA_CERRADA', 'No se pueden registrar movimientos en una caja cerrada.');
  }

  let usuarioId = input.usuarioId ?? caja.usuarioId;
  if (input.usuarioId) {
    const usuario = await prisma.usuario.findFirst({
      where: { id: input.usuarioId, tenantId, activo: true },
      select: { id: true },
    });
    if (!usuario) {
      throw notFound('USUARIO_NO_ENCONTRADO', 'El usuario no existe o está inactivo.');
    }
    usuarioId = usuario.id;
  }

  const monto = money(input.monto);
  if (monto.lte(0)) {
    throw badRequest('MONTO_INVALIDO', 'El monto del movimiento debe ser mayor a cero.');
  }

  await prisma.movimientoCaja.create({
    data: {
      cajaId,
      usuarioId,
      tipo: input.tipo,
      monto,
      descripcion: input.descripcion ?? null,
    },
  });

  return getCaja(tenantId, cajaId);
}

export async function cerrarCaja(
  tenantId: string,
  cajaId: string,
  input: CerrarCajaInput,
): Promise<CajaResumen> {
  const caja = await prisma.cajaTurno.findFirst({
    where: { id: cajaId, tenantId },
    include: cajaInclude,
  });
  if (!caja) throw notFound('CAJA_NO_ENCONTRADA', 'La caja no existe.');
  if (caja.estado !== 'ABIERTA') {
    throw conflict('CAJA_CERRADA', 'Este turno de caja ya está cerrado.');
  }

  const resumen = resumirCaja(caja);
  const montoCierre =
    input.montoCierre !== undefined
      ? money(input.montoCierre)
      : new Prisma.Decimal(resumen.efectivoEsperado);
  const diferencia = montoCierre.sub(resumen.efectivoEsperado);

  const cerrada = await prisma.$transaction(async (tx) => {
    await tx.movimientoCaja.create({
      data: {
        cajaId,
        usuarioId: caja.usuarioId,
        tipo: 'CIERRE',
        monto: montoCierre,
        descripcion: `Cierre de caja · diferencia ${diferencia.toFixed(2)}${
          input.notas ? ` · ${input.notas}` : ''
        }`,
      },
    });

    return tx.cajaTurno.update({
      where: { id: cajaId },
      data: {
        estado: 'CERRADA',
        montoCierre,
        cerradaEn: new Date(),
      },
      include: cajaInclude,
    });
  });

  return resumirCaja(cerrada);
}
