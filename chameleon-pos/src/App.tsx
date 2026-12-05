/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AjustesView } from './components/AjustesView';
import { CajaView } from './components/CajaView';
import { CobrarMesaModal } from './components/CobrarMesaModal';
import { CocinaView } from './components/CocinaView';
import { ComandarView } from './components/ComandarView';
import { DashboardView } from './components/DashboardView';
import { SalonView } from './components/SalonView';
import { Sidebar } from './components/Sidebar';
import { IconCheck, IconMenu } from './components/icons/PosIcons';
import {
  INITIAL_AMBIENTES,
  INITIAL_CASH_SESSIONS,
  INITIAL_CATEGORIES,
  INITIAL_CURRENT_ORDER,
  INITIAL_INVOICES,
  INITIAL_KITCHEN_ORDERS,
  INITIAL_MENU_ITEMS,
  INITIAL_RESERVATIONS,
  INITIAL_SETTINGS,
  INITIAL_TABLES,
} from './data/initialData';
import {
  Ambiente,
  CashSession,
  CategoryIconKey,
  CategoryInfo,
  DocumentType,
  Invoice,
  InvoiceStatus,
  KitchenOrder,
  KitchenStatus,
  MenuItem,
  ModuleId,
  OrderItem,
  PaymentMethod,
  Reservation,
  RestaurantSettings,
  TableInfo,
  TableStatus,
} from './types/pos';

const STORAGE_KEY = 'chameleon_pos_state_v3';

interface StoredState {
  categories: CategoryInfo[];
  ambientes: Ambiente[];
  menuItems: MenuItem[];
  currentOrder: OrderItem[];
  selectedTable: number;
  customerName: string;
  paymentMethod: PaymentMethod;
  kitchenOrders: KitchenOrder[];
  invoices: Invoice[];
  tables: TableInfo[];
  reservations: Reservation[];
  cashSessions: CashSession[];
  settings: RestaurantSettings;
  nextOrderSeq: number;
}

function mergeOrderItems(base: OrderItem[], incoming: OrderItem[]): OrderItem[] {
  const map = new Map<string, OrderItem>();
  base.forEach((item) => map.set(item.menuItemId, { ...item }));
  incoming.forEach((item) => {
    const existing = map.get(item.menuItemId);
    if (existing) {
      map.set(item.menuItemId, {
        ...existing,
        quantity: existing.quantity + item.quantity,
        note: item.note || existing.note,
      });
    } else {
      map.set(item.menuItemId, { ...item });
    }
  });
  return Array.from(map.values());
}

