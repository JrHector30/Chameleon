import React, { useMemo, useState } from 'react';
import type {
  ApiCategoria,
  ApiMesa,
  ApiPlato,
  CartItem,
  MetodoPagoApi,
} from '../types/api';
import type { CategoryId, RestaurantSettings } from '../types/pos';
import { artworkDePlato } from '../lib/pos-mapping';
import { DishArtwork } from './DishArtwork';
import {
  CategoryIcon,
  IconBroom,
  IconMinus,
  IconNote,
  IconPlus,
  IconSearch,
  IconTrash,
} from './icons/PosIcons';

interface ExistingItem {
  id: string;
  nombre: string;
  cantidad: number;
  precio: number;
  estado: string;
}

interface ComandarViewProps {
  platos: ApiPlato[];
  categorias: ApiCategoria[];
  mesas: ApiMesa[];
  selectedMesaId: string | null;
  currentOrder: CartItem[];
  customerName: string;
  paymentMethod: MetodoPagoApi;
  existingItems: ExistingItem[];
  existingTotal: number;
  settings: RestaurantSettings;
  sending: boolean;
  onSelectMesa: (mesaId: string) => void;
  onChangeCustomerName: (name: string) => void;
  onSelectPaymentMethod: (method: MetodoPagoApi) => void;
  onUpdateQuantity: (plato: ApiPlato, delta: number) => void;
  onUpdateOrderItemQty: (platoId: string, delta: number) => void;
  onUpdateOrderItemNote: (platoId: string, note: string) => void;
  onClearOrder: () => void;
  onPlaceOrder: () => void;
  onCheckout: () => void;
}

const METODOS: Array<{ id: MetodoPagoApi; label: string }> = [
  { id: 'EFECTIVO', label: 'Efectivo' },
  { id: 'TARJETA', label: 'Tarjeta' },
  { id: 'YAPE', label: 'Yape' },
  { id: 'PLIN', label: 'Plin' },
];

const ICONO_POR_CATEGORIA: Record<string, CategoryId> = {
  Sopas: 'sopas',
  Ensaladas: 'ensaladas',
  Pastas: 'pastas',
  Panadería: 'panaderia',
  Bebidas: 'bebidas',
  Postres: 'postres',
};

const ESTADO_LABEL: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PREPARANDO: 'Preparando',
  LISTO: 'Listo',
  ENTREGADO: 'Entregado',
};

