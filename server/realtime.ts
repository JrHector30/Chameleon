import process from 'node:process';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { AreaDestino } from '@prisma/client';
import { UUID_RE } from './lib/tenant.js';
import { publicarEvento } from './lib/event-bus.js';

let io: Server | null = null;

export function initRealtime(httpServer: HttpServer): Server {
  const corsOrigin = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim())
    : true;

  io = new Server(httpServer, {
    cors: { origin: corsOrigin },
    // Latencia objetivo del KDS: transporte websocket primero.
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    const joinRoom = (tenantId: unknown, area: unknown) => {
      if (typeof tenantId !== 'string' || !UUID_RE.test(tenantId)) return;
      socket.join(`tenant:${tenantId}`);
      if (area === 'BAR' || area === 'COCINA') {
        socket.join(`tenant:${tenantId}:kds:${area}`);
      }
    };

    joinRoom(socket.handshake.query.tenantId, socket.handshake.query.area);

    // El cliente puede unirse después de conectar (p. ej. al elegir área).
    socket.on('join', (payload: { tenantId?: unknown; area?: unknown }) => {
      joinRoom(payload?.tenantId, payload?.area);
    });
  });

  return io;
}

export function closeRealtime(): Promise<void> {
  return new Promise((resolve) => {
    if (!io) return resolve();
    io.close(() => resolve());
  });
}

export async function emitMesaActualizada(
  tenantId: string,
  payload: unknown,
): Promise<void> {
  io?.to(`tenant:${tenantId}`).emit('mesa:actualizada', payload);
  await publicarEvento(tenantId, 'mesa:actualizada', payload);
}

export async function emitComandaCreada(
  tenantId: string,
  comanda: unknown,
  areas: AreaDestino[],
): Promise<void> {
  io?.to(`tenant:${tenantId}`).emit('comanda:creada', comanda);
  for (const area of new Set(areas)) {
    io?.to(`tenant:${tenantId}:kds:${area}`).emit('comanda:creada', comanda);
  }
  await publicarEvento(tenantId, 'comanda:creada', comanda);
}

export async function emitComandaActualizada(
  tenantId: string,
  comanda: unknown,
  areas: AreaDestino[],
): Promise<void> {
  io?.to(`tenant:${tenantId}`).emit('comanda:actualizada', comanda);
  for (const area of new Set(areas)) {
    io?.to(`tenant:${tenantId}:kds:${area}`).emit('comanda:actualizada', comanda);
  }
  await publicarEvento(tenantId, 'comanda:actualizada', comanda);
}
