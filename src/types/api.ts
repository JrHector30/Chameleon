export type EstadoMesaApi = 'LIBRE' | 'OCUPADA' | 'PAGANDO';
export type AreaDestinoApi = 'BAR' | 'COCINA';
export type EstadoComandaApi = 'PENDIENTE' | 'PREPARANDO' | 'LISTO' | 'ENTREGADO';
export type MetodoPagoApi = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA';

export interface ApiCategoria {
  id: string;
  nombre: string;
  orden: number;
}

export interface ApiPlato {
  id: string;
  nombre: string;
  precio: string;
  disponible: boolean;
  areaDestino: AreaDestinoApi;
  categoriaId: string;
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
