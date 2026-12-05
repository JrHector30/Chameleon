import React, { useMemo, useState } from 'react';
import {
  Ambiente,
  CategoryId,
  CategoryInfo,
  MenuItem,
  OrderItem,
  PaymentMethod,
  RestaurantSettings,
  TableInfo,
} from '../types/pos';
import { DishArtwork } from './DishArtwork';
import {
  CategoryIcon,
  IconBroom,
  IconClose,
  IconMinus,
  IconNote,
  IconPlus,
  IconSearch,
  IconTrash,
} from './icons/PosIcons';

interface ComandarViewProps {
  categories: CategoryInfo[];
  ambientes: Ambiente[];
  menuItems: MenuItem[];
  currentOrder: OrderItem[];
  selectedTable: number;
  customerName: string;
  paymentMethod: PaymentMethod;
  tables: TableInfo[];
  settings: RestaurantSettings;
  onSelectTable: (tableNum: number) => void;
  onChangeCustomerName: (name: string) => void;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  onUpdateQuantity: (item: MenuItem, delta: number) => void;
  onUpdateOrderItemQty: (menuItemId: string, delta: number) => void;
  onUpdateOrderItemNote: (menuItemId: string, note: string) => void;
  onClearOrder: () => void;
  onPlaceOrder: () => void;
  onOpenChargeModal: (tableNum: number) => void;
}

