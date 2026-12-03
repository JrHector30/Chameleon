/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AjustesView } from './components/AjustesView';
import { CajaView } from './components/CajaView';
import { CocinaView } from './components/CocinaView';
import { ComandarView } from './components/ComandarView';
import { DashboardView } from './components/DashboardView';
import { FacturasView } from './components/FacturasView';
import { SalonView } from './components/SalonView';
import { Sidebar } from './components/Sidebar';
import { IconCheck } from './components/icons/PosIcons';
import { OperacionProvider, useOperacion } from './context/OperacionContext';
import {
  INITIAL_SETTINGS,
} from './data/initialData';
import { api, mensajeError } from './lib/api';
import { imprimirTicketComanda } from './lib/print-ticket';
import {
  comandaAKitchenOrder,
  mesaATableInfo,
  platoAMenuItem,
  ventaAInvoice,
} from './lib/pos-mapping';
import type {
  ApiPlato,
  CartItem,
  EstadoComandaApi,
  MetodoPagoApi,
} from './types/api';
import {
  InvoiceStatus,
  MenuItem,
  ModuleId,
  RestaurantSettings,
} from './types/pos';

export default function App() {
  return (
    <OperacionProvider>
      <PosApp />
    </OperacionProvider>
  );
}

const MODULOS: ModuleId[] = [
  'dashboard',
  'salon',
  'comandar',
  'cocina',
  'facturas',
  'caja',
  'ajustes',
];

interface ComandaActivaUI {
  mesaId: string;
  numero: number;
  mozo: string;
  comandas: number;
  items: number;
  total: number;
  estado: EstadoComandaApi;
  creadaEn: string;
}

const SETTINGS_KEY = 'chameleon.settings';
const INVOICE_STATUS_KEY = 'chameleon.invoice-status';

function cargarInvoiceOverrides(): Record<string, InvoiceStatus> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(INVOICE_STATUS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, InvoiceStatus>;
  } catch {
    return {};
  }
}

function cargarSettings(): RestaurantSettings {
  if (typeof window === 'undefined') return INITIAL_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return INITIAL_SETTINGS;
    return { ...INITIAL_SETTINGS, ...(JSON.parse(raw) as Partial<RestaurantSettings>) };
  } catch {
    return INITIAL_SETTINGS;
  }
}

/** Permite abrir una vista directamente: /?modulo=cocina */
function moduloInicial(): ModuleId {
  if (typeof window === 'undefined') return 'salon';
  const param = new URLSearchParams(window.location.search).get('modulo');
  return MODULOS.includes(param as ModuleId) ? (param as ModuleId) : 'salon';
}

function PosApp() {
  const {
    bootstrap,
    mesas,
    comandas,
    ventas,
    loading,
    error,
    socketConnected,
    online,
    sync,
    crearComanda,
    crearMesa,
    checkoutMesa,
    refresh,
    reintentarSincronizacion,
    descargarDatos,
    limpiarDatosLocales,
  } = useOperacion();

  const [activeModule, setActiveModule] = useState<ModuleId>(moduloInicial);
  const [selectedMesaId, setSelectedMesaId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<MetodoPagoApi>('EFECTIVO');
  const [sending, setSending] = useState(false);

  // Ajustes de la terminal (marca, moneda, impresión), persistidos en la terminal.
  const [settings, setSettings] = useState<RestaurantSettings>(cargarSettings);
  const [invoiceOverrides, setInvoiceOverrides] = useState<
    Record<string, InvoiceStatus>
  >(cargarInvoiceOverrides);

  const [toast, setToast] = useState<{ title: string; subtitle: string } | null>(null);
  const [infoModal, setInfoModal] = useState<'ayuda' | 'soporte' | 'legal' | null>(null);

  const showToast = (title: string, subtitle: string) => {
    setToast({ title, subtitle });
    window.setTimeout(() => {
      setToast((prev) => (prev?.title === title ? null : prev));
    }, 3800);
  };

  // Mesa inicial: la primera ocupada o la primera del salón.
  useEffect(() => {
    if (mesas.length === 0) return;
    if (selectedMesaId && mesas.some((mesa) => mesa.id === selectedMesaId)) return;
    const ocupada = mesas.find((mesa) => mesa.estado !== 'LIBRE');
    setSelectedMesaId((ocupada ?? mesas[0]).id);
  }, [mesas, selectedMesaId]);

  // Datos del restaurante desde el backend. Si la terminal ya guardó ajustes
  // propios, no se pisan al refrescar.
  useEffect(() => {
    if (!bootstrap) return;
    const guardado =
      typeof window !== 'undefined' && window.localStorage.getItem(SETTINGS_KEY);
    if (!guardado) {
      setSettings((prev) => ({
        ...prev,
        businessName: bootstrap.tenant.nombre,
      }));
    }
    if (bootstrap.mozo && !customerName) {
      // El mozo del backend identifica la comanda; el nombre visible por
      // defecto es el configurado en la terminal (Hector Q.).
      setCustomerName(
        settings.defaultWaiter.trim() || bootstrap.mozo.nombre,
      );
    }
  }, [bootstrap, customerName, settings.defaultWaiter]);

  const selectedMesa = useMemo(
    () => mesas.find((mesa) => mesa.id === selectedMesaId) ?? null,
    [mesas, selectedMesaId],
  );

  /** Mesas que forman el grupo (raíz + hijas) de la mesa seleccionada. */
  const grupoIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedMesa) return ids;
    const raiz = selectedMesa.mesaPadreId
      ? mesas.find((mesa) => mesa.id === selectedMesa.mesaPadreId) ?? selectedMesa
      : selectedMesa;
    ids.add(raiz.id);
    raiz.mesasHijas.forEach((hija) => ids.add(hija.id));
    return ids;
  }, [selectedMesa, mesas]);

  const existingComandas = useMemo(
    () => comandas.filter((comanda) => grupoIds.has(comanda.mesaId)),
    [comandas, grupoIds],
  );

  const existingItems = useMemo(
    () =>
      existingComandas.flatMap((comanda) =>
        comanda.detalles.map((detalle) => ({
          id: detalle.id,
          nombre: detalle.plato.nombre,
          cantidad: detalle.cantidad,
          precio: Number(detalle.precioUnitario),
          estado: detalle.estado,
        })),
      ),
    [existingComandas],
  );

  const existingTotal = useMemo(
    () =>
      Math.round(
        existingItems.reduce((acc, item) => acc + item.precio * item.cantidad, 0) * 100,
      ) / 100,
    [existingItems],
  );

  /**
   * Comandas activas agrupadas por mesa raíz: incluye las ya entregadas por
   * cocina que todavía no se cobran. Es la fuente de "Por cobrar" en Facturas.
   */
  const activeOrdersUi = useMemo<ComandaActivaUI[]>(() => {
    const porId = new Map(mesas.map((mesa) => [mesa.id, mesa]));
    const grupos = new Map<string, ComandaActivaUI>();

    const prioridad: Record<EstadoComandaApi, number> = {
      PENDIENTE: 1,
      PREPARANDO: 2,
      LISTO: 3,
      ENTREGADO: 4,
    };

    for (const comanda of comandas) {
      const mesa = porId.get(comanda.mesaId);
      if (!mesa) continue;
      const raiz = mesa.mesaPadreId
        ? porId.get(mesa.mesaPadreId) ?? mesa
        : mesa;

      const items = comanda.detalles.reduce(
        (acc, detalle) => acc + detalle.cantidad,
        0,
      );
      const total = comanda.detalles.reduce(
        (acc, detalle) =>
          acc + Number(detalle.precioUnitario) * detalle.cantidad,
        0,
      );

      const previo = grupos.get(raiz.id);
      if (previo) {
        previo.comandas += 1;
        previo.items += items;
        previo.total += total;
        if (comanda.creadaEn < previo.creadaEn) previo.creadaEn = comanda.creadaEn;
        if (prioridad[comanda.estado] < prioridad[previo.estado]) {
          previo.estado = comanda.estado;
        }
      } else {
        grupos.set(raiz.id, {
          mesaId: raiz.id,
          numero: raiz.numero,
          mozo: comanda.mozo?.nombre ?? '',
          comandas: 1,
          items,
          total: Math.round(total * 100) / 100,
          estado: comanda.estado,
          creadaEn: comanda.creadaEn,
        });
      }
    }

    return [...grupos.values()]
      .map((grupo) => ({
        ...grupo,
        total: Math.round(grupo.total * 100) / 100,
      }))
      .sort((a, b) => a.creadaEn.localeCompare(b.creadaEn));
  }, [comandas, mesas]);

  const handleSelectMesa = (mesaId: string) => {
    if (mesaId !== selectedMesaId) setCart([]);
    setSelectedMesaId(mesaId);
  };

  const handleUpdateQuantity = (plato: ApiPlato, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.platoId === plato.id);
      if (!existing) {
        if (delta <= 0) return prev;
        return [
          ...prev,
          {
            platoId: plato.id,
            nombre: plato.nombre,
            precio: Number(plato.precio),
            cantidad: delta,
            areaDestino: plato.areaDestino,
          },
        ];
      }
      const cantidad = existing.cantidad + delta;
      if (cantidad <= 0) return prev.filter((item) => item.platoId !== plato.id);
      return prev.map((item) =>
        item.platoId === plato.id ? { ...item, cantidad } : item,
      );
    });
  };

  const handleUpdateOrderItemQty = (platoId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.platoId === platoId ? { ...item, cantidad: item.cantidad + delta } : item,
        )
        .filter((item) => item.cantidad > 0),
    );
  };

  const handleUpdateOrderItemNote = (platoId: string, nota: string) => {
    setCart((prev) =>
      prev.map((item) => (item.platoId === platoId ? { ...item, notas: nota } : item)),
    );
  };

  const handlePlaceOrder = async () => {
    if (!selectedMesaId || cart.length === 0 || sending) return;
    setSending(true);
    try {
      const comanda = await crearComanda({
        mesaId: selectedMesaId,
        items: cart.map((item) => ({
          platoId: item.platoId,
          cantidad: item.cantidad,
          notas: item.notas?.trim() || undefined,
        })),
      });
      const unidades = cart.reduce((acc, item) => acc + item.cantidad, 0);

      // Ticket térmico 80 mm: va a la impresora predeterminada de Windows.
      if (settings.autoPrintReceipt) {
        try {
          imprimirTicketComanda({
            negocio: settings.businessName,
            mesa: String(comanda.mesa?.numero ?? selectedMesa?.numero ?? ''),
            mozo: comanda.mozo?.nombre ?? settings.defaultWaiter,
            fecha: new Date(comanda.creadaEn).toLocaleString('es-PE'),
            comandaId: comanda.id.slice(0, 8).toUpperCase(),
            items: comanda.detalles.map((detalle) => ({
              cantidad: detalle.cantidad,
              nombre: detalle.plato.nombre,
              notas: detalle.notas,
              area: detalle.plato.areaDestino,
            })),
          });
        } catch {
          showToast(
            'Comanda enviada, pero no se pudo imprimir',
            'Revisa que la Series Printer esté encendida y sea la predeterminada.',
          );
        }
      }

      showToast(
        'Comanda enviada a producción',
        `Mesa ${selectedMesa?.numero ?? ''} · ${unidades} ítems despachados al KDS${
          settings.autoPrintReceipt ? ' · ticket impreso' : ''
        }.`,
      );
      setCart([]);
    } catch (caught) {
      showToast('No se pudo enviar la comanda', mensajeError(caught));
    } finally {
      setSending(false);
    }
  };

  const handleCheckout = async () => {
    if (!selectedMesaId || sending) return;
    setSending(true);
    try {
      const venta = await checkoutMesa(selectedMesaId, paymentMethod);
      showToast(
        'Mesa cobrada',
        `Venta ${venta.id.slice(0, 8)} · ${settings.currencySymbol}${Number(
          venta.total,
        ).toFixed(2)} (${paymentMethod}).`,
      );
      setCart([]);
    } catch (caught) {
      showToast('Cobro rechazado', mensajeError(caught));
    } finally {
      setSending(false);
    }
  };

  const handleCheckoutFromInvoice = async (
    mesaId: string,
    metodoPago: MetodoPagoApi,
  ) => {
    setSending(true);
    try {
      const venta = await checkoutMesa(mesaId, metodoPago);
      showToast(
        'Cuenta cobrada',
        `${settings.currencySymbol}${Number(venta.total).toFixed(2)} · ${metodoPago}. Ya aparece en facturas.`,
      );
    } catch (caught) {
      showToast('Cobro rechazado', mensajeError(caught));
      throw caught;
    } finally {
      setSending(false);
    }
  };

  const handleOpenComandar = (mesaId: string) => {
    handleSelectMesa(mesaId);
    setActiveModule('comandar');
  };

  const handleGoToComandar = (tableNum?: number) => {
    if (typeof tableNum === 'number') {
      const mesa = mesas.find((item) => item.numero === tableNum);
      if (mesa) handleSelectMesa(mesa.id);
    }
    setActiveModule('comandar');
  };

  const handleUpdateInvoiceStatus = (invoiceId: string, status: InvoiceStatus) => {
    setInvoiceOverrides((prev) => {
      const next = { ...prev, [invoiceId]: status };
      try {
        window.localStorage.setItem(INVOICE_STATUS_KEY, JSON.stringify(next));
      } catch {
        // Sin almacenamiento persistente, el cambio queda en memoria.
      }
      return next;
    });
    showToast('Factura actualizada', 'El cambio se guardó en esta terminal.');
  };

  const handleToggleMenuItemAvailability = async (id: string) => {
    const plato = bootstrap?.platos.find((item) => item.id === id);
    if (!plato) return;
    try {
      await api.actualizarPlato(id, { disponible: !plato.disponible });
      await refresh();
      showToast(
        plato.disponible ? 'Plato agotado' : 'Plato disponible',
        `${plato.nombre} se actualizó en la carta.`,
      );
    } catch (caught) {
      showToast('No se pudo actualizar el plato', mensajeError(caught));
    }
  };

  const handleUpdateMenuItemPrice = async (id: string, nextPrice: number) => {
    try {
      await api.actualizarPlato(id, { precio: nextPrice });
      await refresh();
      showToast(
        'Precio actualizado',
        `Nuevo precio: ${settings.currencySymbol}${nextPrice.toFixed(2)}.`,
      );
    } catch (caught) {
      showToast('No se pudo actualizar el precio', mensajeError(caught));
    }
  };

  const handleAddMenuItem = async (newItem: {
    nombre: string;
    precio: number;
    categoriaId: string;
    areaDestino: 'COCINA' | 'BAR';
  }) => {
    try {
      await api.crearPlato({
        nombre: newItem.nombre,
        precio: newItem.precio,
        categoriaId: newItem.categoriaId,
        areaDestino: newItem.areaDestino,
        disponible: true,
      });
      await refresh();
      showToast(
        'Plato añadido a la carta',
        `${newItem.nombre} ya está disponible en Comandar.`,
      );
    } catch (caught) {
      showToast('No se pudo crear el plato', mensajeError(caught));
    }
  };

  const handleCreateCategoria = async (nombre: string) => {
    try {
      await api.crearCategoria({ nombre });
      await refresh();
      showToast('Categoría creada', `${nombre} ya está disponible para asignar platos.`);
    } catch (caught) {
      showToast('No se pudo crear la categoría', mensajeError(caught));
    }
  };

  const handleUpdateCategoria = async (id: string, nombre: string) => {
    try {
      await api.actualizarCategoria(id, { nombre });
      await refresh();
      showToast('Categoría actualizada', `Ahora se llama ${nombre}.`);
    } catch (caught) {
      showToast('No se pudo actualizar la categoría', mensajeError(caught));
    }
  };

  const handleDeleteCategoria = async (id: string) => {
    try {
      await api.eliminarCategoria(id);
      await refresh();
      showToast('Categoría eliminada', 'La carta quedó actualizada.');
    } catch (caught) {
      showToast('No se pudo eliminar la categoría', mensajeError(caught));
    }
  };

  const handleAddTable = async () => {
    try {
      const mesa = await crearMesa(4);
      showToast('Mesa creada', `Mesa ${mesa.numero} disponible en el salón.`);
    } catch (caught) {
      showToast('No se pudo crear la mesa', mensajeError(caught));
    }
  };

  const handleResetDemoData = () => {
    setSettings(INITIAL_SETTINGS);
    try {
      window.localStorage.removeItem(SETTINGS_KEY);
    } catch {
      // Sin almacenamiento persistente, igual se restablece en memoria.
    }
    setInvoiceOverrides({});
    try {
      window.localStorage.removeItem(INVOICE_STATUS_KEY);
    } catch {
      // Sin almacenamiento persistente, igual se restablece en memoria.
    }
    setCart([]);
    showToast('Preferencias restablecidas', 'La configuración local volvió a los valores iniciales.');
  };

  const tablesUi = useMemo(() => mesas.map(mesaATableInfo), [mesas]);

  const menuUi = useMemo<MenuItem[]>(
    () =>
      (bootstrap?.platos ?? []).map((plato) =>
        platoAMenuItem(plato, bootstrap?.categorias ?? []),
      ),
    [bootstrap],
  );

  const invoicesUi = useMemo(
    () =>
      ventas.map((venta) => {
        const invoice = ventaAInvoice(venta, settings.taxRate);
        const override = invoiceOverrides[invoice.id];
        return override ? { ...invoice, status: override } : invoice;
      }),
    [ventas, settings.taxRate, invoiceOverrides],
  );

  const kitchenOrdersUi = useMemo(
    () => comandas.map(comandaAKitchenOrder),
    [comandas],
  );

  const activeKitchenCount = useMemo(
    () => comandas.filter((comanda) => comanda.estado !== 'ENTREGADO').length,
    [comandas],
  );

  const pendingInvoicesCount = activeOrdersUi.length;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#f5f5f5] text-[#000000]">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        activeKitchenCount={activeKitchenCount}
        pendingInvoicesCount={pendingInvoicesCount}
        socketConnected={socketConnected}
        online={online}
        syncPending={sync.pending}
        syncFailed={sync.failed}
        syncing={sync.syncing}
        onSyncNow={() => void reintentarSincronizacion()}
        onOpenInfoModal={(topic) => setInfoModal(topic)}
      />

      <main className="flex-1 min-w-0 h-full flex overflow-hidden">
        {activeModule === 'salon' && (
          <SalonView
            settings={settings}
            onOpenComandar={handleOpenComandar}
            onToast={showToast}
          />
        )}

        {activeModule === 'comandar' && (
          <ComandarView
            platos={bootstrap?.platos ?? []}
            categorias={bootstrap?.categorias ?? []}
            mesas={mesas}
            selectedMesaId={selectedMesaId}
            currentOrder={cart}
            customerName={customerName}
            paymentMethod={paymentMethod}
            existingItems={existingItems}
            existingTotal={existingTotal}
            settings={settings}
            sending={sending}
            onSelectMesa={handleSelectMesa}
            onChangeCustomerName={setCustomerName}
            onSelectPaymentMethod={setPaymentMethod}
            onUpdateQuantity={handleUpdateQuantity}
            onUpdateOrderItemQty={handleUpdateOrderItemQty}
            onUpdateOrderItemNote={handleUpdateOrderItemNote}
            onClearOrder={() => setCart([])}
            onPlaceOrder={() => void handlePlaceOrder()}
            onCheckout={() => void handleCheckout()}
          />
        )}

        {activeModule === 'dashboard' && (
          <DashboardView
            invoices={invoicesUi}
            kitchenOrders={kitchenOrdersUi}
            tables={tablesUi}
            menuItems={menuUi}
            settings={settings}
            onGoToComandar={handleGoToComandar}
          />
        )}

        {activeModule === 'cocina' && <CocinaView onToast={showToast} />}

        {activeModule === 'facturas' && (
          <FacturasView
            invoices={invoicesUi}
            activeOrders={activeOrdersUi}
            settings={settings}
            sending={sending}
            onCheckoutMesa={(mesaId, metodo) =>
              handleCheckoutFromInvoice(mesaId, metodo)
            }
            onUpdateInvoiceStatus={handleUpdateInvoiceStatus}
          />
        )}

        {activeModule === 'caja' && (
          <CajaView
            settings={settings}
            onToast={showToast}
            onRefresh={refresh}
          />
        )}

        {activeModule === 'ajustes' && (
          <AjustesView
            settings={settings}
            menuItems={menuUi}
            categorias={bootstrap?.categorias ?? []}
            tables={tablesUi}
            online={online}
            socketConnected={socketConnected}
            syncPending={sync.pending}
            syncFailed={sync.failed}
            syncing={sync.syncing}
            lastSyncAt={sync.lastSyncAt}
            onRetrySync={() => void reintentarSincronizacion()}
            onDownloadData={() => void descargarDatos()}
            onClearLocal={() => void limpiarDatosLocales()}
            onSaveSettings={(next) => {
              setSettings(next);
              try {
                window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
              } catch {
                // La terminal puede estar en modo privado; los ajustes siguen en memoria.
              }
              showToast('Ajustes guardados', 'Los cambios se aplicaron en todo el sistema.');
            }}
            onToggleMenuItemAvailability={handleToggleMenuItemAvailability}
            onUpdateMenuItemPrice={handleUpdateMenuItemPrice}
            onAddMenuItem={handleAddMenuItem}
            onAddTable={() => void handleAddTable()}
            onResetDemoData={handleResetDemoData}
            onCreateCategoria={handleCreateCategoria}
            onUpdateCategoria={handleUpdateCategoria}
            onDeleteCategoria={handleDeleteCategoria}
          />
        )}
      </main>

      {/* Estado de carga / conexión */}
      {(loading || (error && (!online || !bootstrap))) && (
        <div className="fixed top-4 right-4 z-50 max-w-sm">
          {loading ? (
            <div className="bg-[#000000] text-[#ffffff] rounded-xl px-4 py-2.5 text-[12.5px] shadow-lg">
              Abriendo terminal local…
            </div>
          ) : (
            <div className="bg-[#ffffff] border border-[#e5e5e5] rounded-xl px-4 py-3 text-[12.5px] shadow-lg">
              <p className="font-semibold text-[#000000]">
                {online ? 'No se pudo cargar la terminal' : 'Trabajando sin conexión'}
              </p>
              <p className="text-[#7a7a7a] mt-0.5">
                {online
                  ? `No hay datos del servidor. Revisa que el API esté corriendo en el puerto 3001. ${error}`
                  : sync.pending > 0
                  ? `${sync.pending} operación(es) en cola; se enviarán al reconectar.`
                  : 'Los datos se guardan en esta terminal.'}
              </p>
              <button
                type="button"
                onClick={() => void reintentarSincronizacion()}
                className="mt-2 px-3 py-1.5 rounded-lg bg-[#000000] text-[#ffffff] text-[11.5px] font-semibold hover:bg-[#2d2d2d]"
              >
                Reintentar
              </button>
            </div>
          )}
        </div>
      )}

      {/* Toast monocromático */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#000000] text-[#ffffff] border border-[#2d2d2d] rounded-2xl px-5 py-3.5 shadow-xl flex items-center gap-3.5 max-w-[92vw]"
        >
          <span className="w-7 h-7 rounded-full bg-[#ffffff] text-[#000000] flex items-center justify-center shrink-0">
            <IconCheck className="w-4 h-4" />
          </span>
          <div>
            <p className="text-[13.5px] font-semibold leading-tight">{toast.title}</p>
            <p className="text-[12px] text-[#a3a3a3] mt-0.5">{toast.subtitle}</p>
          </div>
        </div>
      )}

      {/* Modal informativo del sidebar */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-md w-full p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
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
                'El Salón muestra el estado de las mesas en tiempo real. Desde Comandar envías la comanda al KDS; desde el Salón puedes unir mesas y cobrar el consumo completo con pago atómico.'}
              {infoModal === 'soporte' &&
                `Para asistencia operativa o calibración de impresoras térmicas de ${settings.businessName}, comunícate al ${settings.phone} o escribe a soporte@chameleonpos.com.`}
              {infoModal === 'legal' &&
                `${settings.legalName} · NIF ${settings.taxId}. Chameleon y Chameleon POS son marcas registradas © 2026.`}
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
