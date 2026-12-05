import React, { useState } from 'react';
import {
  Ambiente,
  CategoryIconKey,
  CategoryInfo,
  MenuItem,
  RestaurantSettings,
  TableInfo,
} from '../types/pos';
import { DishArtwork } from './DishArtwork';
import {
  CategoryIcon,
  IconCheck,
  IconPlus,
  IconTable,
  IconTrash,
} from './icons/PosIcons';

interface AjustesViewProps {
  settings: RestaurantSettings;
  categories: CategoryInfo[];
  ambientes: Ambiente[];
  menuItems: MenuItem[];
  tables: TableInfo[];
  onSaveSettings: (next: RestaurantSettings) => void;
  onAddCategory: (label: string, iconKey: CategoryIconKey) => void;
  onUpdateCategory: (id: string, patch: Partial<CategoryInfo>) => void;
  onDeleteCategory: (id: string) => void;
  onToggleMenuItemAvailability: (id: string) => void;
  onUpdateMenuItemPrice: (id: string, nextPrice: number) => void;
  onAddMenuItem: (item: MenuItem) => void;
  onAddAmbiente: (name: string, description: string) => void;
  onUpdateAmbiente: (id: string, patch: Partial<Ambiente>) => void;
  onDeleteAmbiente: (id: string) => void;
  onAddTable: (ambienteId: string, capacity: number, customName?: string) => void;
  onUpdateTableConfig: (tableNumber: number, patch: Partial<TableInfo>) => void;
  onDeleteTable: (tableNumber: number) => void;
  onResetDemoData: () => void;
}

type SettingsTab = 'general' | 'categorias' | 'carta' | 'mesas' | 'cocina';

const ICON_OPTIONS: { key: CategoryIconKey; label: string }[] = [
  { key: 'sopas', label: 'Sopas' },
  { key: 'ensaladas', label: 'Ensaladas' },
  { key: 'pastas', label: 'Pastas' },
  { key: 'panaderia', label: 'Panadería' },
  { key: 'bebidas', label: 'Bebidas' },
  { key: 'postres', label: 'Postres' },
  { key: 'parrilla', label: 'Parrilla' },
  { key: 'mariscos', label: 'Mariscos' },
  { key: 'especial', label: 'Especial' },
];