function loadInitialState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredState>;
      if (parsed.menuItems && parsed.kitchenOrders && parsed.invoices && parsed.settings) {
        const ambientes = parsed.ambientes?.length ? parsed.ambientes : INITIAL_AMBIENTES;
        const defaultAmbId = ambientes[0].id;
        return {
          categories: parsed.categories?.length ? parsed.categories : INITIAL_CATEGORIES,
          ambientes,
          menuItems: parsed.menuItems,
          currentOrder: parsed.currentOrder ?? INITIAL_CURRENT_ORDER,
          selectedTable: parsed.selectedTable ?? 5,
          customerName: parsed.customerName ?? 'Javier K.',
          paymentMethod: parsed.paymentMethod ?? 'Efectivo',
          kitchenOrders: parsed.kitchenOrders,
          invoices: parsed.invoices,
          tables: (parsed.tables ?? INITIAL_TABLES).map((t) => ({
            ...t,
            ambienteId: t.ambienteId || defaultAmbId,
            openItems: t.openItems ?? [],
          })),
          reservations: parsed.reservations ?? INITIAL_RESERVATIONS,
          cashSessions: parsed.cashSessions?.length ? parsed.cashSessions : INITIAL_CASH_SESSIONS,
          settings: {
            ...parsed.settings,
            currencySymbol: 'S/',
          },
          nextOrderSeq: parsed.nextOrderSeq ?? 1047,
        };
      }
    }
  } catch {
    // Fallback to defaults if storage is unavailable or corrupted
  }
  return {
    categories: INITIAL_CATEGORIES,
    ambientes: INITIAL_AMBIENTES,
    menuItems: INITIAL_MENU_ITEMS,
    currentOrder: INITIAL_CURRENT_ORDER,
    selectedTable: 5,
    customerName: 'Javier K.',
    paymentMethod: 'Efectivo',
    kitchenOrders: INITIAL_KITCHEN_ORDERS,
    invoices: INITIAL_INVOICES,
    tables: INITIAL_TABLES,
    reservations: INITIAL_RESERVATIONS,
    cashSessions: INITIAL_CASH_SESSIONS,
    settings: INITIAL_SETTINGS,
    nextOrderSeq: 1047,
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);

  const [activeModule, setActiveModule] = useState<ModuleId>('comandar');
  const [categories, setCategories] = useState<CategoryInfo[]>(initial.categories);
  const [ambientes, setAmbientes] = useState<Ambiente[]>(initial.ambientes);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initial.menuItems);
  const [currentOrder, setCurrentOrder] = useState<OrderItem[]>(initial.currentOrder);
  const [selectedTable, setSelectedTable] = useState<number>(initial.selectedTable);
  const [customerName, setCustomerName] = useState<string>(initial.customerName);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initial.paymentMethod);
  const [kitchenOrders, setKitchenOrders] = useState<KitchenOrder[]>(initial.kitchenOrders);
  const [invoices, setInvoices] = useState<Invoice[]>(initial.invoices);
  const [tables, setTables] = useState<TableInfo[]>(initial.tables);
  const [reservations, setReservations] = useState<Reservation[]>(initial.reservations);
  const [cashSessions, setCashSessions] = useState<CashSession[]>(initial.cashSessions);
  const [settings, setSettings] = useState<RestaurantSettings>(initial.settings);
  const [nextOrderSeq, setNextOrderSeq] = useState<number>(initial.nextOrderSeq);

  const [chargingState, setChargingState] = useState<{
    tableNumber: number;
    extraItems: OrderItem[];
  } | null>(null);
  const [toast, setToast] = useState<{ title: string; subtitle: string } | null>(null);
  const [infoModal, setInfoModal] = useState<'ayuda' | 'soporte' | 'legal' | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    try {
      const stateToSave: StoredState = {
        categories,
        ambientes,
        menuItems,
        currentOrder,
        selectedTable,
        customerName,
        paymentMethod,
        kitchenOrders,
        invoices,
        tables,
        reservations,
        cashSessions,
        settings,
        nextOrderSeq,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    categories,
    ambientes,
    menuItems,
    currentOrder,
    selectedTable,
    customerName,
    paymentMethod,
    kitchenOrders,
    invoices,
    tables,
    reservations,
    cashSessions,
    settings,
    nextOrderSeq,
  ]);

  const showToast = (title: string, subtitle: string) => {
    setToast({ title, subtitle });
    window.setTimeout(() => {
      setToast((prev) => (prev?.title === title ? null : prev));
    }, 3600);
  };

  const activeCashSession = useMemo(
    () => cashSessions.find((s) => s.status === 'abierta') || null,
    [cashSessions]
  );

  // Order handlers
  const handleUpdateQuantity = (menuItem: MenuItem, delta: number) => {
    setCurrentOrder((prev) => {
      const existing = prev.find((i) => i.menuItemId === menuItem.id);
      if (!existing) {
        if (delta <= 0) return prev;
        return [
          ...prev,
          {
            menuItemId: menuItem.id,
            name: menuItem.name,
            price: menuItem.price,
            quantity: delta,
          },
        ];
      }
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((i) => i.menuItemId !== menuItem.id);
      }
      return prev.map((i) =>
        i.menuItemId === menuItem.id ? { ...i, quantity: nextQty } : i
      );
    });
  };

  const handleUpdateOrderItemQty = (menuItemId: string, delta: number) => {
    setCurrentOrder((prev) =>
      prev
        .map((i) =>
          i.menuItemId === menuItemId
            ? { ...i, quantity: i.quantity + delta }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const handleUpdateOrderItemNote = (menuItemId: string, note: string) => {
    setCurrentOrder((prev) =>
      prev.map((i) => (i.menuItemId === menuItemId ? { ...i, note } : i))
    );
  };

  const handleClearOrder = () => {
    setCurrentOrder([]);
  };

  const handleSelectTable = (tableNum: number) => {
    const tableObj = tables.find((t) => t.number === tableNum);
    const resolvedNum = tableObj?.mergedIntoTableNumber ?? tableNum;
    setSelectedTable(resolvedNum);
    const resolvedObj = tables.find((t) => t.number === resolvedNum);
    if (resolvedObj && resolvedObj.waiterName) {
      setCustomerName(resolvedObj.waiterName);
    }
  };

  // Send current round to Kitchen & charge to table consumption
  const handlePlaceOrder = () => {
    if (currentOrder.length === 0) return;

    const selectedObj = tables.find((t) => t.number === selectedTable);
    const targetTableNum = selectedObj?.mergedIntoTableNumber ?? selectedTable;

    const now = new Date();
    const orderNumStr = String(nextOrderSeq);

    const subtotal = currentOrder.reduce(
      (acc, item) => acc + item.price * item.quantity,
      0
    );
    const tax = subtotal * (settings.taxRate / 100);
    const total = subtotal + tax;
    const waiter = customerName.trim() || settings.defaultWaiter;

    const newKitchenOrder: KitchenOrder = {
      id: `k-${orderNumStr}-${now.getTime()}`,
      orderNumber: orderNumStr,
      tableNumber: targetTableNum,
      waiterName: waiter,
      createdAt: now.toISOString(),
      status: 'pendiente',
      paymentMethod,
      items: currentOrder.map((item) => ({
        ...item,
        completed: false,
      })),
    };

    setKitchenOrders((prev) => [newKitchenOrder, ...prev]);
    setTables((prev) =>
      prev.map((t) =>
        t.number === targetTableNum
          ? {
              ...t,
              status: 'ocupada',
              waiterName: waiter,
              activeGuests: Math.max(t.activeGuests, 2),
              totalCurrent: t.totalCurrent + total,
              openItems: mergeOrderItems(t.openItems, currentOrder),
            }
          : t
      )
    );
    setNextOrderSeq((n) => n + 1);
    setCurrentOrder([]);

    showToast(
      `Orden #${orderNumStr} enviada a Cocina`,
      `Cargada a Mesa ${targetTableNum} · ${settings.currencySymbol} ${total.toFixed(2)}`
    );
  };

  // Table charging & invoice generation
  const handleOpenChargeModalFromSalon = (tableNum: number) => {
    const tableObj = tables.find((t) => t.number === tableNum);
    const resolvedNum = tableObj?.mergedIntoTableNumber ?? tableNum;
    setChargingState({ tableNumber: resolvedNum, extraItems: [] });
  };

  const handleOpenChargeModalFromComandar = (tableNum: number) => {
    const tableObj = tables.find((t) => t.number === tableNum);
    const resolvedNum = tableObj?.mergedIntoTableNumber ?? tableNum;
    setChargingState({
      tableNumber: resolvedNum,
      extraItems: currentOrder.length > 0 ? currentOrder : [],
    });
  };

  const handleConfirmTablePayment = (payload: {
    tableNumber: number;
    documentType: DocumentType;
    customerName: string;
    customerDocument?: string;
    paymentMethod: PaymentMethod;
    cashReceived?: number;
    changeAmount?: number;
    items: OrderItem[];
    subtotal: number;
    tax: number;
    total: number;
  }) => {
    const now = new Date();
    const orderNumStr = String(nextOrderSeq);
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');

    const prefix =
      payload.documentType === 'Factura'
        ? 'FAC-001'
        : payload.documentType === 'Boleta'
        ? 'BOL-001'
        : 'TKT-001';
    const invoiceNumber = `${prefix}-${orderNumStr.padStart(4, '0')}`;

    const newInvoice: Invoice = {
      id: `inv-${orderNumStr}-${now.getTime()}`,
      invoiceNumber,
      documentType: payload.documentType,
      orderNumber: orderNumStr,
      tableNumber: payload.tableNumber,
      customerName: payload.customerName,
      customerDocument: payload.customerDocument,
      dateFormatted: `${dd}.${mm}.${yyyy}`,
      timeFormatted: `${hh}:${min}`,
      createdAt: now.toISOString(),
      paymentMethod: payload.paymentMethod,
      cashReceived: payload.cashReceived,
      changeAmount: payload.changeAmount,
      status: 'pagada',
      subtotal: payload.subtotal,
      tax: payload.tax,
      taxRate: settings.taxRate,
      total: payload.total,
      cashSessionId: activeCashSession?.id,
      items: payload.items.map((i) => ({ ...i })),
    };

    if (chargingState && chargingState.extraItems.length > 0) {
      const waiter = customerName.trim() || settings.defaultWaiter;
      const extraKitchenOrder: KitchenOrder = {
        id: `k-${orderNumStr}-${now.getTime()}`,
        orderNumber: orderNumStr,
        tableNumber: payload.tableNumber,
        waiterName: waiter,
        createdAt: now.toISOString(),
        status: 'pendiente',
        paymentMethod: payload.paymentMethod,
        items: chargingState.extraItems.map((item) => ({
          ...item,
          completed: false,
        })),
      };
      setKitchenOrders((prev) => [extraKitchenOrder, ...prev]);
      setCurrentOrder([]);
    }

    setInvoices((prev) => [newInvoice, ...prev]);
    setTables((prev) =>
      prev.map((t) =>
        t.number === payload.tableNumber ||
        t.mergedIntoTableNumber === payload.tableNumber
          ? {
              ...t,
              status: 'libre',
              activeGuests: 0,
              totalCurrent: 0,
              openItems: [],
              mergedIntoTableNumber: undefined,
            }
          : t
      )
    );
    setReservations((prev) =>
      prev.map((r) =>
        r.tableNumber === payload.tableNumber && r.status === 'en_mesa'
          ? { ...r, status: 'completada' }
          : r
      )
    );
    setNextOrderSeq((n) => n + 1);
    setChargingState(null);

    showToast(
      `Cobro registrado · ${invoiceNumber}`,
      `Guardado en Caja (${settings.currencySymbol} ${payload.total.toFixed(2)}) y Mesa ${payload.tableNumber} liberada.`
    );
  };

  // Merge / Unmerge Tables (Mesa Padre + Mesa Hija)
  const handleMergeTables = (parentTableNumber: number, childTableNumber: number) => {
    if (parentTableNumber === childTableNumber) return;
    const parent = tables.find((t) => t.number === parentTableNumber);
    const child = tables.find((t) => t.number === childTableNumber);
    if (!parent || !child || child.mergedIntoTableNumber) return;

    const combinedOpenItems = mergeOrderItems(parent.openItems, child.openItems);
    const combinedTotal = parent.totalCurrent + child.totalCurrent;
    const combinedGuests = parent.activeGuests + child.activeGuests;
    const nextParentStatus: TableStatus =
      combinedTotal > 0 ||
      parent.status === 'ocupada' ||
      child.status === 'ocupada'
        ? 'ocupada'
        : parent.status;

    setTables((prev) =>
      prev.map((t) => {
        if (t.number === parentTableNumber) {
          return {
            ...t,
            status: nextParentStatus,
            activeGuests: combinedGuests,
            totalCurrent: combinedTotal,
            openItems: combinedOpenItems,
          };
        }
        if (t.number === childTableNumber) {
          return {
            ...t,
            status: 'ocupada',
            activeGuests: 0,
            totalCurrent: 0,
            openItems: [],
            mergedIntoTableNumber: parentTableNumber,
          };
        }
        return t;
      })
    );

    if (selectedTable === childTableNumber) {
      setSelectedTable(parentTableNumber);
    }

    showToast(
      `Mesas unidas: ${parent.name} + ${child.name}`,
      `${child.name} (Hija) ahora concentra su cuenta en ${parent.name} (Padre).`
    );
  };

  const handleUnmergeTable = (childTableNumber: number) => {
    setTables((prev) =>
      prev.map((t) =>
        t.number === childTableNumber
          ? {
              ...t,
              mergedIntoTableNumber: undefined,
              status: 'libre',
              activeGuests: 0,
              totalCurrent: 0,
              openItems: [],
            }
          : t
      )
    );
    showToast(
      `Mesa ${childTableNumber} separada`,
      'La mesa volvió a estar disponible de forma independiente.'
    );
  };

  // Kitchen handlers
  const handleUpdateKitchenStatus = (orderId: string, nextStatus: KitchenStatus) => {
    setKitchenOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, status: nextStatus } : order
      )
    );
  };

  const handleToggleKitchenItem = (orderId: string, menuItemId: string) => {
    setKitchenOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              items: order.items.map((item) =>
                item.menuItemId === menuItemId
                  ? { ...item, completed: !item.completed }
                  : item
              ),
            }
          : order
      )
    );
  };

  // Invoices handlers
  const handleUpdateInvoiceStatus = (invoiceId: string, status: InvoiceStatus) => {
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === invoiceId ? { ...inv, status } : inv))
    );
  };

  const handleGoToComandar = (tableNum?: number) => {
    if (typeof tableNum === 'number') {
      handleSelectTable(tableNum);
    }
    setActiveModule('comandar');
  };

  // Categories handlers
  const handleAddCategory = (label: string, iconKey: CategoryIconKey) => {
    const slug =
      label
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || `cat-${Date.now()}`;
    const uniqueId = categories.some((c) => c.id === slug)
      ? `${slug}-${Date.now().toString().slice(-4)}`
      : slug;

    setCategories((prev) => [
      ...prev,
      { id: uniqueId, label, iconKey, active: true },
    ]);
    showToast('Categoría creada', `${label} ya se encuentra disponible en la carta.`);
  };

  const handleUpdateCategory = (id: string, patch: Partial<CategoryInfo>) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const handleDeleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    showToast('Categoría eliminada', 'La categoría fue removida del catálogo.');
  };

  // Menu handlers
  const handleToggleMenuItemAvailability = (id: string) => {
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, available: !item.available } : item
      )
    );
  };

  const handleUpdateMenuItemPrice = (id: string, nextPrice: number) => {
    setMenuItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, price: nextPrice } : item))
    );
  };

  const handleAddMenuItem = (newItem: MenuItem) => {
    setMenuItems((prev) => [newItem, ...prev]);
    showToast('Plato añadido a la carta', `${newItem.name} ya está disponible en Comandar.`);
  };

  // Ambientes & Tables handlers
  const handleAddAmbiente = (name: string, description: string) => {
    const id = `amb-${Date.now()}`;
    setAmbientes((prev) => [...prev, { id, name, description }]);
    showToast('Ambiente creado', `${name} se agregó a la configuración del salón.`);
  };

  const handleUpdateAmbiente = (id: string, patch: Partial<Ambiente>) => {
    setAmbientes((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
    );
  };

  const handleDeleteAmbiente = (id: string) => {
    setAmbientes((prev) => prev.filter((a) => a.id !== id));
    showToast('Ambiente eliminado', 'El ambiente fue eliminado.');
  };

  const handleAddTable = (
    ambienteId: string,
    capacity: number,
    customName?: string
  ) => {
    setTables((prev) => {
      const maxNum = prev.reduce((m, t) => Math.max(m, t.number), 0);
      const nextNum = maxNum + 1;
      return [
        ...prev,
        {
          number: nextNum,
          name: customName || `Mesa ${nextNum}`,
          capacity,
          ambienteId,
          status: 'libre',
          waiterName: settings.defaultWaiter,
          activeGuests: 0,
          totalCurrent: 0,
          openItems: [],
        },
      ];
    });
    showToast('Mesa añadida', 'La nueva mesa ya está visible en Salón y Comandar.');
  };

  const handleUpdateTableConfig = (
    tableNumber: number,
    patch: Partial<TableInfo>
  ) => {
    setTables((prev) =>
      prev.map((t) => (t.number === tableNumber ? { ...t, ...patch } : t))
    );
  };

  const handleDeleteTable = (tableNumber: number) => {
    setTables((prev) => prev.filter((t) => t.number !== tableNumber));
  };

  const handleUpdateTableStatus = (tableNumber: number, status: TableStatus) => {
    setTables((prev) =>
      prev.map((t) => {
        if (t.number !== tableNumber) return t;
        if (status === 'libre') {
          return {
            ...t,
            status: 'libre',
            activeGuests: 0,
            totalCurrent: 0,
            openItems: [],
            mergedIntoTableNumber: undefined,
          };
        }
        return { ...t, status };
      })
    );
  };

  // Reservations handlers (operated from Salón)
  const handleCreateReservation = (payload: {
    customerName: string;
    phone: string;
    date: string;
    time: string;
    partySize: number;
    ambienteId: string;
    tableNumber: number;
    notes?: string;
  }) => {
    const newRes: Reservation = {
      id: `res-${Date.now()}`,
      customerName: payload.customerName,
      phone: payload.phone,
      date: payload.date,
      time: payload.time,
      partySize: payload.partySize,
      ambienteId: payload.ambienteId,
      tableNumber: payload.tableNumber,
      status: 'confirmada',
      notes: payload.notes,
      createdAt: new Date().toISOString(),
    };

    setReservations((prev) => [newRes, ...prev]);
    setTables((prev) =>
      prev.map((t) =>
        t.number === payload.tableNumber && t.status === 'libre'
          ? { ...t, status: 'reservada', activeGuests: payload.partySize }
          : t
      )
    );
    showToast(
      `Reserva confirmada para ${payload.customerName}`,
      `Mesa ${payload.tableNumber} · ${payload.date} a las ${payload.time}`
    );
  };

  const handleSeatReservation = (reservationId: string) => {
    const target = reservations.find((r) => r.id === reservationId);
    if (!target) return;

    setReservations((prev) =>
      prev.map((r) =>
        r.id === reservationId ? { ...r, status: 'en_mesa' } : r
      )
    );
    setTables((prev) =>
      prev.map((t) =>
        t.number === target.tableNumber
          ? {
              ...t,
              status: 'ocupada',
              activeGuests: target.partySize,
              waiterName: settings.defaultWaiter,
            }
          : t
      )
    );
    handleSelectTable(target.tableNumber);
    setActiveModule('comandar');
    showToast(
      `${target.customerName} sentado en Mesa ${target.tableNumber}`,
      'Comanda lista para tomar pedido.'
    );
  };

  const handleCancelReservation = (reservationId: string) => {
    const target = reservations.find((r) => r.id === reservationId);
    setReservations((prev) =>
      prev.map((r) =>
        r.id === reservationId ? { ...r, status: 'cancelada' } : r
      )
    );
    if (target) {
      setTables((prev) =>
        prev.map((t) =>
          t.number === target.tableNumber && t.status === 'reservada'
            ? { ...t, status: 'libre', activeGuests: 0 }
            : t
        )
      );
      showToast(
        'Reserva cancelada',
        `La Mesa ${target.tableNumber} vuelve a estar disponible.`
      );
    }
  };

  // Cash Register (Caja) handlers
  const handleOpenCashSession = (payload: {
    openingAmount: number;
    openedBy: string;
    openingNotes?: string;
  }) => {
    const nextCodeNum = cashSessions.length + 1;
    const code = `CAJA-${String(nextCodeNum).padStart(3, '0')}`;
    const newSession: CashSession = {
      id: `cash-${Date.now()}`,
      code,
      openedAt: new Date().toISOString(),
      openedBy: payload.openedBy,
      openingAmount: payload.openingAmount,
      status: 'abierta',
      openingNotes: payload.openingNotes,
      movements: [],
    };
    setCashSessions((prev) => [newSession, ...prev]);
    showToast(
      `Caja ${code} aperturada`,
      `Fondo inicial: ${settings.currencySymbol} ${payload.openingAmount.toFixed(2)}`
    );
  };

  const handleCloseCashSession = (payload: {
    sessionId: string;
    countedClosingAmount: number;
    closedBy: string;
    closingNotes?: string;
  }) => {
    const target = cashSessions.find((s) => s.id === payload.sessionId);
    if (!target) return;

    const cashSales = invoices
      .filter(
        (inv) =>
          inv.cashSessionId === target.id &&
          inv.status !== 'anulada' &&
          inv.paymentMethod === 'Efectivo'
      )
      .reduce((acc, inv) => acc + inv.total, 0);

    const ingresos = target.movements
      .filter((m) => m.type === 'ingreso')
      .reduce((acc, m) => acc + m.amount, 0);
    const retiros = target.movements
      .filter((m) => m.type === 'retiro')
      .reduce((acc, m) => acc + m.amount, 0);

    const expected = target.openingAmount + cashSales + ingresos - retiros;
    const difference = payload.countedClosingAmount - expected;

    setCashSessions((prev) =>
      prev.map((s) =>
        s.id === payload.sessionId
          ? {
              ...s,
              status: 'cerrada',
              closedAt: new Date().toISOString(),
              closedBy: payload.closedBy,
              expectedClosingAmount: expected,
              countedClosingAmount: payload.countedClosingAmount,
              difference,
              closingNotes: payload.closingNotes,
            }
          : s
      )
    );
    showToast(
      `Caja ${target.code} cerrada`,
      `Contado: ${settings.currencySymbol} ${payload.countedClosingAmount.toFixed(2)}`
    );
  };

  const handleAddCashMovement = (
    sessionId: string,
    payload: { type: 'ingreso' | 'retiro'; amount: number; reason: string }
  ) => {
    setCashSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              movements: [
                ...s.movements,
                {
                  id: `mov-${Date.now()}`,
                  type: payload.type,
                  amount: payload.amount,
                  reason: payload.reason,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : s
      )
    );
    showToast(
      payload.type === 'ingreso' ? 'Ingreso registrado' : 'Retiro registrado',
      `${payload.reason} (${settings.currencySymbol} ${payload.amount.toFixed(2)})`
    );
  };

  const handleResetDemoData = () => {
    setCategories(INITIAL_CATEGORIES);
    setAmbientes(INITIAL_AMBIENTES);
    setMenuItems(INITIAL_MENU_ITEMS);
    setCurrentOrder(INITIAL_CURRENT_ORDER);
    setSelectedTable(5);
    setCustomerName('Javier K.');
    setPaymentMethod('Efectivo');
    setKitchenOrders(INITIAL_KITCHEN_ORDERS);
    setInvoices(INITIAL_INVOICES);
    setTables(INITIAL_TABLES);
    setReservations(INITIAL_RESERVATIONS);
    setCashSessions(INITIAL_CASH_SESSIONS);
    setSettings(INITIAL_SETTINGS);
    setNextOrderSeq(1047);
    localStorage.removeItem(STORAGE_KEY);
    showToast('Datos restablecidos', 'Se restauró la configuración inicial de Chameleon POS.');
  };

  const activeKitchenCount = useMemo(
    () =>
      kitchenOrders.filter(
        (o) => o.status === 'pendiente' || o.status === 'preparando'
      ).length,
    [kitchenOrders]
  );

  const occupiedTablesCount = useMemo(
    () =>
      tables.filter(
        (t) => t.status === 'ocupada' || t.status === 'por_cobrar'
      ).length,
    [tables]
  );

  const chargingTable = useMemo(
    () =>
      chargingState
        ? tables.find((t) => t.number === chargingState.tableNumber) || null
        : null,
    [chargingState, tables]
  );

  const chargingChildTables = useMemo(
    () =>
      chargingTable
        ? tables.filter((t) => t.mergedIntoTableNumber === chargingTable.number)
        : [],
    [chargingTable, tables]
  );

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col lg:flex-row bg-[#f5f5f5] text-[#000000]">
      {/* Mobile Top Header */}
      <header className="no-print lg:hidden h-14 bg-[#000000] text-[#ffffff] border-b border-[#1c1c1c] px-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Abrir menú"
            className="w-10 h-10 rounded-xl bg-[#121212] border border-[#2d2d2d] text-[#ffffff] flex items-center justify-center shrink-0 hover:bg-[#1c1c1c] transition-colors"
          >
            <IconMenu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('comandar')}
            aria-label="Ir a Comandar"
            className="flex items-center shrink-0"
          >
            <img
              src="/assets/aistudio/logo_816c81f8.jpg"
              alt="Chameleon"
              className="w-[116px] h-auto object-contain select-none"
              style={{
                filter: 'invert(1) brightness(2) contrast(1.1)',
                mixBlendMode: 'screen',
              }}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveModule('caja')}
          className="px-3 py-1.5 rounded-lg bg-[#121212] border border-[#2d2d2d] text-[12px] font-medium text-[#ffffff] whitespace-nowrap hover:bg-[#1c1c1c] transition-colors"
        >
          {activeCashSession ? 'Caja Abierta' : 'Caja Cerrada'}
        </button>
      </header>

      {/* Desktop Left Sidebar */}
      <div className="hidden lg:flex h-full shrink-0">
        <Sidebar
          activeModule={activeModule}
          onSelectModule={setActiveModule}
          activeKitchenCount={activeKitchenCount}
          occupiedTablesCount={occupiedTablesCount}
          isCashRegisterOpen={Boolean(activeCashSession)}
          onOpenInfoModal={(topic) => setInfoModal(topic)}
        />
      </div>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex bg-black/60"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar
              activeModule={activeModule}
              onSelectModule={(mod) => {
                setActiveModule(mod);
                setMobileNavOpen(false);
              }}
              activeKitchenCount={activeKitchenCount}
              occupiedTablesCount={occupiedTablesCount}
              isCashRegisterOpen={Boolean(activeCashSession)}
              onOpenInfoModal={(topic) => {
                setInfoModal(topic);
                setMobileNavOpen(false);
              }}
              onCloseMobile={() => setMobileNavOpen(false)}
            />
          </div>
        </div>
      )}

      <main className="flex-1 min-w-0 min-h-0 flex overflow-hidden">
        {activeModule === 'comandar' && (
          <ComandarView
            categories={categories}
            ambientes={ambientes}
            menuItems={menuItems}
            currentOrder={currentOrder}
            selectedTable={selectedTable}
            customerName={customerName}
            paymentMethod={paymentMethod}
            tables={tables}
            settings={settings}
            onSelectTable={handleSelectTable}
            onChangeCustomerName={setCustomerName}
            onSelectPaymentMethod={setPaymentMethod}
            onUpdateQuantity={handleUpdateQuantity}
            onUpdateOrderItemQty={handleUpdateOrderItemQty}
            onUpdateOrderItemNote={handleUpdateOrderItemNote}
            onClearOrder={handleClearOrder}
            onPlaceOrder={handlePlaceOrder}
            onOpenChargeModal={handleOpenChargeModalFromComandar}
          />
        )}

        {activeModule === 'dashboard' && (
          <DashboardView
            invoices={invoices}
            kitchenOrders={kitchenOrders}
            tables={tables}
            menuItems={menuItems}
            settings={settings}
            onGoToComandar={handleGoToComandar}
          />
        )}

        {activeModule === 'salon' && (
          <SalonView
            ambientes={ambientes}
            tables={tables}
            reservations={reservations}
            settings={settings}
            onGoToComandar={handleGoToComandar}
            onUpdateTableStatus={handleUpdateTableStatus}
            onOpenChargeModal={handleOpenChargeModalFromSalon}
            onMergeTables={handleMergeTables}
            onUnmergeTable={handleUnmergeTable}
            onSeatReservation={handleSeatReservation}
            onCancelReservation={handleCancelReservation}
            onCreateReservation={handleCreateReservation}
          />
        )}

        {activeModule === 'cocina' && (
          <CocinaView
            kitchenOrders={kitchenOrders}
            onUpdateStatus={handleUpdateKitchenStatus}
            onToggleItemCompleted={handleToggleKitchenItem}
          />
        )}

        {activeModule === 'caja' && (
          <CajaView
            cashSessions={cashSessions}
            invoices={invoices}
            settings={settings}
            onOpenCashSession={handleOpenCashSession}
            onCloseCashSession={handleCloseCashSession}
            onAddCashMovement={handleAddCashMovement}
            onUpdateInvoiceStatus={handleUpdateInvoiceStatus}
          />
        )}

        {activeModule === 'ajustes' && (
          <AjustesView
            settings={settings}
            categories={categories}
            ambientes={ambientes}
            menuItems={menuItems}
            tables={tables}
            onSaveSettings={(next) => {
              setSettings(next);
              showToast('Ajustes guardados', 'Los cambios se aplicaron en todo el sistema.');
            }}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onToggleMenuItemAvailability={handleToggleMenuItemAvailability}
            onUpdateMenuItemPrice={handleUpdateMenuItemPrice}
            onAddMenuItem={handleAddMenuItem}
            onAddAmbiente={handleAddAmbiente}
            onUpdateAmbiente={handleUpdateAmbiente}
            onDeleteAmbiente={handleDeleteAmbiente}
            onAddTable={handleAddTable}
            onUpdateTableConfig={handleUpdateTableConfig}
            onDeleteTable={handleDeleteTable}
            onResetDemoData={handleResetDemoData}
          />
        )}
      </main>

      {/* Charge Table Modal (Cobrar Mesa) */}
      {chargingTable && (
        <CobrarMesaModal
          table={chargingTable}
          childTables={chargingChildTables}
          extraItems={chargingState?.extraItems}
          settings={settings}
          isCashOpen={Boolean(activeCashSession)}
          onClose={() => setChargingState(null)}
          onConfirmPayment={handleConfirmTablePayment}
        />
      )}

      {/* Monochrome Notification Toast */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-auto max-w-md z-50 bg-[#000000] text-[#ffffff] border border-[#2d2d2d] rounded-2xl px-4 sm:px-5 py-3.5 shadow-xl flex items-center gap-3.5"
        >
          <span className="w-7 h-7 rounded-full bg-[#ffffff] text-[#000000] flex items-center justify-center shrink-0">
            <IconCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold leading-tight">{toast.title}</p>
            <p className="text-[12px] text-[#a3a3a3] mt-0.5">{toast.subtitle}</p>
          </div>
        </div>
      )}

      {/* Sidebar Footer Info Modal */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-md w-full p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-[18px] font-semibold">
              {infoModal === 'ayuda'
                ? 'Centro de ayuda — Chameleon POS'
                : infoModal === 'soporte'
                ? 'Soporte Técnico'
                : 'Información Legal'}
            </h2>
            <p className="text-[13.5px] text-[#555555] leading-relaxed mt-3">
              {infoModal === 'ayuda' &&
                'Gestiona los ambientes, reservas y unión de mesas desde Salón; toma pedidos en Comandar; despacha en Cocina; y controla cobros, comprobantes, movimientos e historial por turno desde Caja.'}
              {infoModal === 'soporte' &&
                `Para asistencia operativa o calibración de impresoras térmicas de ${settings.businessName}, comunícate al ${settings.phone} o escribe a soporte@chameleonpos.com.`}
              {infoModal === 'legal' &&
                `${settings.legalName} · RUC ${settings.taxId}. Chameleon y Chameleon POS son marcas registradas © 2026.`}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="px-5 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