export const ComandarView: React.FC<ComandarViewProps> = ({
  categories,
  ambientes,
  menuItems,
  currentOrder,
  selectedTable,
  customerName,
  paymentMethod,
  tables,
  settings,
  onSelectTable,
  onChangeCustomerName,
  onSelectPaymentMethod,
  onUpdateQuantity,
  onUpdateOrderItemQty,
  onUpdateOrderItemNote,
  onClearOrder,
  onPlaceOrder,
  onOpenChargeModal,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [openNoteForId, setOpenNoteForId] = useState<string | null>(null);
  const [mobileOrderOpen, setMobileOrderOpen] = useState(false);

  const availableItems = useMemo(
    () => menuItems.filter((item) => item.available),
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableItems.filter((item) => {
      const matchesCat = selectedCategory === 'all' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [availableItems, selectedCategory, searchQuery]);

  const getQtyInOrder = (menuItemId: string): number => {
    const found = currentOrder.find((item) => item.menuItemId === menuItemId);
    return found ? found.quantity : 0;
  };

  const subtotal = useMemo(
    () => currentOrder.reduce((acc, item) => acc + item.price * item.quantity, 0),
    [currentOrder]
  );
  const tax = useMemo(
    () => subtotal * (settings.taxRate / 100),
    [subtotal, settings.taxRate]
  );
  const total = subtotal + tax;

  const formattedDate = useMemo(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }, []);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.active),
    [categories]
  );

  const visibleCategories = useMemo(() => {
    if (selectedCategory !== 'all') {
      return activeCategories.filter((c) => c.id === selectedCategory);
    }
    return activeCategories;
  }, [activeCategories, selectedCategory]);

  const formatMoney = (value: number) =>
    `${settings.currencySymbol} ${value.toFixed(2)}`;

  const selectedTableObj = useMemo(
    () => tables.find((t) => t.number === selectedTable) || null,
    [tables, selectedTable]
  );

  const effectiveTable = useMemo(() => {
    if (!selectedTableObj) return null;
    if (selectedTableObj.mergedIntoTableNumber) {
      return (
        tables.find((t) => t.number === selectedTableObj.mergedIntoTableNumber) ||
        selectedTableObj
      );
    }
    return selectedTableObj;
  }, [selectedTableObj, tables]);

  const totalItemsCount = useMemo(
    () => currentOrder.reduce((acc, i) => acc + i.quantity, 0),
    [currentOrder]
  );

  const renderDishCard = (item: MenuItem, isGridMode: boolean) => {
    const qty = getQtyInOrder(item.id);
    return (
      <div
        key={item.id}
        className={`relative flex items-center ${
          isGridMode
            ? 'w-full'
            : 'min-w-[258px] w-[258px] sm:min-w-[290px] sm:w-[290px] shrink-0'
        }`}
      >
        {/* Circular overlapping dish plate */}
        <div className="relative z-10 shrink-0">
          <DishArtwork artworkKey={item.artworkKey} size={88} />
        </div>

        {/* Light card body */}
        <div className="-ml-10 sm:-ml-11 pl-13 sm:pl-14 pr-3.5 sm:pr-4 py-3.5 bg-[#f6f6f6] rounded-2xl flex-1 min-w-0 flex flex-col justify-between min-h-[100px] border border-transparent hover:border-[#e5e5e5] transition-colors">
          <div>
            <h3
              className="text-[13.5px] font-semibold text-[#000000] truncate"
              title={item.name}
            >
              {item.name}
            </h3>
            <p className="text-[13px] font-medium text-[#525252] tabular-nums mt-0.5">
              {formatMoney(item.price)}
            </p>
          </div>

          <div className="flex items-center gap-2.5 mt-2.5">
            <button
              type="button"
              onClick={() => onUpdateQuantity(item, -1)}
              disabled={qty === 0}
              aria-label={`Quitar ${item.name}`}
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
              aria-label={`Agregar ${item.name}`}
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
    <div className="flex-1 flex min-w-0 h-full overflow-hidden relative">
      {/* Center Menu Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5]">
        {/* Top White Header */}
        <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-[#efefef] shrink-0">
          <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight whitespace-nowrap">
            Comandar
          </h1>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {searchOpen && (
              <div className="flex items-center bg-[#f3f3f3] rounded-full px-3.5 sm:px-4 py-2 w-40 sm:w-64 transition-all">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar plato..."
                  autoFocus
                  className="bg-transparent text-[13px] sm:text-[13.5px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none w-full"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-[12px] text-[#777777] hover:text-[#000000] ml-2 shrink-0"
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

        {/* Scrollable Menu Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 pos-scroll-y">
          {/* Categories Section */}
          <section className="bg-[#ffffff] rounded-2xl px-4 sm:px-6 py-4 sm:py-5">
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
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium whitespace-nowrap shrink-0 flex items-center gap-2.5 transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ececec]'
                }`}
              >
                <span>Todos</span>
              </button>
              {activeCategories.map((cat) => {
                const isActive = selectedCategory === cat.id;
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
                    <CategoryIcon category={cat.iconKey} className="w-4 h-4 shrink-0" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Search empty state */}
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
            visibleCategories.map((category) => {
              const itemsInCat = filteredItems.filter(
                (item) => item.category === category.id
              );
              if (itemsInCat.length === 0) return null;

              const isSingleCategoryMode =
                selectedCategory !== 'all' || searchQuery.trim().length > 0;

              return (
                <section
                  key={category.id}
                  className="bg-[#ffffff] rounded-2xl px-4 sm:px-6 py-4 sm:py-5"
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-[16.5px] font-semibold text-[#000000]">
                      {category.label}
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedCategory(
                          selectedCategory === category.id ? 'all' : category.id
                        )
                      }
                      className="text-[13px] font-medium text-[#7a7a7a] hover:text-[#000000] transition-colors"
                    >
                      {selectedCategory === category.id ? 'Volver a todo' : 'Ver todo'}
                    </button>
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

        {/* Mobile Bottom Sticky Order Summary Bar (< lg) */}
        <div className="lg:hidden shrink-0 bg-[#000000] text-[#ffffff] border-t border-[#1c1c1c] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#ffffff] truncate">
              {effectiveTable?.name || `Mesa ${selectedTable}`} · {totalItemsCount}{' '}
              {totalItemsCount === 1 ? 'ítem' : 'ítems'}
            </p>
            <p className="text-[12px] text-[#a3a3a3] tabular-nums truncate">
              Ronda: {formatMoney(total)}
              {effectiveTable && effectiveTable.totalCurrent > 0
                ? ` · Acumulado: ${formatMoney(effectiveTable.totalCurrent + total)}`
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMobileOrderOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[13px] font-semibold hover:bg-[#e9e9e9] transition-colors whitespace-nowrap shrink-0"
          >
            Ver Orden
          </button>
        </div>
      </div>

      {/* Right Column: Orden Actual (#000000) — Desktop fixed + Mobile slide-over */}
      {mobileOrderOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setMobileOrderOpen(false)}
        />
      )}
      <aside
        className={`${
          mobileOrderOpen
            ? 'fixed inset-y-0 right-0 z-50 flex w-full max-w-md shadow-2xl'
            : 'hidden'
        } lg:static lg:flex lg:w-[335px] xl:w-[368px] shrink-0 bg-[#000000] text-[#ffffff] flex-col border-l border-[#1a1a1a]`}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-[#1c1c1c] shrink-0">
          <h2 className="text-[18px] font-semibold text-[#ffffff] tracking-tight">
            Orden Actual
          </h2>
          <div className="flex items-center gap-2">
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
            <button
              type="button"
              onClick={() => setMobileOrderOpen(false)}
              aria-label="Cerrar orden actual"
              className="lg:hidden w-10 h-10 rounded-full bg-[#1c1c1c] text-[#ffffff] hover:bg-[#2d2d2d] flex items-center justify-center transition-colors"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Table, Customer/Waiter & Date Strip */}
        <div className="px-6 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <select
              value={selectedTable}
              onChange={(e) => onSelectTable(Number(e.target.value))}
              aria-label="Seleccionar mesa"
              className="bg-[#000000] text-[#ffffff] text-[17px] font-semibold focus:outline-none cursor-pointer pr-1"
            >
              {ambientes.map((amb) => {
                const ambTables = tables.filter((t) => t.ambienteId === amb.id);
                if (ambTables.length === 0) return null;
                return (
                  <optgroup key={amb.id} label={amb.name} className="bg-[#121212] text-[#a3a3a3]">
                    {ambTables.map((t) => (
                      <option
                        key={t.number}
                        value={t.number}
                        className="bg-[#121212] text-[#ffffff]"
                      >
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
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

        {/* Order Items List */}
        <div className="flex-1 overflow-y-auto px-6 py-2 space-y-3 pos-scroll-dark">
          {currentOrder.length === 0 ? (
            <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-2xl bg-[#121212] border border-[#2d2d2d] flex items-center justify-center text-[#777777] mb-3">
                <IconBroom className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-medium text-[#ffffff]">
                Comanda vacía
              </p>
              <p className="text-[12.5px] text-[#7a7a7a] mt-1 leading-relaxed">
                Pulsa + en cualquier plato de la carta para añadirlo a la mesa seleccionada.
              </p>
            </div>
          ) : (
            currentOrder.map((item) => {
              const isNoteOpen = openNoteForId === item.menuItemId || Boolean(item.note);
              return (
                <div
                  key={item.menuItemId}
                  className="bg-[#121212] rounded-2xl p-4 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-medium text-[#ffffff] leading-snug truncate">
                        {item.name}
                      </h3>
                      <p className="text-[12.5px] text-[#a3a3a3] tabular-nums mt-0.5">
                        {formatMoney(item.price)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenNoteForId((prev) =>
                            prev === item.menuItemId ? null : item.menuItemId
                          )
                        }
                        title="Añadir nota para cocina"
                        aria-label={`Nota para ${item.name}`}
                        className={`p-1.5 rounded-lg transition-colors ${
                          item.note
                            ? 'text-[#ffffff] bg-[#2d2d2d]'
                            : 'text-[#777777] hover:text-[#ffffff] hover:bg-[#1f1f1f]'
                        }`}
                      >
                        <IconNote className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateOrderItemQty(item.menuItemId, -item.quantity)}
                        title="Eliminar plato"
                        aria-label={`Eliminar ${item.name}`}
                        className="p-1.5 rounded-lg text-[#777777] hover:text-[#ffffff] hover:bg-[#1f1f1f] transition-colors"
                      >
                        <IconTrash className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isNoteOpen && (
                    <input
                      type="text"
                      value={item.note || ''}
                      onChange={(e) =>
                        onUpdateOrderItemNote(item.menuItemId, e.target.value)
                      }
                      placeholder="Nota cocina (ej. sin cebolla, poco hecho)"
                      className="mt-2.5 w-full bg-[#1b1b1b] border border-[#2d2d2d] rounded-lg px-2.5 py-1.5 text-[12px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#555555]"
                    />
                  )}

                  <div className="flex items-center justify-between mt-3.5">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onUpdateOrderItemQty(item.menuItemId, -1)}
                        aria-label={`Reducir cantidad de ${item.name}`}
                        className="w-7 h-7 rounded-lg bg-[#2d2d2d] text-[#ffffff] flex items-center justify-center hover:bg-[#3d3d3d] transition-colors"
                      >
                        <IconMinus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center text-[13.5px] font-semibold text-[#ffffff] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateOrderItemQty(item.menuItemId, 1)}
                        aria-label={`Aumentar cantidad de ${item.name}`}
                        className="w-7 h-7 rounded-lg bg-[#2d2d2d] text-[#ffffff] flex items-center justify-center hover:bg-[#3d3d3d] transition-colors"
                      >
                        <IconPlus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="text-[13.5px] font-semibold text-[#ffffff] tabular-nums">
                      {formatMoney(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Summary & Payment Footer */}
        <div className="px-6 pt-3 pb-6 border-t border-[#1c1c1c] shrink-0">
          {effectiveTable && effectiveTable.totalCurrent > 0 && (
            <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-[#121212] border border-[#2d2d2d] flex items-center justify-between text-[12.5px]">
              <span className="text-[#a3a3a3]">
                Consumo previo en {effectiveTable.name}
              </span>
              <span className="font-semibold text-[#ffffff] tabular-nums">
                {formatMoney(effectiveTable.totalCurrent)}
              </span>
            </div>
          )}

          <div className="space-y-2 text-[13px] mb-4">
            <div className="flex items-center justify-between text-[#a3a3a3]">
              <span>Subtotal ronda</span>
              <span className="text-[#ffffff] font-medium tabular-nums">
                {formatMoney(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#a3a3a3]">
              <span>Impuesto ({settings.taxRate}%)</span>
              <span className="text-[#ffffff] font-medium tabular-nums">
                {formatMoney(tax)}
              </span>
            </div>
            <div className="border-t border-[#2d2d2d] pt-2.5 mt-2.5 flex items-center justify-between">
              <span className="text-[15px] font-medium text-[#ffffff]">Total ronda</span>
              <span className="text-[16px] font-semibold text-[#ffffff] tabular-nums">
                {formatMoney(total)}
              </span>
            </div>
          </div>

          {/* Payment Method Pills */}
          <div className="grid grid-cols-3 gap-2.5 mb-4">
            {(['Efectivo', 'Tarjeta', 'Billetera'] as PaymentMethod[]).map((method) => {
              const active = paymentMethod === method;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => onSelectPaymentMethod(method)}
                  className={`py-2.5 px-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#ffffff] text-[#000000] font-semibold'
                      : 'bg-[#2d2d2d] text-[#ffffff] hover:bg-[#3a3a3a]'
                  }`}
                >
                  {method}
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onPlaceOrder();
                setMobileOrderOpen(false);
              }}
              disabled={currentOrder.length === 0}
              className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14.5px] hover:bg-[#e9e9e9] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Enviar a Cocina
            </button>

            {effectiveTable &&
              (effectiveTable.totalCurrent > 0 || currentOrder.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOrderOpen(false);
                    onOpenChargeModal(effectiveTable.number);
                  }}
                  className="w-full py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] font-medium text-[13.5px] hover:bg-[#3a3a3a] transition-colors"
                >
                  Cobrar Mesa ({formatMoney(effectiveTable.totalCurrent + total)})
                </button>
              )}
          </div>
        </div>
      </aside>
    </div>
  );
};