export const ComandarView: React.FC<ComandarViewProps> = ({
  platos,
  categorias,
  mesas,
  selectedMesaId,
  currentOrder,
  customerName,
  paymentMethod,
  existingItems,
  existingTotal,
  settings,
  sending,
  onSelectMesa,
  onChangeCustomerName,
  onSelectPaymentMethod,
  onUpdateQuantity,
  onUpdateOrderItemQty,
  onUpdateOrderItemNote,
  onClearOrder,
  onPlaceOrder,
  onCheckout,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [openNoteForId, setOpenNoteForId] = useState<string | null>(null);

  const selectedMesa = mesas.find((mesa) => mesa.id === selectedMesaId) ?? null;

  const availableItems = useMemo(
    () => platos.filter((plato) => plato.disponible),
    [platos],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableItems.filter((item) => {
      const matchesCat = selectedCategory === 'all' || item.categoriaId === selectedCategory;
      const matchesQuery = !q || item.nombre.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [availableItems, selectedCategory, searchQuery]);

  const getQtyInOrder = (platoId: string): number =>
    currentOrder.find((item) => item.platoId === platoId)?.cantidad ?? 0;

  const subtotal = useMemo(
    () => currentOrder.reduce((acc, item) => acc + item.precio * item.cantidad, 0),
    [currentOrder],
  );
  const total = Math.round(subtotal * 100) / 100;

  const formattedDate = useMemo(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${dd}.${mm}.${now.getFullYear()}`;
  }, []);

  const formatMoney = (value: number) =>
    `${settings.currencySymbol}${value.toFixed(2)}`;

  const renderDishCard = (item: ApiPlato, isGridMode: boolean) => {
    const qty = getQtyInOrder(item.id);
    return (
      <div
        key={item.id}
        className={`relative flex items-center ${
          isGridMode ? 'w-full' : 'min-w-[290px] w-[290px] shrink-0'
        }`}
      >
        <div className="relative z-10 shrink-0">
          <DishArtwork artworkKey={artworkDePlato(item.nombre)} size={92} />
        </div>

        <div className="-ml-11 pl-14 pr-4 py-3.5 bg-[#f6f6f6] rounded-2xl flex-1 min-w-0 flex flex-col justify-between min-h-[100px] border border-transparent hover:border-[#e5e5e5] transition-colors">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3
                className="text-[13.5px] font-semibold text-[#000000] truncate"
                title={item.nombre}
              >
                {item.nombre}
              </h3>
              <span className="text-[10px] uppercase tracking-wide text-[#8a8a8a] shrink-0 mt-0.5">
                {item.areaDestino}
              </span>
            </div>
            <p className="text-[13px] font-medium text-[#525252] tabular-nums mt-0.5">
              {formatMoney(Number(item.precio))}
            </p>
          </div>

          <div className="flex items-center gap-2.5 mt-2.5">
            <button
              type="button"
              onClick={() => onUpdateQuantity(item, -1)}
              disabled={qty === 0}
              aria-label={`Quitar ${item.nombre}`}
              className="w-7 h-7 rounded-lg bg-[#ffffff] text-[#000000] flex items-center justify-center shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-[#000000] hover:text-[#ffffff] transition-colors disabled:opacity-35 disabled:hover:bg-[#ffffff] disabled:hover:text-[#000000]"
            >
              <IconMinus className="w-3 h-3" />
            </button>

            <span className="w-5 text-center text-[13.5px] font-semibold text-[#000000] tabular-nums">
              {qty}
            </span>

            <button
              type="button"
              onClick={() => onUpdateQuantity(item, 1)}
              aria-label={`Agregar ${item.nombre}`}
              className="w-7 h-7 rounded-lg bg-[#ffffff] text-[#000000] flex items-center justify-center shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-[#000000] hover:text-[#ffffff] transition-colors"
            >
              <IconPlus className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden">
      {/* Center Menu Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5]">
        <header className="bg-[#ffffff] px-7 py-4 flex items-center justify-between gap-4 border-b border-[#efefef] shrink-0">
          <div className="flex items-baseline gap-3 min-w-0">
            <h1 className="text-[20px] font-semibold text-[#000000] tracking-tight whitespace-nowrap">
              Comandar
            </h1>
            <p className="text-[12.5px] text-[#7a7a7a] truncate hidden sm:block">
              {availableItems.length} platos disponibles
            </p>
          </div>

          <div className="flex items-center gap-3">
            {searchOpen && (
              <div className="flex items-center bg-[#f3f3f3] rounded-full px-4 py-2 w-64 transition-all">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar plato..."
                  autoFocus
                  className="bg-transparent text-[13.5px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none w-full"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-[12px] text-[#777777] hover:text-[#000000] ml-2"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setSearchQuery('');
              }}
              aria-label="Buscar en la carta"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                searchOpen
                  ? 'bg-[#000000] text-[#ffffff]'
                  : 'bg-[#f3f3f3] text-[#000000] hover:bg-[#e7e7e7]'
              }`}
            >
              <IconSearch className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 pos-scroll-y">
          <section className="bg-[#ffffff] rounded-2xl px-6 py-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[16.5px] font-semibold text-[#000000]">Categorías</h2>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearchQuery('');
                }}
                className="text-[13px] font-medium text-[#7a7a7a] hover:text-[#000000] transition-colors"
              >
                Ver todas
              </button>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto pb-3 pos-scroll-x">
              {[{ id: 'all', nombre: 'Todos' }, ...categorias].map((cat) => {
                const isActive = selectedCategory === cat.id;
                const iconId = ICONO_POR_CATEGORIA[cat.nombre];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium whitespace-nowrap shrink-0 flex items-center gap-2.5 transition-colors ${
                      isActive
                        ? 'bg-[#000000] text-[#ffffff]'
                        : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ececec]'
                    }`}
                  >
                    {iconId && <CategoryIcon category={iconId} className="w-4 h-4 shrink-0" />}
                    <span>{cat.nombre}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {filteredItems.length === 0 ? (
            <div className="bg-[#ffffff] rounded-2xl px-6 py-12 text-center">
              <p className="text-[15px] font-semibold text-[#000000]">
                Sin coincidencias para "{searchQuery}"
              </p>
              <p className="text-[13px] text-[#7a7a7a] mt-1">
                Prueba con otro término o selecciona todas las categorías.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="mt-4 px-5 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-medium hover:bg-[#2d2d2d] transition-colors"
              >
                Mostrar carta completa
              </button>
            </div>
          ) : (
            categorias.map((category) => {
              if (selectedCategory !== 'all' && selectedCategory !== category.id) return null;
              const itemsInCat = filteredItems.filter(
                (item) => item.categoriaId === category.id,
              );
              if (itemsInCat.length === 0) return null;

              const isSingleCategoryMode =
                selectedCategory !== 'all' || searchQuery.trim().length > 0;

              return (
                <section key={category.id} className="bg-[#ffffff] rounded-2xl px-6 py-5">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-[16.5px] font-semibold text-[#000000]">
                      {category.nombre}
                    </h2>
                    <span className="text-[12.5px] text-[#8a8a8a] tabular-nums">
                      {itemsInCat.length} platos
                    </span>
                  </div>

                  {isSingleCategoryMode ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                      {itemsInCat.map((item) => renderDishCard(item, true))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-4 overflow-x-auto pb-3.5 pos-scroll-x">
                      {itemsInCat.map((item) => renderDishCard(item, false))}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>

      {/* Right Column: Orden Actual */}
      <aside className="w-[335px] xl:w-[368px] shrink-0 bg-[#000000] text-[#ffffff] flex flex-col border-l border-[#1a1a1a]">
        <div className="px-6 py-4 flex items-center justify-between border-b border-[#1c1c1c] shrink-0">
          <h2 className="text-[18px] font-semibold text-[#ffffff] tracking-tight">
            Orden Actual
          </h2>
          <button
            type="button"
            onClick={onClearOrder}
            disabled={currentOrder.length === 0}
            title="Limpiar orden actual"
            aria-label="Limpiar orden actual"
            className="w-10 h-10 rounded-full bg-[#2d2d2d] text-[#d4d4d4] hover:bg-[#3a3a3a] hover:text-[#ffffff] flex items-center justify-center transition-colors disabled:opacity-40"
          >
            <IconBroom className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <select
              value={selectedMesaId ?? ''}
              onChange={(e) => onSelectMesa(e.target.value)}
              aria-label="Seleccionar mesa"
              className="bg-[#000000] text-[#ffffff] text-[17px] font-semibold focus:outline-none cursor-pointer pr-1 max-w-[120px]"
            >
              {mesas.map((mesa) => (
                <option
                  key={mesa.id}
                  value={mesa.id}
                  className="bg-[#121212] text-[#ffffff]"
                >
                  Mesa {mesa.numero}
                  {mesa.mesaPadreId ? ' (unida)' : ''}
                </option>
              ))}
            </select>

            {editingCustomer ? (
              <input
                type="text"
                value={customerName}
                onChange={(e) => onChangeCustomerName(e.target.value)}
                onBlur={() => setEditingCustomer(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setEditingCustomer(false);
                }}
                autoFocus
                className="bg-[#121212] text-[#ffffff] text-[13px] px-2 py-0.5 rounded w-24 focus:outline-none border border-[#2d2d2d]"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingCustomer(true)}
                title="Editar nombre de mesero o cliente"
                className="text-[13px] text-[#9e9e9e] hover:text-[#ffffff] underline decoration-[#555555] underline-offset-4 truncate transition-colors"
              >
                {customerName || settings.defaultWaiter}
              </button>
            )}
          </div>

          <span className="text-[12.5px] text-[#9e9e9e] underline decoration-[#555555] underline-offset-4 tabular-nums shrink-0">
            {formattedDate}
          </span>
        </div>

        {selectedMesa && (
          <div className="px-6 pb-3 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full ${
                selectedMesa.estado === 'LIBRE'
                  ? 'bg-[#1f1f1f] text-[#a3a3a3]'
                  : 'bg-[#ffffff] text-[#000000]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  selectedMesa.estado === 'LIBRE' ? 'bg-[#777777]' : 'bg-[#000000]'
                }`}
              />
              {selectedMesa.estado === 'LIBRE'
                ? `Libre · ${selectedMesa.capacidad} pax`
                : `${selectedMesa.estado === 'PAGANDO' ? 'Por cobrar' : 'Ocupada'} · consumo ${formatMoney(existingTotal)}`}
            </span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-2 space-y-3 pos-scroll-dark">
          {currentOrder.length === 0 && existingItems.length === 0 ? (
            <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-2xl bg-[#121212] border border-[#2d2d2d] flex items-center justify-center text-[#777777] mb-3">
                <IconBroom className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-medium text-[#ffffff]">Comanda vacía</p>
              <p className="text-[12.5px] text-[#7a7a7a] mt-1 leading-relaxed">
                Pulsa + en cualquier plato de la carta para añadirlo a la mesa seleccionada.
              </p>
            </div>
          ) : (
            <>
              {existingItems.length > 0 && (
                <div className="bg-[#141414] border border-[#262626] rounded-2xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] uppercase tracking-wide text-[#8a8a8a]">
                      Ya consumido en mesa
                    </p>
                    <span className="text-[12px] text-[#ffffff] tabular-nums">
                      {formatMoney(existingTotal)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {existingItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-[12.5px]"
                      >
                        <span className="text-[#c7c7c7] truncate">
                          {item.cantidad}× {item.nombre}
                        </span>
                        <span className="text-[#8a8a8a] shrink-0">
                          {ESTADO_LABEL[item.estado] ?? item.estado}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {currentOrder.map((item) => {
                const isNoteOpen = openNoteForId === item.platoId || Boolean(item.notas);
                return (
                  <div key={item.platoId} className="bg-[#121212] rounded-2xl p-4 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-[14px] font-medium text-[#ffffff] leading-snug truncate">
                          {item.nombre}
                        </h3>
                        <p className="text-[12.5px] text-[#a3a3a3] tabular-nums mt-0.5">
                          {formatMoney(item.precio)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenNoteForId((prev) =>
                              prev === item.platoId ? null : item.platoId,
                            )
                          }
                          title="Añadir nota para cocina"
                          aria-label={`Nota para ${item.nombre}`}
                          className={`p-1.5 rounded-lg transition-colors ${
                            item.notas
                              ? 'text-[#ffffff] bg-[#2d2d2d]'
                              : 'text-[#777777] hover:text-[#ffffff] hover:bg-[#1f1f1f]'
                          }`}
                        >
                          <IconNote className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateOrderItemQty(item.platoId, -item.cantidad)}
                          title="Eliminar plato"
                          aria-label={`Eliminar ${item.nombre}`}
                          className="p-1.5 rounded-lg text-[#777777] hover:text-[#ffffff] hover:bg-[#1f1f1f] transition-colors"
                        >
                          <IconTrash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isNoteOpen && (
                      <input
                        type="text"
                        value={item.notas || ''}
                        onChange={(e) => onUpdateOrderItemNote(item.platoId, e.target.value)}
                        placeholder="Nota cocina (ej. sin cebolla, poco hecho)"
                        className="mt-2.5 w-full bg-[#1b1b1b] border border-[#2d2d2d] rounded-lg px-2.5 py-1.5 text-[12px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#555555]"
                      />
                    )}

                    <div className="flex items-center justify-between mt-3.5">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onUpdateOrderItemQty(item.platoId, -1)}
                          aria-label={`Reducir cantidad de ${item.nombre}`}
                          className="w-7 h-7 rounded-lg bg-[#2d2d2d] text-[#ffffff] flex items-center justify-center hover:bg-[#3d3d3d] transition-colors"
                        >
                          <IconMinus className="w-3 h-3" />
                        </button>
                        <span className="w-5 text-center text-[13.5px] font-semibold text-[#ffffff] tabular-nums">
                          {item.cantidad}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateOrderItemQty(item.platoId, 1)}
                          aria-label={`Aumentar cantidad de ${item.nombre}`}
                          className="w-7 h-7 rounded-lg bg-[#2d2d2d] text-[#ffffff] flex items-center justify-center hover:bg-[#3d3d3d] transition-colors"
                        >
                          <IconPlus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-[13.5px] font-semibold text-[#ffffff] tabular-nums">
                        {formatMoney(item.precio * item.cantidad)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className="px-6 pt-3 pb-6 border-t border-[#1c1c1c] shrink-0">
          <div className="space-y-2 text-[13px] mb-4">
            <div className="flex items-center justify-between text-[#a3a3a3]">
              <span>Subtotal</span>
              <span className="text-[#ffffff] font-medium tabular-nums">
                {formatMoney(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#a3a3a3]">
              <span>IGV incluido ({settings.taxRate}%)</span>
              <span className="text-[#8a8a8a] tabular-nums">
                {formatMoney(subtotal - subtotal / (1 + settings.taxRate / 100))}
              </span>
            </div>
            <div className="border-t border-[#2d2d2d] pt-2.5 mt-2.5 flex items-center justify-between">
              <span className="text-[15px] font-medium text-[#ffffff]">Total</span>
              <span className="text-[16px] font-semibold text-[#ffffff] tabular-nums">
                {formatMoney(total)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mb-4">
            {METODOS.map((method) => {
              const active = paymentMethod === method.id;
              return (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => onSelectPaymentMethod(method.id)}
                  className={`py-2.5 px-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#ffffff] text-[#000000] font-semibold'
                      : 'bg-[#2d2d2d] text-[#ffffff] hover:bg-[#3a3a3a]'
                  }`}
                >
                  {method.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onPlaceOrder}
            disabled={currentOrder.length === 0 || !selectedMesaId || sending}
            className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14.5px] hover:bg-[#e9e9e9] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {sending ? 'Enviando…' : 'Enviar Orden'}
          </button>

          {existingTotal > 0 && (
            <button
              type="button"
              onClick={onCheckout}
              className="mt-2.5 w-full py-3 rounded-2xl border border-[#3a3a3a] text-[#ffffff] font-semibold text-[13.5px] hover:bg-[#1a1a1a] transition-colors"
            >
              Cobrar mesa · {formatMoney(existingTotal)}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
