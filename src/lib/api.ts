import type {
  ApiBootstrap,
  ApiCajaResumen,
  ApiCategoria,
  ApiComanda,
  ApiLoteKds,
  ApiMesa,
  ApiPlato,
  ApiResumenVentas,
  ApiVenta,
  AreaDestinoApi,
  CrearComandaPayload,
  EstadoComandaApi,
  MetodoPagoApi,
} from '../types/api';

/**
 * Tenant de desarrollo. Debe coincidir con el seed y con DEFAULT_TENANT_ID.
 * En producción vendrá del login/JWT.
 */
export const TENANT_ID =
  import.meta.env.VITE_TENANT_ID ?? '11111111-1111-4111-8111-111111111111';

/**
 * URL del API. Vacío = mismo origen (Vite proxya /api en :3000 hacia :3001).
 */
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE_URL}/api${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      'x-tenant-id': TENANT_ID,
      ...(init.headers ?? {}),
    },
  });

  return parseResponse<T>(response);
}

/** Multipart: no fijar `content-type`, el navegador añade el boundary. */
async function requestForm<T>(path: string, body: FormData): Promise<T> {
  const response = await fetch(`${BASE_URL}/api${path}`, {
    method: 'POST',
    headers: { 'x-tenant-id': TENANT_ID },
    body,
  });

  return parseResponse<T>(response);
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const error = body?.error ?? {};
    throw new ApiError(
      response.status,
      error.code ?? 'REQUEST_FAILED',
      error.message ?? `Error ${response.status}`,
      error.details,
    );
  }

  return body as T;
}

export interface SubidaImagenPlato {
  plato: ApiPlato;
  imagen: {
    modo: 'CENITAL' | 'BASICA';
    advertencia: string | null;
    ancho: number;
    alto: number;
    bytes: number;
    storage: 'local' | 'firebase';
    url: string;
  };
}

export interface CheckoutPayload {  id?: string;
  mesaId?: string;
  mozoId?: string;
  cajaId: string;
  clienteDoc?: string;
  notas?: string;
  items: Array<{ platoId: string; cantidad: number; notas?: string }>;
  pagos: Array<{ metodoPago: MetodoPagoApi; monto: string; referencia?: string }>;
}

