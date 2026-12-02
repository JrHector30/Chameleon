import 'dotenv/config.js';
import http from 'node:http';
import process from 'node:process';
import { createApp } from './app.ts';
import { disconnectPrisma } from './db.ts';
import { closeRealtime, initRealtime } from './realtime.ts';

const app = createApp();
const server = http.createServer(app);
initRealtime(server);

const port = Number(process.env.API_PORT ?? 3001);

server.listen(port, () => {
  console.log(`🦎 Chameleon API en http://localhost:${port}`);
  console.log(`   Health: http://localhost:${port}/api/health`);
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[api] ${signal} recibido, cerrando...`);

  await closeRealtime();
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });

  // Failsafe: no dejar el proceso colgado más de 10 s.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
