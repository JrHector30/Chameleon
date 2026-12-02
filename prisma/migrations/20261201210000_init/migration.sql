-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ADMIN', 'CAJERO', 'MOZO', 'COCINA');

-- CreateEnum
CREATE TYPE "EstadoMesa" AS ENUM ('LIBRE', 'OCUPADA', 'PAGANDO');

-- CreateEnum
CREATE TYPE "AreaDestino" AS ENUM ('BAR', 'COCINA');

-- CreateEnum
CREATE TYPE "UnidadMedida" AS ENUM ('KG', 'LT', 'UNID');

-- CreateEnum
CREATE TYPE "EstadoComanda" AS ENUM ('PENDIENTE', 'PREPARANDO', 'LISTO', 'ENTREGADO');

-- CreateEnum
CREATE TYPE "MetodoPago" AS ENUM ('EFECTIVO', 'YAPE', 'PLIN', 'TARJETA');

-- CreateEnum
CREATE TYPE "EstadoCaja" AS ENUM ('ABIERTA', 'CERRADA');

-- CreateEnum
CREATE TYPE "TipoMovimientoCaja" AS ENUM ('APERTURA', 'VENTA', 'INGRESO', 'EGRESO', 'AJUSTE', 'CIERRE');

-- CreateEnum
CREATE TYPE "TipoMovimientoStock" AS ENUM ('VENTA', 'COMPRA', 'AJUSTE', 'MERMA', 'DEVOLUCION');

-- CreateEnum
CREATE TYPE "EstadoSync" AS ENUM ('PENDING', 'SYNCED', 'FAILED');

