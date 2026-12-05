export type ModuleId =
  | 'dashboard'
  | 'salon'
  | 'comandar'
  | 'cocina'
  | 'caja'
  | 'ajustes';

export type CategoryId =
  | 'all'
  | 'sopas'
  | 'ensaladas'
  | 'pastas'
  | 'panaderia'
  | 'bebidas'
  | 'postres';

export type PaymentMethod = 'Efectivo' | 'Tarjeta' | 'Billetera';

export type KitchenStatus = 'pendiente' | 'preparando' | 'lista' | 'entregada';

export type InvoiceStatus = 'pagada' | 'pendiente' | 'anulada';

export type TableStatus = 'libre' | 'ocupada' | 'por_cobrar';

export interface CategoryInfo {
  id: CategoryId;
  label: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  artworkKey: string;
  available: boolean;
  prepMinutes: number;
  imagenUrl?: string | null;
  categoriaId?: string;
  areaDestino?: 'COCINA' | 'BAR';
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  note?: string;
}

export interface KitchenOrderItem extends OrderItem {
  completed: boolean;
}

export interface KitchenOrder {
  id: string;
  orderNumber: string;
  tableNumber: number;
  waiterName: string;
  createdAt: string; // ISO timestamp
  status: KitchenStatus;
  paymentMethod: PaymentMethod;
  items: KitchenOrderItem[];
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  orderNumber: string;
  tableNumber: number;
  customerName: string;
  dateFormatted: string;
  timeFormatted: string;
  createdAt: string;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  subtotal: number;
  tax: number;
  taxRate: number;
  total: number;
  items: OrderItem[];
}

export interface TableInfo {
  number: number;
  name: string;
  capacity: number;
  status: TableStatus;
  waiterName: string;
  activeGuests: number;
  totalCurrent: number;
}

export interface RestaurantSettings {
  businessName: string;
  legalName: string;
  taxId: string;
  address: string;
  phone: string;
  currencySymbol: string;
  taxRate: number;
  autoPrintReceipt: boolean;
  kitchenSoundAlert: boolean;
  defaultWaiter: string;
}