export const api = {
  bootstrap: () => request<ApiBootstrap>('/bootstrap'),

  mesas: (estado?: string) =>
    request<{ mesas: ApiMesa[] }>(
      `/mesas${estado ? `?estado=${encodeURIComponent(estado)}` : ''}`,
    ),

  crearMesa: (capacidad: number, numero?: number) =>
    request<{ mesa: ApiMesa }>('/mesas', {
      method: 'POST',
      body: JSON.stringify({ capacidad, numero }),
    }),

  unirMesas: (mesaPadreId: string, mesaIds: string[]) =>
    request<{ mesa: ApiMesa }>(`/mesas/${mesaPadreId}/unir`, {
      method: 'POST',
      body: JSON.stringify({ mesaIds }),
    }),

  desunirMesas: (mesaPadreId: string) =>
    request<{ mesa: ApiMesa }>(`/mesas/${mesaPadreId}/desunir`, {
      method: 'POST',
    }),

  eliminarMesa: (mesaId: string) =>
    request<{ mesa: { id: string; numero: number } }>(`/mesas/${mesaId}`, {
      method: 'DELETE',
    }),

  comandas: () => request<{ comandas: ApiComanda[] }>('/comandas'),

  kdsLotes: (area: AreaDestinoApi) =>
    request<{ area: AreaDestinoApi; lotes: ApiLoteKds[] }>(
      `/comandas/kds/lotes?area=${area}`,
    ),

  crearComanda: (payload: CrearComandaPayload & { mozoId: string }) =>
    request<{ comanda: ApiComanda; created: boolean }>('/comandas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  actualizarEstadoComanda: (id: string, estado: EstadoComandaApi) =>
    request<{ comanda: ApiComanda }>(`/comandas/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ estado }),
    }),

  actualizarEstadoDetalle: (
    comandaId: string,
    detalleId: string,
    estado: EstadoComandaApi,
  ) =>
    request<{ comanda: ApiComanda }>(
      `/comandas/${comandaId}/detalles/${detalleId}/estado`,
      { method: 'PATCH', body: JSON.stringify({ estado }) },
    ),

  checkout: (payload: CheckoutPayload) =>
    request<{ venta: ApiVenta; alreadyProcessed: boolean }>('/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  ventas: (desde?: string, hasta?: string, limit = 100) => {
    const params = new URLSearchParams();
    if (desde) params.set('desde', desde);
    if (hasta) params.set('hasta', hasta);
    params.set('limit', String(limit));
    return request<{ ventas: ApiVenta[]; desde: string; hasta: string }>(
      `/ventas?${params.toString()}`,
    );
  },

  resumenVentas: (desde?: string, hasta?: string) => {
    const params = new URLSearchParams();
    if (desde) params.set('desde', desde);
    if (hasta) params.set('hasta', hasta);
    return request<{ resumen: ApiResumenVentas; desde: string; hasta: string }>(
      `/ventas/resumen?${params.toString()}`,
    );
  },

  crearPlato: (payload: {
    nombre: string;
    precio: number | string;
    categoriaId: string;
    areaDestino: 'COCINA' | 'BAR';
    disponible?: boolean;
  }) =>
    request<{ plato: ApiPlato }>('/platos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  actualizarPlato: (
    id: string,
    payload: Partial<{
      nombre: string;
      precio: number | string;
      categoriaId: string;
      areaDestino: 'COCINA' | 'BAR';
      disponible: boolean;
    }>,
  ) =>
    request<{ plato: ApiPlato }>(`/platos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  platos: () => request<{ platos: ApiPlato[] }>('/platos'),

  subirImagenPlato: (id: string, file: File | Blob) => {
    const body = new FormData();
    const nombre = file instanceof File ? file.name : 'plato.jpg';
    body.append('file', file, nombre);
    return requestForm<SubidaImagenPlato>(`/platos/${id}/imagen`, body);
  },

  eliminarImagenPlato: (id: string) =>
    request<{ plato: ApiPlato }>(`/platos/${id}/imagen`, { method: 'DELETE' }),

  categorias: () => request<{ categorias: ApiCategoria[] }>('/categorias'),

  crearCategoria: (payload: { nombre: string; orden?: number }) =>
    request<{ categoria: ApiCategoria }>('/categorias', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  actualizarCategoria: (
    id: string,
    payload: Partial<{ nombre: string; orden: number }>,
  ) =>
    request<{ categoria: ApiCategoria }>(`/categorias/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  eliminarCategoria: (id: string) =>
    request<null>(`/categorias/${id}`, { method: 'DELETE' }),

  cajaActual: () => request<{ caja: ApiCajaResumen | null }>('/caja/actual'),

  cajas: () => request<{ cajas: ApiCajaResumen[] }>('/caja'),

  cajaDetalle: (id: string) => request<{ caja: ApiCajaResumen }>(`/caja/${id}`),

  abrirCaja: (payload: {
    montoApertura: number | string;
    usuarioId?: string;
    notas?: string;
  }) =>
    request<{ caja: ApiCajaResumen }>('/caja/abrir', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cerrarCaja: (id: string, payload: { montoCierre?: number | string; notas?: string }) =>
    request<{ caja: ApiCajaResumen }>(`/caja/${id}/cerrar`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registrarMovimientoCaja: (
    id: string,
    payload: {
      tipo: 'INGRESO' | 'EGRESO';
      monto: number | string;
      descripcion?: string;
    },
  ) =>
    request<{ caja: ApiCajaResumen }>(`/caja/${id}/movimientos`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  health: () =>
    request<{ status: string; db: string; timestamp: string }>('/health'),
};

export function mensajeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Error inesperado';
}