export const AjustesView: React.FC<AjustesViewProps> = ({
  settings,
  categories,
  ambientes,
  menuItems,
  tables,
  onSaveSettings,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onToggleMenuItemAvailability,
  onUpdateMenuItemPrice,
  onAddMenuItem,
  onAddAmbiente,
  onUpdateAmbiente,
  onDeleteAmbiente,
  onAddTable,
  onUpdateTableConfig,
  onDeleteTable,
  onResetDemoData,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [formState, setFormState] = useState<RestaurantSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  // Category creation state
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState<CategoryIconKey>('especial');

  // Add dish form state
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('6.50');
  const [newCategory, setNewCategory] = useState<string>(
    categories[0]?.id ?? 'sopas'
  );
  const [newDescription, setNewDescription] = useState('');

  // Ambiente & table creation state
  const [newAmbName, setNewAmbName] = useState('');
  const [newAmbDesc, setNewAmbDesc] = useState('');
  const [tableAmbienteId, setTableAmbienteId] = useState<string>(
    ambientes[0]?.id ?? ''
  );
  const [tableCapacity, setTableCapacity] = useState<number>(4);
  const [tableCustomName, setTableCustomName] = useState<string>('');

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onSaveSettings(formState);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) return;
    onAddCategory(trimmed, catIcon);
    setCatName('');
    setCatIcon('especial');
  };

  const handleCreateDish = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    const parsedPrice = parseFloat(newPrice);
    if (!trimmed || Number.isNaN(parsedPrice) || parsedPrice <= 0) return;

    const artworkByCategory: Record<string, string> = {
      sopas: 'tomato-cream',
      ensaladas: 'mediterranean',
      pastas: 'pesto',
      panaderia: 'focaccia',
      bebidas: 'lemonade',
      postres: 'cheesecake',
    };

    const newItem: MenuItem = {
      id: `custom-${Date.now()}`,
      name: trimmed,
      description: newDescription.trim() || 'Preparación de la casa.',
      price: parsedPrice,
      category: newCategory,
      artworkKey: artworkByCategory[newCategory] || 'mediterranean',
      available: true,
      prepMinutes: 10,
    };

    onAddMenuItem(newItem);
    setNewName('');
    setNewDescription('');
    setNewPrice('6.50');
  };

  const handleCreateAmbiente = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAmbName.trim();
    if (!trimmed) return;
    onAddAmbiente(trimmed, newAmbDesc.trim() || 'Zona de servicio en salón.');
    setNewAmbName('');
    setNewAmbDesc('');
  };

  const handleCreateTable = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmb = tableAmbienteId || ambientes[0]?.id;
    if (!targetAmb) return;
    onAddTable(targetAmb, tableCapacity, tableCustomName.trim() || undefined);
    setTableCustomName('');
  };

  const getCategoryLabel = (catId: string) =>
    categories.find((c) => c.id === catId)?.label || catId;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5] h-full overflow-hidden">
      {/* Top White Header */}
      <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#efefef] shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight">
              Ajustes
            </h1>
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-[12.5px] sm:text-[13px] font-medium text-[#000000]">
                <IconCheck className="w-4 h-4" />
                <span>Guardado</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleSave()}
            className="lg:hidden px-3.5 py-2 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] font-semibold hover:bg-[#2d2d2d] transition-colors whitespace-nowrap shrink-0"
          >
            Guardar
          </button>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pos-scroll-x max-w-full pb-0.5 lg:pb-0">
          <div className="flex items-center gap-1 bg-[#f3f3f3] p-1 rounded-xl shrink-0">
            {(
              [
                { id: 'general', label: 'General' },
                { id: 'categorias', label: 'Categorías' },
                { id: 'carta', label: 'Carta y Precios' },
                { id: 'mesas', label: 'Mesas y Ambientes' },
                { id: 'cocina', label: 'Cocina e Impresión' },
              ] as { id: SettingsTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleSave()}
            className="hidden lg:inline-flex px-4 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors whitespace-nowrap shrink-0"
          >
            Guardar Cambios
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 pos-scroll-y">
        {activeTab === 'general' && (
          <form
            onSubmit={handleSave}
            className="max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-5"
          >
            <div className="bg-[#ffffff] rounded-2xl p-6 space-y-4">
              <h2 className="text-[16px] font-semibold text-[#000000]">
                Datos del Restaurante
              </h2>

              <div>
                <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                  Nombre comercial
                </label>
                <input
                  type="text"
                  value={formState.businessName}
                  onChange={(e) =>
                    setFormState({ ...formState, businessName: e.target.value })
                  }
                  className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                  Razón social
                </label>
                <input
                  type="text"
                  value={formState.legalName}
                  onChange={(e) =>
                    setFormState({ ...formState, legalName: e.target.value })
                  }
                  className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                  RUC / Identificación fiscal
                </label>
                <input
                  type="text"
                  value={formState.taxId}
                  onChange={(e) =>
                    setFormState({ ...formState, taxId: e.target.value })
                  }
                  className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                  Dirección del local
                </label>
                <input
                  type="text"
                  value={formState.address}
                  onChange={(e) =>
                    setFormState({ ...formState, address: e.target.value })
                  }
                  className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                />
              </div>
            </div>

            <div className="bg-[#ffffff] rounded-2xl p-6 space-y-4">
              <h2 className="text-[16px] font-semibold text-[#000000]">
                Facturación y Operación
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                    Moneda
                  </label>
                  <select
                    value={formState.currencySymbol}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        currencySymbol: e.target.value,
                      })
                    }
                    className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  >
                    <option value="S/">Sol Peruano (S/)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                    Impuesto (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={formState.taxRate}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        taxRate: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                  Mesero predeterminado
                </label>
                <input
                  type="text"
                  value={formState.defaultWaiter}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      defaultWaiter: e.target.value,
                    })
                  }
                  className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                  Teléfono de contacto
                </label>
                <input
                  type="text"
                  value={formState.phone}
                  onChange={(e) =>
                    setFormState({ ...formState, phone: e.target.value })
                  }
                  className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                />
              </div>
            </div>
          </form>
        )}

        {/* Categorías Management Tab */}
        {activeTab === 'categorias' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleCreateCategory}
              className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 space-y-4 h-fit"
            >
              <h2 className="text-[16.5px] font-semibold">
                Nueva Categoría
              </h2>
              <p className="text-[12.5px] text-[#a3a3a3]">
                Las categorías activas se muestran automáticamente en Comandar.
              </p>

              <div>
                <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                  Nombre de la categoría
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Ej. Parrilla, Entradas, Vinos"
                  className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
                />
              </div>

              <div>
                <label className="block text-[12px] text-[#a3a3a3] mb-2">
                  Icono SVG
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ICON_OPTIONS.map((opt) => {
                    const selected = catIcon === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setCatIcon(opt.key)}
                        className={`p-2.5 rounded-xl flex flex-col items-center gap-1 text-[11.5px] transition-colors ${
                          selected
                            ? 'bg-[#ffffff] text-[#000000] font-semibold'
                            : 'bg-[#121212] text-[#a3a3a3] hover:text-[#ffffff] border border-[#222222]'
                        }`}
                      >
                        <CategoryIcon category={opt.key} className="w-4 h-4" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#ffffff] text-[#000000] text-[13.5px] font-semibold hover:bg-[#eaeaea] transition-colors flex items-center justify-center gap-2"
              >
                <IconPlus className="w-4 h-4" />
                <span>Crear Categoría</span>
              </button>
            </form>

            <div className="lg:col-span-2 bg-[#ffffff] rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[16.5px] font-semibold text-[#000000]">
                  Categorías de la Carta ({categories.length})
                </h2>
              </div>

              <div className="divide-y divide-[#f2f2f2]">
                {categories.map((cat) => {
                  const dishCount = menuItems.filter(
                    (m) => m.category === cat.id
                  ).length;
                  return (
                    <div
                      key={cat.id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-10 h-10 rounded-full bg-[#f5f5f5] text-[#000000] flex items-center justify-center shrink-0">
                          <CategoryIcon category={cat.iconKey} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <input
                            type="text"
                            value={cat.label}
                            onChange={(e) =>
                              onUpdateCategory(cat.id, { label: e.target.value })
                            }
                            aria-label={`Nombre de categoría ${cat.label}`}
                            className="text-[14.5px] font-semibold text-[#000000] bg-transparent border-b border-transparent focus:border-[#000000] focus:outline-none w-full max-w-[220px]"
                          />
                          <p className="text-[12px] text-[#7a7a7a] tabular-nums">
                            {dishCount} {dishCount === 1 ? 'plato asignado' : 'platos asignados'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <select
                          value={cat.iconKey}
                          onChange={(e) =>
                            onUpdateCategory(cat.id, {
                              iconKey: e.target.value as CategoryIconKey,
                            })
                          }
                          aria-label={`Icono de ${cat.label}`}
                          className="bg-[#f6f6f6] rounded-xl px-3 py-1.5 text-[12.5px] text-[#000000] focus:outline-none"
                        >
                          {ICON_OPTIONS.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCategory(cat.id, { active: !cat.active })
                          }
                          className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium transition-colors ${
                            cat.active
                              ? 'bg-[#000000] text-[#ffffff]'
                              : 'bg-[#f3f3f3] text-[#777777]'
                          }`}
                        >
                          {cat.active ? 'Visible' : 'Oculta'}
                        </button>

                        <button
                          type="button"
                          disabled={dishCount > 0}
                          onClick={() => onDeleteCategory(cat.id)}
                          title={
                            dishCount > 0
                              ? 'No se puede eliminar una categoría con platos'
                              : 'Eliminar categoría'
                          }
                          aria-label={`Eliminar categoría ${cat.label}`}
                          className="p-2 rounded-xl bg-[#f6f6f6] text-[#666666] hover:bg-[#000000] hover:text-[#ffffff] transition-colors disabled:opacity-30 disabled:hover:bg-[#f6f6f6] disabled:hover:text-[#666666]"
                        >
                          <IconTrash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'carta' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Add New Dish Card */}
            <form
              onSubmit={handleCreateDish}
              className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 space-y-4 h-fit"
            >
              <h2 className="text-[16.5px] font-semibold">
                Añadir Plato a la Carta
              </h2>

              <div>
                <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                  Nombre del plato
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Lasaña de la casa"
                  className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                    Categoría
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3 py-2.5 text-[13.5px] text-[#ffffff] focus:outline-none focus:border-[#ffffff]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                    Precio ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#ffffff] tabular-nums focus:outline-none focus:border-[#ffffff]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                  Descripción corta
                </label>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Ingredientes principales..."
                  className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#ffffff] text-[#000000] text-[13.5px] font-semibold hover:bg-[#eaeaea] transition-colors flex items-center justify-center gap-2"
              >
                <IconPlus className="w-4 h-4" />
                <span>Agregar Plato</span>
              </button>
            </form>

            {/* Menu List */}
            <div className="lg:col-span-2 bg-[#ffffff] rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[16.5px] font-semibold text-[#000000]">
                  Catálogo Activo ({menuItems.length} platos)
                </h2>
              </div>

              <div className="divide-y divide-[#f2f2f2]">
                {menuItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <DishArtwork artworkKey={item.artworkKey} size={44} />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#000000] truncate">
                          {item.name}
                        </p>
                        <p className="text-[12px] text-[#7a7a7a]">
                          {getCategoryLabel(item.category)} · {item.prepMinutes} min
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center bg-[#f6f6f6] rounded-xl px-3 py-1.5">
                        <span className="text-[13px] text-[#666666] mr-1">
                          {settings.currencySymbol}
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          value={item.price}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val) && val > 0) {
                              onUpdateMenuItemPrice(item.id, val);
                            }
                          }}
                          aria-label={`Precio de ${item.name}`}
                          className="w-14 bg-transparent text-[13.5px] font-semibold text-[#000000] tabular-nums focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleMenuItemAvailability(item.id)}
                        className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium transition-colors ${
                          item.available
                            ? 'bg-[#000000] text-[#ffffff]'
                            : 'bg-[#f3f3f3] text-[#777777]'
                        }`}
                      >
                        {item.available ? 'Disponible' : 'Pausado'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mesas y Ambientes Tab */}
        {activeTab === 'mesas' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Create Ambiente */}
              <form
                onSubmit={handleCreateAmbiente}
                className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-[16.5px] font-semibold">
                    Añadir Ambiente
                  </h2>
                  <p className="text-[12.5px] text-[#a3a3a3] mt-0.5">
                    Define zonas como Terraza, Salón Principal, Barra o Privado para visualizarlas en el módulo Salón.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                      Nombre del ambiente
                    </label>
                    <input
                      type="text"
                      required
                      value={newAmbName}
                      onChange={(e) => setNewAmbName(e.target.value)}
                      placeholder="Ej. Jardín Interior"
                      className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                      Descripción
                    </label>
                    <input
                      type="text"
                      value={newAmbDesc}
                      onChange={(e) => setNewAmbDesc(e.target.value)}
                      placeholder="Mesas junto al patio..."
                      className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[13px] font-semibold hover:bg-[#e5e5e5] transition-colors inline-flex items-center gap-2"
                >
                  <IconPlus className="w-4 h-4" />
                  <span>Crear Ambiente</span>
                </button>
              </form>

              {/* Create Mesa */}
              <form
                onSubmit={handleCreateTable}
                className="bg-[#ffffff] rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-[16.5px] font-semibold text-[#000000]">
                    Añadir Mesa a un Ambiente
                  </h2>
                  <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                    Asigna la nueva mesa directamente a una zona del salón y define su capacidad.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#666666] mb-1.5">
                      Ambiente
                    </label>
                    <select
                      value={tableAmbienteId}
                      onChange={(e) => setTableAmbienteId(e.target.value)}
                      className="w-full bg-[#f6f6f6] rounded-xl px-3 py-2.5 text-[13.5px] text-[#000000] focus:outline-none"
                    >
                      {ambientes.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#666666] mb-1.5">
                      Capacidad (pax)
                    </label>
                    <select
                      value={tableCapacity}
                      onChange={(e) => setTableCapacity(Number(e.target.value))}
                      className="w-full bg-[#f6f6f6] rounded-xl px-3 py-2.5 text-[13.5px] text-[#000000] tabular-nums focus:outline-none"
                    >
                      {[2, 4, 6, 8, 10, 12].map((cap) => (
                        <option key={cap} value={cap}>
                          {cap} personas
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#666666] mb-1.5">
                      Nombre (opcional)
                    </label>
                    <input
                      type="text"
                      value={tableCustomName}
                      onChange={(e) => setTableCustomName(e.target.value)}
                      placeholder={`Mesa ${tables.length + 1}`}
                      className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors inline-flex items-center gap-2"
                >
                  <IconPlus className="w-4 h-4" />
                  <span>Añadir Mesa</span>
                </button>
              </form>
            </div>

            {/* Existing Ambientes and their Tables */}
            <div className="space-y-4">
              {ambientes.map((amb) => {
                const ambTables = tables.filter((t) => t.ambienteId === amb.id);
                return (
                  <section key={amb.id} className="bg-[#ffffff] rounded-2xl p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#f0f0f0]">
                      <div className="flex-1 min-w-[200px]">
                        <input
                          type="text"
                          value={amb.name}
                          onChange={(e) =>
                            onUpdateAmbiente(amb.id, { name: e.target.value })
                          }
                          aria-label={`Nombre del ambiente ${amb.name}`}
                          className="text-[16px] font-semibold text-[#000000] bg-transparent border-b border-transparent focus:border-[#000000] focus:outline-none"
                        />
                        <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                          {amb.description} · {ambTables.length}{' '}
                          {ambTables.length === 1 ? 'mesa' : 'mesas'}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={ambTables.length > 0 || ambientes.length <= 1}
                        onClick={() => onDeleteAmbiente(amb.id)}
                        title={
                          ambTables.length > 0
                            ? 'Mueve o libera las mesas antes de eliminar el ambiente'
                            : 'Eliminar ambiente'
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-[#f6f6f6] text-[#666666] text-[12.5px] font-medium hover:bg-[#000000] hover:text-[#ffffff] transition-colors disabled:opacity-30 disabled:hover:bg-[#f6f6f6] disabled:hover:text-[#666666]"
                      >
                        Eliminar ambiente
                      </button>
                    </div>

                    {ambTables.length === 0 ? (
                      <p className="text-[13px] text-[#7a7a7a] py-2">
                        Aún no hay mesas asignadas a este ambiente.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {ambTables.map((t) => (
                          <div
                            key={t.number}
                            className="bg-[#f6f6f6] rounded-2xl p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[14.5px] font-semibold text-[#000000]">
                                {t.name}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <IconTable className="w-4 h-4 text-[#666666]" />
                                <button
                                  type="button"
                                  disabled={t.status !== 'libre'}
                                  onClick={() => onDeleteTable(t.number)}
                                  title={
                                    t.status !== 'libre'
                                      ? 'Solo puedes eliminar mesas disponibles'
                                      : 'Eliminar mesa'
                                  }
                                  className="p-1 rounded-lg text-[#777777] hover:text-[#000000] disabled:opacity-25"
                                >
                                  <IconTrash className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[12px]">
                              <select
                                value={t.ambienteId}
                                onChange={(e) =>
                                  onUpdateTableConfig(t.number, {
                                    ambienteId: e.target.value,
                                  })
                                }
                                aria-label={`Ambiente de ${t.name}`}
                                className="bg-[#ffffff] rounded-lg px-2 py-1.5 text-[#000000] focus:outline-none"
                              >
                                {ambientes.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.name}
                                  </option>
                                ))}
                              </select>

                              <select
                                value={t.capacity}
                                onChange={(e) =>
                                  onUpdateTableConfig(t.number, {
                                    capacity: Number(e.target.value),
                                  })
                                }
                                aria-label={`Capacidad de ${t.name}`}
                                className="bg-[#ffffff] rounded-lg px-2 py-1.5 text-[#000000] tabular-nums focus:outline-none"
                              >
                                {[2, 4, 6, 8, 10, 12].map((cap) => (
                                  <option key={cap} value={cap}>
                                    {cap} pax
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'cocina' && (
          <div className="max-w-2xl space-y-5">
            <div className="bg-[#ffffff] rounded-2xl p-6 space-y-4">
              <h2 className="text-[16.5px] font-semibold text-[#000000]">
                Preferencias de Cocina e Impresión
              </h2>

              <label className="flex items-center justify-between p-4 rounded-xl bg-[#f6f6f6] cursor-pointer">
                <div>
                  <p className="text-[14px] font-medium text-[#000000]">
                    Impresión automática de ticket al enviar orden
                  </p>
                  <p className="text-[12.5px] text-[#666666]">
                    Genera el comprobante térmico al confirmar en Comandar
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formState.autoPrintReceipt}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      autoPrintReceipt: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-[#000000]"
                />
              </label>

              <label className="flex items-center justify-between p-4 rounded-xl bg-[#f6f6f6] cursor-pointer">
                <div>
                  <p className="text-[14px] font-medium text-[#000000]">
                    Aviso sonoro en pantalla de Cocina
                  </p>
                  <p className="text-[12.5px] text-[#666666]">
                    Emite un tono discreto cuando entra una comanda nueva
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formState.kitchenSoundAlert}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      kitchenSoundAlert: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-[#000000]"
                />
              </label>
            </div>

            <div className="bg-[#ffffff] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#000000]">
                  Restablecer datos de demostración
                </h3>
                <p className="text-[12.5px] text-[#666666] mt-0.5">
                  Vuelve al estado inicial de comandas, caja, ambientes, reservas y catálogo.
                </p>
              </div>
              <button
                type="button"
                onClick={onResetDemoData}
                className="px-4 py-2.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-semibold hover:bg-[#000000] hover:text-[#ffffff] transition-colors shrink-0 self-start sm:self-auto"
              >
                Restablecer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
