import type { ApiCategoria, ApiComanda, ApiMesa, ApiPlato, ApiVenta } from '../types/api';
import type {
  Invoice,
  KitchenOrder,
  KitchenStatus,
  MenuItem,
  OrderItem,
  PaymentMethod,
  TableInfo,
  TableStatus,
} from '../types/pos';

/**
 * El backend no guarda artefactos visuales: se deriva una ilustración según el
 * nombre/categoría del plato. Si no hay coincidencia, DishArtwork usa un plato
 * genérico.
 */
const ARTWORK_POR_NOMBRE: Array<[RegExp, string]> = [
  [/borsch/i, 'borsch'],
  [/sopa|crema|caldo/i, 'tomato-cream'],
  [/c[eé]sar/i, 'caesar'],
  [/caprese|burrata|ensalada/i, 'mediterranean'],
  [/poke/i, 'poke-salmon'],
  [/alfredo|carbonara|tallar[ií]n|pasta|fideo/i, 'carbonara'],
  [/pan de ajo|focaccia/i, 'focaccia'],
  [/croissant/i, 'croissant'],
  [/limonada/i, 'lemonade'],
  [/caf[eé]/i, 'espresso'],
  [/chicha|matcha/i, 'matcha'],
  [/tiramis/i, 'tiramisu'],
  [/cheesecake|postre|torta/i, 'cheesecake'],
];

export function artworkDePlato(nombre: string): string {
  const match = ARTWORK_POR_NOMBRE.find(([regex]) => regex.test(nombre));
  return match ? match[1] : 'generic';
}

const CATEGORIA_POR_ID: Record<string, MenuItem['category']> = {
  Sopas: 'sopas',
  Ensaladas: 'ensaladas',
  Pastas: 'pastas',
  Panadería: 'panaderia',
  Bebidas: 'bebidas',
  Postres: 'postres',
};

export function platoAMenuItem(
  plato: ApiPlato,
  categorias: ApiCategoria[],
): MenuItem {
  const categoria = categorias.find((item) => item.id === plato.categoriaId);
  return {
    id: plato.id,
    name: plato.nombre,
    description: '',
    price: Number(plato.precio),
    category: CATEGORIA_POR_ID[categoria?.nombre ?? ''] ?? 'sopas',
    artworkKey: artworkDePlato(plato.nombre),
    available: plato.disponible,
    prepMinutes: plato.areaDestino === 'BAR' ? 3 : 12,
  };
}

export function totalDeComandas(comandas: Array<{ detalles: Array<{ precioUnitario: string; cantidad: number }> }>): number {
  const total = comandas.reduce(
    (acc, comanda) =>
      acc +
      comanda.detalles.reduce(
        (sub, detalle) => sub + Number(detalle.precioUnitario) * detalle.cantidad,
        0,
      ),
    0,
  );
  return Math.round(total * 100) / 100;
}

const ESTADO_MESA_A_UI: Record<ApiMesa['estado'], TableStatus> = {
  LIBRE: 'libre',
  OCUPADA: 'ocupada',
  PAGANDO: 'por_cobrar',
};

export function mesaATableInfo(mesa: ApiMesa): TableInfo {
  const comanda = mesa.comandas[0];
  return {
    number: mesa.numero,
    name: `Mesa ${mesa.numero}`,
    capacity: mesa.capacidad,
    status: ESTADO_MESA_A_UI[mesa.estado],
    waiterName: comanda?.mozo.nombre ?? '',
    activeGuests: mesa.capacidad,
    totalCurrent: totalDeComandas(mesa.comandas),
  };
}

const ESTADO_COMANDA_A_KITCHEN: Record<ApiComanda['estado'], KitchenStatus> = {
  PENDIENTE: 'pendiente',
  PREPARANDO: 'preparando',
  LISTO: 'lista',
  ENTREGADO: 'entregada',
};

export function comandaAKitchenOrder(comanda: ApiComanda): KitchenOrder {
  return {
    id: comanda.id,
    orderNumber: comanda.id.slice(0, 6).toUpperCase(),
    tableNumber: comanda.mesa?.numero ?? 0,
    waiterName: comanda.mozo?.nombre ?? 'Salón',
    createdAt: comanda.creadaEn,
    status: ESTADO_COMANDA_A_KITCHEN[comanda.estado],
    paymentMethod: 'Efectivo',
    items: comanda.detalles.map((detalle) => ({
      menuItemId: detalle.id,
      name: detalle.plato.nombre,
      price: Number(detalle.precioUnitario),
      quantity: detalle.cantidad,
      note: detalle.notas ?? undefined,
      completed: detalle.estado === 'LISTO' || detalle.estado === 'ENTREGADO',
    })),
  };
}

const METODO_PAGO_A_UI: Record<string, PaymentMethod> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  YAPE: 'Billetera',
  PLIN: 'Billetera',
};

/** Convierte una venta real del backend al modelo de Facturas. */
export function ventaAInvoice(venta: ApiVenta, taxRate = 18): Invoice {
  const fecha = new Date(venta.vendidaEn);
  const total = Number(venta.total);
  const factor = 1 + taxRate / 100;
  const subtotal = Math.round((total / factor) * 100) / 100;
  const items: OrderItem[] = venta.detalles.map((detalle) => ({
    menuItemId: detalle.platoId,
    name: detalle.plato.nombre,
    price: Number(detalle.precioUnitario),
    quantity: detalle.cantidad,
    note: detalle.notas ?? undefined,
  }));

  return {
    id: venta.id,
    invoiceNumber: venta.correlativo ?? `B001-${venta.id.slice(0, 8).toUpperCase()}`,
    orderNumber: venta.id.slice(0, 6).toUpperCase(),
    tableNumber: venta.mesa?.numero ?? 0,
    customerName: venta.clienteDoc ?? (venta.mesa ? `Mesa ${venta.mesa.numero}` : 'Venta directa'),
    dateFormatted: fecha.toLocaleDateString('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
    timeFormatted: fecha.toLocaleTimeString('es-PE', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    createdAt: venta.vendidaEn,
    paymentMethod: METODO_PAGO_A_UI[venta.metodoPago] ?? 'Efectivo',
    status: 'pagada',
    subtotal,
    tax: Math.round((total - subtotal) * 100) / 100,
    taxRate,
    total,
    items,
  };
}

/** Semáforo de tiempos del KDS (Regla 3): verde <10, ámbar 10–20, rojo >20. */export function semaforoTiempo(minutos: number): {
  nivel: 'verde' | 'ambar' | 'rojo';
  label: string;
} {
  if (minutos < 10) return { nivel: 'verde', label: 'En tiempo' };
  if (minutos <= 20) return { nivel: 'ambar', label: 'Atención' };
  return { nivel: 'rojo', label: 'Demorado' };
}

export function minutosDesde(iso: string, ahora: number): number {
  return Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / 60000));
}
