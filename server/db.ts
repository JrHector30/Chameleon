/**
 * Cliente Prisma único para todo el proceso Node.
 *
 * - En desarrollo se reutiliza la instancia global para no agotar el pool de
 *   conexiones cuando Vite/tsx recargan el servidor.
 * - `$transaction` (ver docs/ARQUITECTURA-FASE-1.md) es el único punto de
 *   escritura del checkout.
 */
import process from 'node:process';
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // `query` solo en dev y bajo demanda: en producción es demasiado ruidoso.
    log:
      process.env.NODE_ENV === 'development'
        ? ['warn', 'error']
        : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Cierra el pool ordenadamente (SIGINT/SIGTERM). Evita conexiones huérfanas
 * en despliegues con reinicio frecuente.
 */
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
