export type ModuleId =
  | 'dashboard'
  | 'salon'
  | 'comandar'
  | 'cocina'
  | 'caja'
  | 'ajustes';

export type CategoryId = string;

export type CategoryIconKey =
  | 'sopas'
  | 'ensaladas'
  | 'pastas'
  | 'panaderia'
  | 'bebidas'
  | 'postres'
  | 'parrilla'
  | 'mariscos'
  | 'especial';

export type PaymentMethod = 'Efectivo' | 'Tarjeta' | 'Billetera';

export type DocumentType = 'Boleta' | 'Factura' | 'Ticket';

export type KitchenStatus = 'pendiente' | 'preparando' | 'lista' | 'entregada';

export type InvoiceStatus = 'pagada' | 'pendiente' | 'anulada';

export type TableStatus = 'libre' | 'ocupada' | 'reservada' | 'por_cobrar';

export type ReservationStatus = 'confirmada' | 'en_mesa' | 'completada' | 'cancelada';

export interface CategoryInfo {
  id: CategoryId;
  label: string;
  iconKey: CategoryIconKey;
  active: boolean;
}

export interface Ambiente {
  id: string;
  name: string;
  description: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: CategoryId;
  artworkKey: string;
  available: boolean;
  prepMinutes: number;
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
  documentType: DocumentType;
  orderNumber: string;
  tableNumber: number;
  customerName: string;
  customerDocument?: string;
  dateFormatted: string;
  timeFormatted: string;
  createdAt: string;
  paymentMethod: PaymentMethod;
  cashReceived?: number;
  changeAmount?: number;
  status: InvoiceStatus;
  subtotal: number;
  tax: number;
  taxRate: number;
  total: number;
  items: OrderItem[];
  cashSessionId?: string;
}

export interface TableInfo {
  number: number;
  name: string;
  capacity: number;
  ambienteId: string;
  status: TableStatus;
  waiterName: string;
  activeGuests: number;
  totalCurrent: number;
  openItems: OrderItem[];
  mergedIntoTableNumber?: number;
}

export interface Reservation {
  id: string;
  customerName: string;
  phone: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  partySize: number;
  ambienteId: string;
  tableNumber: number;
  status: ReservationStatus;
  notes?: string;
  createdAt: string;
}

export interface CashMovement {
  id: string;
  type: 'ingreso' | 'retiro';
  amount: number;
  reason: string;
  createdAt: string;
}

export interface CashSession {
  id: string;
  code: string;
  openedAt: string;
  closedAt?: string;
  openedBy: string;
  closedBy?: string;
  openingAmount: number;
  countedClosingAmount?: number;
  expectedClosingAmount?: number;
  difference?: number;
  status: 'abierta' | 'cerrada';
  openingNotes?: string;
  closingNotes?: string;
  movements: CashMovement[];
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
