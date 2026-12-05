export type EstadoMesaApi = 'LIBRE' | 'OCUPADA' | 'PAGANDO';
export type AreaDestinoApi = 'BAR' | 'COCINA';
export type EstadoComandaApi = 'PENDIENTE' | 'PREPARANDO' | 'LISTO' | 'ENTREGADO';
export type MetodoPagoApi = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA';

export interface ApiCategoria {
  id: string;
  nombre: string;
  orden: number;
  _count?: { platos: number };
}

export interface ApiPlato {
  id: string;
  nombre: string;
  precio: string;
  disponible: boolean;
  areaDestino: AreaDestinoApi;
  categoriaId: string;
  imagenUrl?: string | null;
  imagenModo?: string | null;
}

export interface ApiMozo {
  id: string;
  nombre: string;
}

export interface ApiPlatoResumen {
  id: string;
  nombre: string;
  areaDestino: AreaDestinoApi;
  precio?: string;
  disponible?: boolean;
  imagenUrl?: string | null;
}

export interface ApiDetalleComanda {
  id: string;
  cantidad: number;
  precioUnitario: string;
  estado: EstadoComandaApi;
  notas: string | null;
  plato: ApiPlatoResumen;
}

export interface ApiComanda {
  id: string;
  mesaId: string;
  mozoId: string;
  estado: EstadoComandaApi;
  notas: string | null;
  creadaEn: string;
  actualizadaEn?: string;
  mesa?: { id: string; numero: number; estado: EstadoMesaApi };
  mozo: ApiMozo;
  detalles: ApiDetalleComanda[];
}

export interface ApiMesaComanda {
  id: string;
  estado: EstadoComandaApi;
  creadaEn: string;
  mozo: ApiMozo;
  detalles: ApiDetalleComanda[];
}

export interface ApiMesa {
  id: string;
  numero: number;
  capacidad: number;
  estado: EstadoMesaApi;
  mesaPadreId: string | null;
  mesaPadre: { id: string; numero: number } | null;
  mesasHijas: Array<{
    id: string;
    numero: number;
    capacidad: number;
    estado: EstadoMesaApi;
  }>;
  comandas: ApiMesaComanda[];
}

export interface ApiCaja {
  id: string;
  usuarioId: string;
  montoApertura: string;
  abiertaEn: string;
}

export interface ApiBootstrap {
  tenant: { id: string; nombre: string };
  caja: ApiCaja | null;
  mozo: ApiMozo | null;
  categorias: ApiCategoria[];
  platos: ApiPlato[];
}

export type EstadoCajaApi = 'ABIERTA' | 'CERRADA';

export interface ApiCajaVentaDetalle {
  id: string;
  cantidad: number;
  precioUnitario: string;
  subtotal: string;
  notas: string | null;
  plato: { id: string; nombre: string; areaDestino: AreaDestinoApi };
}

export interface ApiCajaVenta {
  id: string;
  total: string;
  metodoPago: MetodoPagoApi;
  correlativo: string | null;
  vendidaEn: string;
  mesaNumero: number | null;
  clienteDoc: string | null;
  notas: string | null;
  mozo: string | null;
  pagos: Array<{ metodoPago: MetodoPagoApi; monto: string; referencia: string | null }>;
  detalles: ApiCajaVentaDetalle[];
}

export interface ApiCajaMovimiento {
  id: string;
  tipo: 'APERTURA' | 'VENTA' | 'INGRESO' | 'EGRESO' | 'AJUSTE' | 'CIERRE';
  monto: string;
  descripcion: string | null;
  ventaId: string | null;
  creadoEn: string;
}

export interface ApiCajaResumen {
  id: string;
  estado: EstadoCajaApi;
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
  porMetodo: Array<{ metodoPago: MetodoPagoApi; total: string; tickets: number }>;
  ventas: ApiCajaVenta[];
  movimientos: ApiCajaMovimiento[];
}

export interface ApiPagoVenta {
  id: string;
  metodoPago: MetodoPagoApi;
  monto: string;
  referencia: string | null;
}

export interface ApiVenta {
  id: string;
  total: string;
  metodoPago: MetodoPagoApi;
  vendidaEn: string;
  correlativo?: string | null;
  clienteDoc?: string | null;
  notas?: string | null;
  mesa: { id: string; numero: number; estado: EstadoMesaApi } | null;
  detalles: Array<{
    id: string;
    platoId: string;
    cantidad: number;
    precioUnitario: string;
    subtotal: string;
    notas: string | null;
    plato: { id: string; nombre: string; areaDestino: AreaDestinoApi };
  }>;
  pagos: ApiPagoVenta[];
}

export interface CrearComandaPayload {
  mesaId: string;
  notas?: string;
  items: Array<{ platoId: string; cantidad: number; notas?: string }>;
}

export interface ApiLoteKds {
  platoId: string;
  nombre: string;
  areaDestino: AreaDestinoApi;
  cantidadTotal: number;
  comandas: number;
}

export interface ApiResumenVentas {
  total: string;
  tickets: number;
  ticketPromedio: string;
  porMetodo: Array<{ metodoPago: MetodoPagoApi; total: string; tickets: number }>;
  topPlatos: Array<{
    platoId: string;
    nombre: string;
    cantidad: number;
    total: string;
  }>;
  porHora: Array<{ hora: string; total: string; tickets: number }>;
}

/** Ítem del carrito local antes de convertirse en comanda. */
export interface CartItem {
  platoId: string;
  nombre: string;
  precio: number;
  cantidad: number;
  notas?: string;
  areaDestino: AreaDestinoApi;
}
