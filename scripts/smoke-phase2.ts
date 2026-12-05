/**
 * Smoke test de la Fase 2 (Core Backend).
 *
 * Requisitos:
 *   - PostgreSQL migrado y con seed (`npm run db:migrate && npm run db:seed`)
 *   - API levantada (`npm run dev:api` o `npm run start:api`)
 *
 * Uso:
 *   npm run test:smoke
 *   API_URL=http://localhost:3101 npm run test:smoke
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import process from 'node:process';
import { PrismaClient } from '@prisma/client';
import { io, type Socket } from 'socket.io-client';

const prisma = new PrismaClient();
const API = process.env.API_URL ?? 'http://localhost:3001';
let socket: Socket | null = null;

function esperarEvento<T>(client: Socket, evento: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.off(evento, handler);
      reject(new Error(`Timeout esperando el evento "${evento}".`));
    }, timeoutMs);

    const handler = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };
    client.once(evento, handler);
  });
}

const TENANT = '11111111-1111-4111-8111-111111111111';
const CAJA_SEED = '33333333-3333-4333-8333-333333333301';
let CAJA = CAJA_SEED;
const MOZO = '22222222-2222-4222-8222-222222222203';
const PLATO_SOPA = '55555555-5555-4555-8555-555555555501';
const PLATO_LIMONADA = '55555555-5555-4555-8555-555555555509';
const PLATO_CAFE = '55555555-5555-4555-8555-555555555510';
const PLATO_CROISSANT = '55555555-5555-4555-8555-555555555508';

interface ApiResponse<T = any> {
  status: number;
  body: T;
}

async function api<T = any>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<ApiResponse<T>> {
  const response = await fetch(`${API}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      'x-tenant-id': TENANT,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as T) : (undefined as T),
  };
}

function ok(message: string) {
  console.log(`  ✓ ${message}`);
}

async function stockDe(insumoId: string): Promise<number> {
  const insumo = await prisma.insumo.findUniqueOrThrow({ where: { id: insumoId } });
  return Number(insumo.stockActual);
}

async function mesaPorNumero(numero: number) {
  const mesa = await prisma.mesa.findUniqueOrThrow({
    where: { tenantId_numero: { tenantId: TENANT, numero } },
    include: {
      mesasHijas: { select: { id: true, numero: true } },
      mesaPadre: { select: { id: true, numero: true } },
    },
  });
  return mesa;
}

async function main() {
  console.log(`\n🔎 Smoke Fase 2 → ${API}\n`);

  // ── Health ────────────────────────────────────────────────────────────
  const health = await api<{ status: string; db: string }>('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.db, 'up');
  ok('healthcheck OK');

  // Usa la caja abierta del turno actual (el seed puede tener otra cerrada).
  const cajaActual = await api<{ caja: { id: string; estado: string } | null }>(
    '/api/caja/actual',
  );
  if (cajaActual.body.caja?.estado === 'ABIERTA') {
    CAJA = cajaActual.body.caja.id;
  } else {
    const abrir = await api<{ caja: { id: string } }>('/api/caja/abrir', {
      method: 'POST',
      body: { montoApertura: 50 },
    });
    assert.equal(abrir.status, 201);
    CAJA = abrir.body.caja.id;
  }

  // ── Mesas ─────────────────────────────────────────────────────────────
  const mesas = await api<{ mesas: Array<{ id: string; numero: number }> }>('/api/mesas');
  assert.equal(mesas.status, 200);
  assert.equal(mesas.body.mesas.length, 12);

  // ── WebSocket del KDS ─────────────────────────────────────────────────
  socket = io(API, {
    transports: ['websocket'],
    query: { tenantId: TENANT, area: 'COCINA' },
  });
  await new Promise<void>((resolve, reject) => {
    socket!.once('connect', () => resolve());
    socket!.once('connect_error', (error) => reject(error));
  });
  ok('Socket.io conectado al room KDS de COCINA');

  const eventoComanda = esperarEvento<{ id: string }>(socket, 'comanda:creada');

  const mesa1 = mesas.body.mesas.find((m) => m.numero === 1)!;
  const mesa2 = mesas.body.mesas.find((m) => m.numero === 2)!;
  const mesa3 = mesas.body.mesas.find((m) => m.numero === 3)!;
  const mesa4 = mesas.body.mesas.find((m) => m.numero === 4)!;
  const mesa6 = mesas.body.mesas.find((m) => m.numero === 6)!;
  ok('GET /api/mesas devuelve 12 mesas del seed');

  // ── Comanda + idempotencia ────────────────────────────────────────────
  const comandaId = randomUUID();
  const comandaBody = {
    id: comandaId,
    mesaId: mesa1.id,
    mozoId: MOZO,
    items: [
      { platoId: PLATO_SOPA, cantidad: 2 },
      { platoId: PLATO_LIMONADA, cantidad: 2, notas: 'Sin hielo' },
    ],
  };

  const inicioEvento = performance.now();
  const comanda = await api<{ comanda: { id: string; estado: string; detalles: any[] }; created: boolean }>(
    '/api/comandas',
    { method: 'POST', body: comandaBody },
  );
  const evento = await eventoComanda;
  const latenciaKds = performance.now() - inicioEvento;

  assert.equal(comanda.status, 201);
  assert.equal(comanda.body.created, true);
  assert.equal(comanda.body.comanda.detalles.length, 2);
  assert.equal(evento.id, comandaId);
  assert.ok(latenciaKds < 1000, `latencia KDS inesperada: ${latenciaKds} ms`);
  ok(`POST /api/comandas crea la comanda con precios de la BD`);
  ok(`KDS recibió comanda:creada por WebSocket en ${latenciaKds.toFixed(0)} ms`);

  const duplicada = await api<{ created: boolean }>('/api/comandas', {
    method: 'POST',
    body: comandaBody,
  });
  assert.equal(duplicada.status, 200);
  assert.equal(duplicada.body.created, false);
  ok('comanda idempotente: mismo UUID no se duplica');

  const mesaOcupada = await api<{ mesa: { estado: string } }>(`/api/mesas/${mesa1.id}`);
  assert.equal(mesaOcupada.body.mesa.estado, 'OCUPADA');
  ok('la mesa pasa a OCUPADA en la misma transacción');

  // ── KDS ───────────────────────────────────────────────────────────────
  const kdsCocina = await api<{ lotes: Array<{ nombre: string; cantidadTotal: number }> }>(
    '/api/comandas/kds/lotes?area=COCINA',
  );
  assert.equal(kdsCocina.status, 200);
  const sopaLote = kdsCocina.body.lotes.find((l) => l.nombre === 'Sopa de casa');
  assert.equal(sopaLote?.cantidadTotal, 2);
  const kdsBar = await api<{ lotes: Array<{ nombre: string; cantidadTotal: number }> }>(
    '/api/comandas/kds/lotes?area=BAR',
  );
  assert.equal(kdsBar.body.lotes.find((l) => l.nombre === 'Limonada')?.cantidadTotal, 2);
  ok('KDS agrupa lotes por área (COCINA y BAR)');

  // ── Estados ───────────────────────────────────────────────────────────
  const preparando = await api<{ comanda: { estado: string } }>(
    `/api/comandas/${comandaId}/estado`,
    { method: 'PATCH', body: { estado: 'PREPARANDO' } },
  );
  assert.equal(preparando.body.comanda.estado, 'PREPARANDO');
  ok('PATCH estado de comanda (PREPARANDO)');

  // ── Checkout atómico ──────────────────────────────────────────────────
  const polloAntes = await stockDe('66666666-6666-4666-8666-666666666604');
  const fideosAntes = await stockDe('66666666-6666-4666-8666-666666666611');
  const tomateAntes = await stockDe('66666666-6666-4666-8666-666666666603');
  const limonAntes = await stockDe('66666666-6666-4666-8666-666666666609');
  const azucarAntes = await stockDe('66666666-6666-4666-8666-666666666610');

  const ventaId = randomUUID();
  const checkoutBody = {
    id: ventaId,
    mesaId: mesa1.id,
    mozoId: MOZO,
    cajaId: CAJA,
    clienteDoc: '12345678',
    items: [
      { platoId: PLATO_SOPA, cantidad: 2 },
      { platoId: PLATO_LIMONADA, cantidad: 2 },
    ],
    pagos: [
      { metodoPago: 'EFECTIVO', monto: 36 },
      { metodoPago: 'TARJETA', monto: 20, referencia: 'POS-001' },
    ],
  };

  const venta = await api<{
    venta: {
      id: string;
      total: string;
      mesa: { estado: string } | null;
      pagos: any[];
    };
    alreadyProcessed: boolean;
  }>('/api/checkout', { method: 'POST', body: checkoutBody });

  assert.equal(venta.status, 201);
  assert.equal(venta.body.alreadyProcessed, false);
  assert.equal(Number(venta.body.venta.total), 56);
  assert.equal(venta.body.venta.pagos.length, 2);
  assert.equal(venta.body.venta.mesa?.estado, 'LIBRE');
  ok('checkout 201: venta + pagos + mesa LIBRE');

  assert.equal(await stockDe('66666666-6666-4666-8666-666666666604'), Number((polloAntes - 0.3).toFixed(3)));
  assert.equal(await stockDe('66666666-6666-4666-8666-666666666611'), Number((fideosAntes - 0.16).toFixed(3)));
  assert.equal(await stockDe('66666666-6666-4666-8666-666666666603'), Number((tomateAntes - 0.1).toFixed(3)));
  assert.equal(await stockDe('66666666-6666-4666-8666-666666666609'), Number((limonAntes - 0.2).toFixed(3)));
  assert.equal(await stockDe('66666666-6666-4666-8666-666666666610'), Number((azucarAntes - 0.04).toFixed(3)));
  ok('explosión de receta: stock descontado exacto');

  const kardex = await prisma.movimientoStock.count({ where: { ventaId } });
  assert.equal(kardex, 5);
  const cajaMov = await prisma.movimientoCaja.findFirstOrThrow({ where: { ventaId } });
  assert.equal(Number(cajaMov.monto), 36);
  ok('Kardex (5 movimientos) + ingreso de caja por efectivo (36)');

  const idempotente = await api<{ alreadyProcessed: boolean }>('/api/checkout', {
    method: 'POST',
    body: checkoutBody,
  });
  assert.equal(idempotente.status, 200);
  assert.equal(idempotente.body.alreadyProcessed, true);
  const kardexTrasReintento = await prisma.movimientoStock.count({ where: { ventaId } });
  assert.equal(kardexTrasReintento, 5);
  ok('checkout idempotente: reintento no duplica venta ni stock');

  // ── Rollback por stock insuficiente ───────────────────────────────────
  const comandaCroissant = await api<{ comanda: { id: string } }>('/api/comandas', {
    method: 'POST',
    body: {
      mesaId: mesa2.id,
      mozoId: MOZO,
      items: [{ platoId: PLATO_CROISSANT, cantidad: 20 }],
    },
  });
  assert.equal(comandaCroissant.status, 201);

  const mantequillaAntes = await stockDe('66666666-6666-4666-8666-666666666612');
  const ventaFallidaId = randomUUID();
  const fallido = await api<{ error: { code: string } }>('/api/checkout', {
    method: 'POST',
    body: {
      id: ventaFallidaId,
      mesaId: mesa2.id,
      cajaId: CAJA,
      items: [{ platoId: PLATO_CROISSANT, cantidad: 20 }],
      pagos: [{ metodoPago: 'EFECTIVO', monto: 140 }],
    },
  });
  assert.equal(fallido.status, 409);
  assert.equal(fallido.body.error.code, 'STOCK_INSUFICIENTE');
  assert.equal(await prisma.venta.findUnique({ where: { id: ventaFallidaId } }), null);
  assert.equal(await stockDe('66666666-6666-4666-8666-666666666612'), mantequillaAntes);
  const mesa2Db = await mesaPorNumero(2);
  assert.equal(mesa2Db.estado, 'OCUPADA');
  ok('rollback ACID: sin stock → 409, sin venta, sin descuento y mesa intacta');

  // ── Pago que no cuadra ────────────────────────────────────────────────
  await api('/api/comandas', {
    method: 'POST',
    body: { mesaId: mesa6.id, mozoId: MOZO, items: [{ platoId: PLATO_CAFE, cantidad: 1 }] },
  });
  const descuadre = await api<{ error: { code: string } }>('/api/checkout', {
    method: 'POST',
    body: {
      mesaId: mesa6.id,
      cajaId: CAJA,
      items: [{ platoId: PLATO_CAFE, cantidad: 1 }],
      pagos: [{ metodoPago: 'EFECTIVO', monto: 10 }],
    },
  });
  assert.equal(descuadre.status, 400);
  assert.equal(descuadre.body.error.code, 'PAGOS_NO_CUADRAN');
  ok('pagos descuadrados → 400 PAGOS_NO_CUADRAN');

  // ── Unión y desacople recursivo ───────────────────────────────────────
  const union = await api(`/api/mesas/${mesa3.id}/unir`, {
    method: 'POST',
    body: { mesaIds: [mesa4.id] },
  });
  assert.equal(union.status, 200);
  const mesa4Unida = await mesaPorNumero(4);
  assert.equal(mesa4Unida.mesaPadreId, mesa3.id);
  ok('unión de mesas 3 + 4');

  assert.equal(
    (
      await api('/api/comandas', {
        method: 'POST',
        body: {
          mesaId: mesa3.id,
          mozoId: MOZO,
          items: [{ platoId: PLATO_LIMONADA, cantidad: 1 }],
        },
      })
    ).status,
    201,
  );

  const checkoutUnion = await api('/api/checkout', {
    method: 'POST',
    body: {
      mesaId: mesa3.id,
      cajaId: CAJA,
      items: [{ platoId: PLATO_LIMONADA, cantidad: 1 }],
      pagos: [{ metodoPago: 'YAPE', monto: 10, referencia: 'YAPE-1' }],
    },
  });
  assert.equal(checkoutUnion.status, 201);

  const mesa3Db = await mesaPorNumero(3);
  const mesa4Db = await mesaPorNumero(4);
  assert.equal(mesa3Db.estado, 'LIBRE');
  assert.equal(mesa3Db.mesaPadreId, null);
  assert.equal(mesa4Db.estado, 'LIBRE');
  assert.equal(mesa4Db.mesaPadreId, null);
  ok('checkout libera y desacopla recursivamente las mesas unidas');

  console.log('\n✅ Fase 2 verificada end-to-end.\n');
}

main()
  .catch((error) => {
    console.error('\n❌ Smoke test falló:\n', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    socket?.disconnect();
    await prisma.$disconnect();
  });