-- CreateTable
CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "ruc" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "pinHash" TEXT,
    "rol" "RolUsuario" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mesas" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "capacidad" INTEGER NOT NULL DEFAULT 4,
    "estado" "EstadoMesa" NOT NULL DEFAULT 'LIBRE',
    "mesaPadreId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mesas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categorias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platos" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "categoriaId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "disponible" BOOLEAN NOT NULL DEFAULT true,
    "areaDestino" "AreaDestino" NOT NULL,
    "imagenUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insumos" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "unidadMedida" "UnidadMedida" NOT NULL,
    "stockActual" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "stockMinimo" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "costoUnitario" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "insumos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receta_insumos" (
    "id" UUID NOT NULL,
    "platoId" UUID NOT NULL,
    "insumoId" UUID NOT NULL,
    "cantidadRequerida" DECIMAL(12,3) NOT NULL,

    CONSTRAINT "receta_insumos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_stock" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "insumoId" UUID NOT NULL,
    "ventaId" UUID,
    "tipo" "TipoMovimientoStock" NOT NULL,
    "cantidad" DECIMAL(12,3) NOT NULL,
    "stockResultante" DECIMAL(12,3) NOT NULL,
    "costoUnitario" DECIMAL(12,4),
    "nota" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comandas" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "mesaId" UUID NOT NULL,
    "mozoId" UUID NOT NULL,
    "estado" "EstadoComanda" NOT NULL DEFAULT 'PENDIENTE',
    "notas" TEXT,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadaEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comandas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "detalles_comanda" (
    "id" UUID NOT NULL,
    "comandaId" UUID NOT NULL,
    "platoId" UUID NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "precioUnitario" DECIMAL(10,2) NOT NULL,
    "notas" TEXT,
    "estado" "EstadoComanda" NOT NULL DEFAULT 'PENDIENTE',

    CONSTRAINT "detalles_comanda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ventas" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "mesaId" UUID,
    "mozoId" UUID,
    "cajaId" UUID NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "metodoPago" "MetodoPago" NOT NULL,
    "clienteDoc" TEXT,
    "correlativo" TEXT,
    "notas" TEXT,
    "vendidaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "detalles_venta" (
    "id" UUID NOT NULL,
    "ventaId" UUID NOT NULL,
    "platoId" UUID NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precioUnitario" DECIMAL(10,2) NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "notas" TEXT,

    CONSTRAINT "detalles_venta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagos_venta" (
    "id" UUID NOT NULL,
    "ventaId" UUID NOT NULL,
    "metodoPago" "MetodoPago" NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "referencia" TEXT,

    CONSTRAINT "pagos_venta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cajas_turno" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "montoApertura" DECIMAL(12,2) NOT NULL,
    "montoCierre" DECIMAL(12,2),
    "estado" "EstadoCaja" NOT NULL DEFAULT 'ABIERTA',
    "abiertaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradaEn" TIMESTAMP(3),

    CONSTRAINT "cajas_turno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_caja" (
    "id" UUID NOT NULL,
    "cajaId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "ventaId" UUID,
    "tipo" "TipoMovimientoCaja" NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "descripcion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_caja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_queue" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "accion" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "syncStatus" "EstadoSync" NOT NULL DEFAULT 'PENDING',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sincronizadoEn" TIMESTAMP(3),

    CONSTRAINT "sync_queue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_ruc_key" ON "tenants"("ruc");

-- CreateIndex
CREATE INDEX "usuarios_tenantId_rol_activo_idx" ON "usuarios"("tenantId", "rol", "activo");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_tenantId_nombre_key" ON "usuarios"("tenantId", "nombre");

-- CreateIndex
CREATE INDEX "mesas_tenantId_estado_idx" ON "mesas"("tenantId", "estado");

-- CreateIndex
CREATE INDEX "mesas_mesaPadreId_idx" ON "mesas"("mesaPadreId");

-- CreateIndex
CREATE UNIQUE INDEX "mesas_tenantId_numero_key" ON "mesas"("tenantId", "numero");

-- CreateIndex
CREATE INDEX "categorias_tenantId_orden_idx" ON "categorias"("tenantId", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_tenantId_nombre_key" ON "categorias"("tenantId", "nombre");

-- CreateIndex
CREATE INDEX "platos_tenantId_categoriaId_disponible_idx" ON "platos"("tenantId", "categoriaId", "disponible");

-- CreateIndex
CREATE INDEX "platos_tenantId_areaDestino_disponible_idx" ON "platos"("tenantId", "areaDestino", "disponible");

-- CreateIndex
CREATE UNIQUE INDEX "platos_tenantId_nombre_key" ON "platos"("tenantId", "nombre");

-- CreateIndex
CREATE INDEX "insumos_tenantId_activo_idx" ON "insumos"("tenantId", "activo");

-- CreateIndex
CREATE UNIQUE INDEX "insumos_tenantId_nombre_key" ON "insumos"("tenantId", "nombre");

-- CreateIndex
CREATE INDEX "receta_insumos_insumoId_idx" ON "receta_insumos"("insumoId");

-- CreateIndex
CREATE UNIQUE INDEX "receta_insumos_platoId_insumoId_key" ON "receta_insumos"("platoId", "insumoId");

-- CreateIndex
CREATE INDEX "movimientos_stock_tenantId_creadoEn_idx" ON "movimientos_stock"("tenantId", "creadoEn");

-- CreateIndex
CREATE INDEX "movimientos_stock_insumoId_creadoEn_idx" ON "movimientos_stock"("insumoId", "creadoEn");

-- CreateIndex
CREATE INDEX "movimientos_stock_ventaId_idx" ON "movimientos_stock"("ventaId");

-- CreateIndex
CREATE INDEX "comandas_tenantId_estado_creadaEn_idx" ON "comandas"("tenantId", "estado", "creadaEn");

-- CreateIndex
CREATE INDEX "comandas_mesaId_estado_idx" ON "comandas"("mesaId", "estado");

-- CreateIndex
CREATE INDEX "detalles_comanda_comandaId_idx" ON "detalles_comanda"("comandaId");

-- CreateIndex
CREATE INDEX "detalles_comanda_platoId_estado_idx" ON "detalles_comanda"("platoId", "estado");

-- CreateIndex
CREATE INDEX "ventas_tenantId_vendidaEn_idx" ON "ventas"("tenantId", "vendidaEn");

-- CreateIndex
CREATE INDEX "ventas_cajaId_idx" ON "ventas"("cajaId");

-- CreateIndex
CREATE UNIQUE INDEX "ventas_tenantId_correlativo_key" ON "ventas"("tenantId", "correlativo");

-- CreateIndex
CREATE INDEX "detalles_venta_ventaId_idx" ON "detalles_venta"("ventaId");

-- CreateIndex
CREATE INDEX "detalles_venta_platoId_idx" ON "detalles_venta"("platoId");

-- CreateIndex
CREATE INDEX "pagos_venta_ventaId_idx" ON "pagos_venta"("ventaId");

-- CreateIndex
CREATE INDEX "cajas_turno_tenantId_estado_idx" ON "cajas_turno"("tenantId", "estado");

-- CreateIndex
CREATE INDEX "cajas_turno_usuarioId_estado_idx" ON "cajas_turno"("usuarioId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_caja_ventaId_key" ON "movimientos_caja"("ventaId");

-- CreateIndex
CREATE INDEX "movimientos_caja_cajaId_creadoEn_idx" ON "movimientos_caja"("cajaId", "creadoEn");

-- CreateIndex
CREATE INDEX "movimientos_caja_usuarioId_creadoEn_idx" ON "movimientos_caja"("usuarioId", "creadoEn");

-- CreateIndex
CREATE INDEX "sync_queue_tenantId_syncStatus_creadoEn_idx" ON "sync_queue"("tenantId", "syncStatus", "creadoEn");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mesas" ADD CONSTRAINT "mesas_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mesas" ADD CONSTRAINT "mesas_mesaPadreId_fkey" FOREIGN KEY ("mesaPadreId") REFERENCES "mesas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platos" ADD CONSTRAINT "platos_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platos" ADD CONSTRAINT "platos_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "categorias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insumos" ADD CONSTRAINT "insumos_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receta_insumos" ADD CONSTRAINT "receta_insumos_platoId_fkey" FOREIGN KEY ("platoId") REFERENCES "platos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receta_insumos" ADD CONSTRAINT "receta_insumos_insumoId_fkey" FOREIGN KEY ("insumoId") REFERENCES "insumos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_insumoId_fkey" FOREIGN KEY ("insumoId") REFERENCES "insumos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comandas" ADD CONSTRAINT "comandas_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comandas" ADD CONSTRAINT "comandas_mesaId_fkey" FOREIGN KEY ("mesaId") REFERENCES "mesas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comandas" ADD CONSTRAINT "comandas_mozoId_fkey" FOREIGN KEY ("mozoId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_comanda" ADD CONSTRAINT "detalles_comanda_comandaId_fkey" FOREIGN KEY ("comandaId") REFERENCES "comandas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_comanda" ADD CONSTRAINT "detalles_comanda_platoId_fkey" FOREIGN KEY ("platoId") REFERENCES "platos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_mesaId_fkey" FOREIGN KEY ("mesaId") REFERENCES "mesas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_mozoId_fkey" FOREIGN KEY ("mozoId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "cajas_turno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_venta" ADD CONSTRAINT "detalles_venta_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_venta" ADD CONSTRAINT "detalles_venta_platoId_fkey" FOREIGN KEY ("platoId") REFERENCES "platos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_venta" ADD CONSTRAINT "pagos_venta_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cajas_turno" ADD CONSTRAINT "cajas_turno_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cajas_turno" ADD CONSTRAINT "cajas_turno_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "cajas_turno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_queue" ADD CONSTRAINT "sync_queue_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
