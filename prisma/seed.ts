/**
 * Seed de datos reales de un restaurante de pruebas.
 *
 * Es idempotente: usa UUIDs fijos y upserts, por lo que se puede ejecutar
 * varias veces sin duplicar catálogo ni mesas.
 *
 *   npm run db:seed
 */
import process from 'node:process';
import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222201';
const CAJERO_ID = '22222222-2222-4222-8222-222222222202';
const MOZO_ID = '22222222-2222-4222-8222-222222222203';
const COCINA_ID = '22222222-2222-4222-8222-222222222204';
const CAJA_ID = '33333333-3333-4333-8333-333333333301';

const T = (n: number) => `55555555-5555-4555-8555-5555555555${String(n).padStart(2, '0')}`;
const M = (n: number) => `77777777-7777-4777-8777-7777777777${String(n).padStart(2, '0')}`;
const I = (n: number) => `66666666-6666-4666-8666-6666666666${String(n).padStart(2, '0')}`;
const C = (n: number) => `44444444-4444-4444-8444-4444444444${String(n).padStart(2, '0')}`;

const dinero = (n: number) => new Prisma.Decimal(n).toDecimalPlaces(2);

async function main() {
  console.log('🌱 Sembrando datos de Chameleon POS...');

  await prisma.$transaction(
    async (tx) => {
      await tx.tenant.upsert({
        where: { id: TENANT_ID },
        update: { nombre: 'Chameleon Demo', ruc: '20123456789' },
        create: { id: TENANT_ID, nombre: 'Chameleon Demo', ruc: '20123456789' },
      });

      const usuarios = [
        { id: ADMIN_ID, nombre: 'Ana Admin', rol: 'ADMIN' as const, pinHash: null },
        { id: CAJERO_ID, nombre: 'Carla Cajera', rol: 'CAJERO' as const, pinHash: null },
        { id: MOZO_ID, nombre: 'Javier Mozo', rol: 'MOZO' as const, pinHash: null },
        { id: COCINA_ID, nombre: 'Mario Cocina', rol: 'COCINA' as const, pinHash: null },
      ];
      for (const u of usuarios) {
        await tx.usuario.upsert({
          where: { id: u.id },
          update: { nombre: u.nombre, rol: u.rol, pinHash: u.pinHash, activo: true },
          create: { ...u, tenantId: TENANT_ID },
        });
      }

      const categorias = [
        { id: C(1), nombre: 'Sopas', orden: 1 },
        { id: C(2), nombre: 'Ensaladas', orden: 2 },
        { id: C(3), nombre: 'Pastas', orden: 3 },
        { id: C(4), nombre: 'Panadería', orden: 4 },
        { id: C(5), nombre: 'Bebidas', orden: 5 },
        { id: C(6), nombre: 'Postres', orden: 6 },
      ];
      for (const c of categorias) {
        await tx.categoria.upsert({
          where: { id: c.id },
          update: { nombre: c.nombre, orden: c.orden },
          create: { ...c, tenantId: TENANT_ID },
        });
      }

      const insumos = [
        { id: I(1), nombre: 'Harina', unidadMedida: 'KG' as const, stockActual: 25, stockMinimo: 5, costoUnitario: 4.2 },
        { id: I(2), nombre: 'Queso mozzarella', unidadMedida: 'KG' as const, stockActual: 1.2, stockMinimo: 2, costoUnitario: 28.5 },
        { id: I(3), nombre: 'Tomate', unidadMedida: 'KG' as const, stockActual: 12, stockMinimo: 3, costoUnitario: 5.8 },
        { id: I(4), nombre: 'Pollo', unidadMedida: 'KG' as const, stockActual: 8.5, stockMinimo: 2, costoUnitario: 16.9 },
        { id: I(5), nombre: 'Leche', unidadMedida: 'LT' as const, stockActual: 15, stockMinimo: 4, costoUnitario: 5.1 },
        { id: I(6), nombre: 'Café molido', unidadMedida: 'KG' as const, stockActual: 3, stockMinimo: 0.5, costoUnitario: 42 },
        { id: I(7), nombre: 'Crema de leche', unidadMedida: 'LT' as const, stockActual: 6, stockMinimo: 1, costoUnitario: 18 },
        { id: I(8), nombre: 'Pan artesanal', unidadMedida: 'UNID' as const, stockActual: 60, stockMinimo: 12, costoUnitario: 1.2 },
        { id: I(9), nombre: 'Limón', unidadMedida: 'KG' as const, stockActual: 6, stockMinimo: 1, costoUnitario: 6.5 },
        { id: I(10), nombre: 'Azúcar', unidadMedida: 'KG' as const, stockActual: 20, stockMinimo: 4, costoUnitario: 3.4 },
        { id: I(11), nombre: 'Fideos', unidadMedida: 'KG' as const, stockActual: 18, stockMinimo: 4, costoUnitario: 6.9 },
        { id: I(12), nombre: 'Mantequilla', unidadMedida: 'KG' as const, stockActual: 0.15, stockMinimo: 0.5, costoUnitario: 32 },
        { id: I(13), nombre: 'Zapallo', unidadMedida: 'KG' as const, stockActual: 9, stockMinimo: 2, costoUnitario: 4.8 },
        { id: I(14), nombre: 'Huevo', unidadMedida: 'UNID' as const, stockActual: 90, stockMinimo: 24, costoUnitario: 0.75 },
      ];
      for (const ins of insumos) {
        await tx.insumo.upsert({
          where: { id: ins.id },
          update: {
            nombre: ins.nombre,
            unidadMedida: ins.unidadMedida,
            stockActual: ins.stockActual,
            stockMinimo: ins.stockMinimo,
            costoUnitario: ins.costoUnitario,
            activo: true,
          },
          create: { ...ins, tenantId: TENANT_ID },
        });
      }

      const platos = [
        { id: T(1), categoriaId: C(1), nombre: 'Sopa de casa', precio: 18, areaDestino: 'COCINA' as const },
        { id: T(2), categoriaId: C(1), nombre: 'Crema de zapallo', precio: 16, areaDestino: 'COCINA' as const },
        { id: T(3), categoriaId: C(2), nombre: 'Ensalada césar', precio: 22, areaDestino: 'COCINA' as const },
        { id: T(4), categoriaId: C(2), nombre: 'Ensalada caprese', precio: 20, areaDestino: 'COCINA' as const },
        { id: T(5), categoriaId: C(3), nombre: 'Pasta alfredo', precio: 28, areaDestino: 'COCINA' as const },
        { id: T(6), categoriaId: C(3), nombre: 'Tallarines rojos', precio: 26, areaDestino: 'COCINA' as const },
        { id: T(7), categoriaId: C(4), nombre: 'Pan de ajo', precio: 8, areaDestino: 'COCINA' as const },
        { id: T(8), categoriaId: C(4), nombre: 'Croissant', precio: 7, areaDestino: 'COCINA' as const },
        { id: T(9), categoriaId: C(5), nombre: 'Limonada', precio: 10, areaDestino: 'BAR' as const },
        { id: T(10), categoriaId: C(5), nombre: 'Café americano', precio: 9, areaDestino: 'BAR' as const },
        { id: T(11), categoriaId: C(5), nombre: 'Chicha morada', precio: 9, areaDestino: 'BAR' as const },
        { id: T(12), categoriaId: C(6), nombre: 'Tiramisú', precio: 14, areaDestino: 'COCINA' as const },
        { id: T(13), categoriaId: C(6), nombre: 'Cheesecake', precio: 15, areaDestino: 'COCINA' as const },
      ];
      for (const p of platos) {
        await tx.plato.upsert({
          where: { id: p.id },
          update: {
            nombre: p.nombre,
            categoriaId: p.categoriaId,
            precio: dinero(p.precio),
            areaDestino: p.areaDestino,
            disponible: true,
          },
          create: {
            ...p,
            precio: dinero(p.precio),
            disponible: true,
            tenantId: TENANT_ID,
          },
        });
      }

      // Escandallo técnico (cantidad por unidad vendida).
      const recetas: Array<[number, number, number]> = [
        [1, 4, 0.15], [1, 11, 0.08], [1, 3, 0.05],
        [2, 13, 0.2], [2, 7, 0.05], [2, 5, 0.05],
        [3, 4, 0.12], [3, 2, 0.03], [3, 8, 1],
        [4, 3, 0.15], [4, 2, 0.08],
        [5, 11, 0.18], [5, 7, 0.08], [5, 2, 0.03],
        [6, 11, 0.18], [6, 3, 0.12],
        [7, 8, 1], [7, 12, 0.02],
        [8, 1, 0.06], [8, 12, 0.03],
        [9, 9, 0.1], [9, 10, 0.02],
        [10, 6, 0.012],
        [11, 10, 0.03], [11, 9, 0.02],
        [12, 2, 0.06], [12, 6, 0.01],
        [13, 2, 0.08], [13, 10, 0.04],
      ];
      for (const [plato, insumo, cantidad] of recetas) {
        await tx.recetaInsumo.upsert({
          where: { platoId_insumoId: { platoId: T(plato), insumoId: I(insumo) } },
          update: { cantidadRequerida: new Prisma.Decimal(cantidad) },
          create: {
            platoId: T(plato),
            insumoId: I(insumo),
            cantidadRequerida: new Prisma.Decimal(cantidad),
          },
        });
      }

      for (let n = 1; n <= 12; n++) {
        const capacidad = n <= 4 ? 2 : n <= 9 ? 4 : 6;
        // Mesa 11 es la mesa padre del grupo unido 11 + 12.
        const mesaPadreId = n === 12 ? M(11) : null;
        await tx.mesa.upsert({
          where: { tenantId_numero: { tenantId: TENANT_ID, numero: n } },
          update: { capacidad, mesaPadreId },
          create: {
            id: M(n),
            tenantId: TENANT_ID,
            numero: n,
            capacidad,
            estado: 'LIBRE',
            mesaPadreId,
          },
        });
      }

      await tx.cajaTurno.upsert({
        where: { id: CAJA_ID },
        update: {},
        create: {
          id: CAJA_ID,
          tenantId: TENANT_ID,
          usuarioId: CAJERO_ID,
          montoApertura: dinero(100),
          estado: 'ABIERTA',
        },
      });
    },
    {
      maxWait: 10000,
      timeout: 30000,
    }
  );

  console.log('✅ Seed completado.');
  console.log(`   Tenant : ${TENANT_ID}`);
  console.log(`   Caja   : ${CAJA_ID} (ABIERTA)`);
  console.log('   Usuarios: Ana Admin, Carla Cajera, Javier Mozo, Mario Cocina');
}

main()
  .catch((error) => {
    console.error('❌ Seed falló:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });