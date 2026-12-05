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
import { SalonView } from './components/SalonView';
import { Sidebar } from './components/Sidebar';
import { IconCheck } from './components/icons/PosIcons';
import { OperacionProvider, useOperacion } from './context/OperacionContext';
import {
  INITIAL_SETTINGS,
} from './data/initialData';
import { api, mensajeError } from './lib/api';
import { prepararImagenParaSubida } from './lib/imagen';
import { imprimirTicketComanda } from './lib/print-ticket';
import {
  comandaAKitchenOrder,
  mesaATableInfo,
  platoAMenuItem,
  ventaAInvoice,
} from './lib/pos-mapping';
import type { ApiPlato, CartItem } from './types/api';
import { mutarAmbientes } from './lib/ambientes';
import { MenuItem, ModuleId, RestaurantSettings } from './types/pos';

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
  'caja',
  'ajustes',
];

const SETTINGS_KEY = 'chameleon.settings';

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
    eliminarMesa,
    refresh,
    reintentarSincronizacion,
    descargarDatos,
    limpiarDatosLocales,
  } = useOperacion();

  const [activeModule, setActiveModule] = useState<ModuleId>(moduloInicial);
  const [selectedMesaId, setSelectedMesaId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [sending, setSending] = useState(false);

  // Ajustes de la terminal (marca, moneda, impresión), persistidos en la terminal.
  const [settings, setSettings] = useState<RestaurantSettings>(cargarSettings);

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
    if (!bootstrap?.caja) {
      showToast(
        'Caja cerrada',
        'Abre un turno en Caja antes de enviar pedidos a cocina.',
      );
      return;
    }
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

  const handleOpenComandar = (mesaId: string) => {
    if (!bootstrap?.caja) {
      showToast(
        'Caja cerrada',
        'Abre un turno en Caja para habilitar las mesas y tomar pedidos.',
      );
      return;
    }
    handleSelectMesa(mesaId);
    setActiveModule('comandar');
  };

  const handleBackToSalon = () => {
    setActiveModule('salon');
  };

  const handleGoToComandar = (tableNum?: number) => {
    if (!bootstrap?.caja) {
      showToast(
        'Caja cerrada',
        'Abre un turno en Caja para habilitar las mesas y tomar pedidos.',
      );
      setActiveModule('caja');
      return;
    }
    if (typeof tableNum === 'number') {
      const mesa = mesas.find((item) => item.numero === tableNum);
      if (mesa) handleSelectMesa(mesa.id);
    }
    setActiveModule('comandar');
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
  }): Promise<string | null> => {
    try {
      const { plato } = await api.crearPlato({
        nombre: newItem.nombre,
        precio: newItem.precio,
        categoriaId: newItem.categoriaId,
        areaDestino: newItem.areaDestino,
        disponible: true,
      });
      await refresh();
      showToast(
        'Plato añadido a la carta',
        `${newItem.nombre} ya está disponible en la carta del Salón.`,
      );
      return plato.id;
    } catch (caught) {
      showToast('No se pudo crear el plato', mensajeError(caught));
      return null;
    }
  };

  const handleUpdateMenuItem = async (
    id: string,
    payload: Partial<{
      nombre: string;
      precio: number | string;
      categoriaId: string;
      areaDestino: 'COCINA' | 'BAR';
      disponible: boolean;
    }>,
  ) => {
    try {
      await api.actualizarPlato(id, payload);
      await refresh();
      showToast('Plato actualizado', 'Los cambios se reflejan en toda la carta.');
    } catch (caught) {
      showToast('No se pudo actualizar el plato', mensajeError(caught));
      throw caught;
    }
  };

  const handleUploadMenuItemImage = async (id: string, file: File) => {
    const preparada = await prepararImagenParaSubida(file);
    const resultado = await api.subirImagenPlato(id, preparada);
    await refresh();
    return {
      imagenUrl: resultado.plato.imagenUrl ?? null,
      modo: resultado.imagen.modo,
      advertencia: resultado.imagen.advertencia,
      bytes: resultado.imagen.bytes,
    };
  };

  const handleDeleteMenuItemImage = async (id: string) => {
    try {
      await api.eliminarImagenPlato(id);
      await refresh();
      showToast('Foto eliminada', 'El plato volverá a mostrar su ilustración.');
    } catch (caught) {
      showToast('No se pudo eliminar la foto', mensajeError(caught));
      throw caught;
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

  const handleAddTable = async (
    ambienteId: string,
    capacidad: number,
  ): Promise<number | null> => {
    try {
      const mesa = await crearMesa(capacidad);
      if (ambienteId) {
        mutarAmbientes((previo) => ({
          ...previo,
          asignaciones: {
            ...previo.asignaciones,
            [String(mesa.numero)]: ambienteId,
          },
        }));
      }
      showToast('Mesa creada', `Mesa ${mesa.numero} disponible en el salón.`);
      return mesa.numero;
    } catch (caught) {
      showToast('No se pudo crear la mesa', mensajeError(caught));
      return null;
    }
  };

  const handleDeleteTable = async (numero: number) => {
    const mesa = mesas.find((item) => item.numero === numero);
    if (!mesa) {
      showToast('No se pudo eliminar la mesa', 'La mesa ya no existe en esta terminal.');
      return;
    }

    try {
      await eliminarMesa(mesa.id);
      mutarAmbientes((previo) => {
        const asignaciones = { ...previo.asignaciones };
        const capacidades = { ...previo.capacidades };
        const nombres = { ...previo.nombres };
        delete asignaciones[String(numero)];
        delete capacidades[String(numero)];
        delete nombres[String(numero)];
        return { ...previo, asignaciones, capacidades, nombres };
      });
      showToast('Mesa eliminada', `La mesa ${numero} ya no forma parte del salón.`);
    } catch (caught) {
      showToast('No se pudo eliminar la mesa', mensajeError(caught));
    }
  };

  const handleResetDemoData = () => {
    setSettings(INITIAL_SETTINGS);
    try {
      window.localStorage.removeItem(SETTINGS_KEY);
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
    () => ventas.map((venta) => ventaAInvoice(venta, settings.taxRate)),
    [ventas, settings.taxRate],
  );

  const kitchenOrdersUi = useMemo(
    () => comandas.map(comandaAKitchenOrder),
    [comandas],
  );

  const activeKitchenCount = useMemo(
    () => comandas.filter((comanda) => comanda.estado !== 'ENTREGADO').length,
    [comandas],
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#f5f5f5] text-[#000000]">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        activeKitchenCount={activeKitchenCount}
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
            onOpenCaja={() => setActiveModule('caja')}
            onToast={showToast}
          />
        )}

        {activeModule === 'comandar' &&
          (bootstrap?.caja ? (
            <ComandarView
              platos={bootstrap?.platos ?? []}
              categorias={bootstrap?.categorias ?? []}
              mesas={mesas}
              selectedMesaId={selectedMesaId}
              currentOrder={cart}
              customerName={customerName}
              existingItems={existingItems}
              existingTotal={existingTotal}
              settings={settings}
              sending={sending}
              onBack={handleBackToSalon}
              onSelectMesa={handleSelectMesa}
              onChangeCustomerName={setCustomerName}
              onUpdateQuantity={handleUpdateQuantity}
              onUpdateOrderItemQty={handleUpdateOrderItemQty}
              onUpdateOrderItemNote={handleUpdateOrderItemNote}
              onClearOrder={() => setCart([])}
              onPlaceOrder={() => void handlePlaceOrder()}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center p-6 bg-[#f5f5f5]">
              <div className="bg-[#ffffff] rounded-2xl p-8 max-w-md w-full text-center shadow-sm">
                <h2 className="text-[19px] font-semibold text-[#000000]">
                  Comandar está bloqueado
                </h2>
                <p className="text-[13px] text-[#666666] mt-2 leading-relaxed">
                  No hay una caja abierta. Abre un turno para habilitar las mesas,
                  tomar pedidos y enviarlos a cocina.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveModule('caja')}
                  className="mt-5 w-full py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors"
                >
                  Ir a Caja y abrir turno
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule('salon')}
                  className="mt-2 w-full py-2.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-medium hover:bg-[#e5e5e5] transition-colors"
                >
                  Volver al Salón
                </button>
              </div>
            </div>
          ))}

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

        {activeModule === 'cocina' && (
          <CocinaView
            onToast={showToast}
            onOpenCaja={() => setActiveModule('caja')}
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
            onUpdateMenuItem={handleUpdateMenuItem}
            onUploadMenuItemImage={handleUploadMenuItemImage}
            onDeleteMenuItemImage={handleDeleteMenuItemImage}
            onAddTable={handleAddTable}
            onDeleteTable={handleDeleteTable}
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
                'El Salón muestra el estado de las mesas en tiempo real. Pulsa una mesa para abrir Comandar y enviar la comanda al KDS; desde el Salón también puedes unir mesas, reservar y cobrar el consumo completo con pago atómico.'}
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
