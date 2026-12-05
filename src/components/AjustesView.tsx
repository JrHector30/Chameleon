import React, { useState } from 'react';
import type { ApiCategoria } from '../types/api';
import { MenuItem, RestaurantSettings, TableInfo } from '../types/pos';
import { imprimirTicketPrueba } from '../lib/print-ticket';
import {
  ambienteIdDeMesa,
  capacidadDeMesa,
  mutarAmbientes,
  nombreDeMesa,
  useAmbientes,
} from '../lib/ambientes';
import { DishImage } from './DishImage';
import { PlatoEditorModal } from './PlatoEditorModal';
import { AnimatedSelect } from './ui/AnimatedSelect';
import { IconCheck, IconPlus, IconTable, IconTrash } from './icons/PosIcons';

interface AjustesViewProps {
  settings: RestaurantSettings;
  menuItems: MenuItem[];
  categorias: ApiCategoria[];
  tables: TableInfo[];
  online: boolean;
  socketConnected: boolean;
  syncPending: number;
  syncFailed: number;
  syncing: boolean;
  lastSyncAt: number | null;
  onRetrySync: () => void;
  onDownloadData: () => void;
  onClearLocal: () => void;
  onSaveSettings: (next: RestaurantSettings) => void;
  onToggleMenuItemAvailability: (id: string) => void;
  onUpdateMenuItemPrice: (id: string, nextPrice: number) => void;
  onAddMenuItem: (item: {
    nombre: string;
    precio: number;
    categoriaId: string;
    areaDestino: 'COCINA' | 'BAR';
  }) => Promise<string | null>;
  onUpdateMenuItem: (
    id: string,
    payload: Partial<{
      nombre: string;
      precio: number | string;
      categoriaId: string;
      areaDestino: 'COCINA' | 'BAR';
      disponible: boolean;
    }>,
  ) => Promise<void>;
  onUploadMenuItemImage: (
    id: string,
    file: File,
  ) => Promise<{
    imagenUrl: string | null;
    modo: string;
    advertencia: string | null;
    bytes: number;
  }>;
  onDeleteMenuItemImage: (id: string) => Promise<void>;
  onAddTable: (ambienteId: string, capacidad: number) => Promise<number | null>;
  onDeleteTable: (numero: number) => Promise<void>;
  onResetDemoData: () => void;
  onCreateCategoria: (nombre: string) => void;
  onUpdateCategoria: (id: string, nombre: string) => void;
  onDeleteCategoria: (id: string) => void;
}

type SettingsTab =
  | 'general'
  | 'carta'
  | 'categorias'
  | 'mesas'
  | 'cocina'
  | 'terminal';

export const AjustesView: React.FC<AjustesViewProps> = ({
  settings,
  menuItems,
  categorias,
  tables,
  online,
  socketConnected,
  syncPending,
  syncFailed,
  syncing,
  lastSyncAt,
  onRetrySync,
  onDownloadData,
  onClearLocal,
  onSaveSettings,
  onToggleMenuItemAvailability,
  onUpdateMenuItemPrice,
  onAddMenuItem,
  onUpdateMenuItem,
  onUploadMenuItemImage,
  onDeleteMenuItemImage,
  onAddTable,
  onDeleteTable,
  onResetDemoData,
  onCreateCategoria,
  onUpdateCategoria,
  onDeleteCategoria,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [formState, setFormState] = useState<RestaurantSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  // Add dish form state
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('6.50');
  const [newCategory, setNewCategory] = useState('');
  const [newArea, setNewArea] = useState<'COCINA' | 'BAR'>('COCINA');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newImage, setNewImage] = useState<File | null>(null);
  const [newImagePreview, setNewImagePreview] = useState<string | null>(null);
  const [creatingDish, setCreatingDish] = useState(false);
  const [dishFeedback, setDishFeedback] = useState<{
    tipo: 'ok' | 'warn' | 'error';
    texto: string;
  } | null>(null);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const newImageInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!newImage) {
      setNewImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(newImage);
    setNewImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [newImage]);

  // Ambientes y mesas (configuración local de la terminal).
  const ambientesState = useAmbientes();
  const [newAmbName, setNewAmbName] = useState('');
  const [newAmbDesc, setNewAmbDesc] = useState('');
  const [tableAmbienteId, setTableAmbienteId] = useState('');
  const [tableCapacity, setTableCapacity] = useState(4);
  const [tableCustomName, setTableCustomName] = useState('');
  const [creatingTable, setCreatingTable] = useState(false);

  const handleCreateAmbiente = (event: React.FormEvent) => {
    event.preventDefault();
    const nombre = newAmbName.trim();
    if (!nombre) return;
    const id = `ambiente-${crypto.randomUUID()}`;
    mutarAmbientes((previo) => ({
      ...previo,
      ambientes: [
        ...previo.ambientes,
        {
          id,
          nombre,
          descripcion: newAmbDesc.trim() || 'Zona de servicio del salón.',
        },
      ],
    }));
    setNewAmbName('');
    setNewAmbDesc('');
    setTableAmbienteId(id);
  };

  const handleDeleteAmbiente = (ambienteId: string) => {
    const siguiente = mutarAmbientes((previo) => ({
      ...previo,
      ambientes: previo.ambientes.filter((item) => item.id !== ambienteId),
    }));
    if (tableAmbienteId === ambienteId) {
      setTableAmbienteId(siguiente.ambientes[0]?.id ?? '');
    }
  };

  const handleCreateTable = async (event: React.FormEvent) => {
    event.preventDefault();
    const ambienteId =
      tableAmbienteId || ambientesState.ambientes[0]?.id;
    if (!ambienteId || creatingTable) return;
    setCreatingTable(true);
    try {
      const numero = await onAddTable(ambienteId, tableCapacity);
      if (numero) {
        const nombre = tableCustomName.trim();
        if (nombre) {
          mutarAmbientes((previo) => ({
            ...previo,
            nombres: { ...previo.nombres, [String(numero)]: nombre },
          }));
        }
        setTableCustomName('');
      }
    } finally {
      setCreatingTable(false);
    }
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onSaveSettings(formState);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const handleCreateDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingDish) return;
    const trimmed = newName.trim();
    const parsedPrice = parseFloat(newPrice);
    const categoriaId = newCategory || categorias[0]?.id;
    if (!trimmed || Number.isNaN(parsedPrice) || parsedPrice <= 0 || !categoriaId) {
      return;
    }

    setCreatingDish(true);
    setDishFeedback(null);
    const id = await onAddMenuItem({
      nombre: trimmed,
      precio: parsedPrice,
      categoriaId,
      areaDestino: newArea,
    });

    if (!id) {
      setCreatingDish(false);
      setDishFeedback({
        tipo: 'error',
        texto: 'No se pudo crear el plato. Revisa los datos e inténtalo de nuevo.',
      });
      return;
    }

    setNewName('');
    setNewPrice('6.50');

    if (newImage) {
      setDishFeedback({
        tipo: 'warn',
        texto: 'Plato creado. Generando vista cenital y optimizando la foto…',
      });
      try {
        const resultado = await onUploadMenuItemImage(id, newImage);
        setDishFeedback({
          tipo: resultado.advertencia ? 'warn' : 'ok',
          texto:
            resultado.advertencia ??
            'Plato creado con su foto procesada en WebP.',
        });
      } catch (error) {
        setDishFeedback({
          tipo: 'warn',
          texto:
            'El plato se creó, pero la foto falló: ' +
            (error instanceof Error ? error.message : 'error desconocido') +
            '. Puedes añadirla desde “Editar”.',
        });
      }
      setNewImage(null);
      if (newImageInputRef.current) newImageInputRef.current.value = '';
    } else {
      setDishFeedback({ tipo: 'ok', texto: 'Plato creado correctamente.' });
    }

    setCreatingDish(false);
  };

  const handleCreateCategoria = (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = newCategoryName.trim();
    if (nombre.length < 2) return;
    onCreateCategoria(nombre);
    setNewCategoryName('');
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5] h-full overflow-hidden">
      {/* Top White Header */}
      <header className="bg-[#ffffff] px-7 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#efefef] shrink-0">
        <div className="flex items-center gap-4">
          <h1 className="text-[20px] font-semibold text-[#000000] tracking-tight">
            Ajustes
          </h1>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#000000]">
              <IconCheck className="w-4 h-4" />
              <span>Cambios guardados</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-[#f3f3f3] p-1 rounded-xl">
            {(
              [
                { id: 'general', label: 'General' },
                { id: 'carta', label: 'Carta y Precios' },
                { id: 'categorias', label: 'Categorías' },
                { id: 'mesas', label: 'Mesas' },
                { id: 'cocina', label: 'Cocina e Impresión' },
                { id: 'terminal', label: 'Terminal' },
              ] as { id: SettingsTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors ${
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
            className="px-4 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors whitespace-nowrap shrink-0"
          >
            Guardar Cambios
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5 pos-scroll-y">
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
                  Identificación fiscal (NIF / RFC)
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                    Moneda
                  </label>
                  <AnimatedSelect
                    value={formState.currencySymbol}
                    onChange={(currencySymbol) =>
                      setFormState({ ...formState, currencySymbol })
                    }
                    ariaLabel="Moneda"
                    options={[
                      { value: '$', label: 'Dólar / Peso ($)' },
                      { value: '€', label: 'Euro (€)' },
                      { value: 'S/', label: 'Sol (S/)' },
                    ]}
                  />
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
                  <AnimatedSelect
                    value={newCategory || categorias[0]?.id || ''}
                    onChange={setNewCategory}
                    ariaLabel="Categoría del plato"
                    placeholder="Crea una categoría primero"
                    tone="dark"
                    options={categorias.map((c) => ({
                      value: c.id,
                      label: c.nombre,
                    }))}
                  />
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
                  Área de preparación
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['COCINA', 'BAR'] as const).map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() => setNewArea(area)}
                      className={`py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                        newArea === area
                          ? 'bg-[#ffffff] text-[#000000]'
                          : 'bg-[#121212] text-[#a3a3a3] border border-[#2d2d2d]'
                      }`}
                    >
                      {area === 'COCINA' ? 'Cocina' : 'Bar'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                  Foto del plato (opcional)
                </label>
                <input
                  ref={newImageInputRef}
                  type="file"
                  accept="image/*,.heic,.heif"
                  onChange={(e) => setNewImage(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => newImageInputRef.current?.click()}
                  className="w-full flex items-center gap-3 bg-[#121212] border border-[#2d2d2d] rounded-xl px-3 py-2.5 text-left hover:border-[#555555] transition-colors"
                >
                  <span className="w-11 h-11 rounded-full overflow-hidden bg-[#1f1f1f] flex items-center justify-center shrink-0">
                    {newImagePreview ? (
                      <img
                        src={newImagePreview}
                        alt="Vista previa"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <IconPlus className="w-4 h-4 text-[#a3a3a3]" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-medium text-[#ffffff] truncate">
                      {newImage ? newImage.name : 'Seleccionar imagen'}
                    </span>
                    <span className="block text-[11px] text-[#777777]">
                      Se recorta en círculo y se guarda en WebP
                    </span>
                  </span>
                </button>
              </div>

              {dishFeedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-[11.5px] leading-relaxed ${
                    dishFeedback.tipo === 'ok'
                      ? 'bg-[#14251a] text-[#9ad9ab]'
                      : dishFeedback.tipo === 'warn'
                        ? 'bg-[#2a2213] text-[#e5c07b]'
                        : 'bg-[#2a1414] text-[#f3a3a3]'
                  }`}
                >
                  {dishFeedback.texto}
                </div>
              )}

              <button
                type="submit"
                disabled={categorias.length === 0 || creatingDish}
                className="w-full py-3 rounded-xl bg-[#ffffff] text-[#000000] text-[13.5px] font-semibold hover:bg-[#eaeaea] transition-colors flex items-center justify-center gap-2 disabled:opacity-40"
              >
                {creatingDish ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-[#000000]/25 border-t-[#000000] animate-spin" />
                    <span>Procesando…</span>
                  </>
                ) : (
                  <>
                    <IconPlus className="w-4 h-4" />
                    <span>Agregar Plato</span>
                  </>
                )}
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
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <DishImage
                        imagenUrl={item.imagenUrl}
                        artworkKey={item.artworkKey}
                        size={44}
                        alt={item.name}
                      />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#000000] truncate">
                          {item.name}
                        </p>
                        <p className="text-[12px] text-[#7a7a7a]">
                          {item.category} · {item.prepMinutes} min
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
                        onClick={() => setEditingItem(item)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[12.5px] font-medium hover:bg-[#e6e6e6] transition-colors"
                      >
                        Editar
                      </button>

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

        {activeTab === 'categorias' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleCreateCategoria}
              className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 space-y-4 h-fit"
            >
              <div>
                <h2 className="text-[16.5px] font-semibold">Nueva Categoría</h2>
                <p className="text-[12px] text-[#a3a3a3] mt-1 leading-relaxed">
                  Agrupa platos en la carta. Después podrás asignarlos al crear o editar un plato.
                </p>
              </div>

              <div>
                <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                  Nombre de la categoría
                </label>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Ej. Carnes, Guarniciones, Vinos"
                  className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
                />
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
                  Categorías ({categorias.length})
                </h2>
                <span className="text-[12px] text-[#7a7a7a]">
                  {menuItems.length} platos en total
                </span>
              </div>

              {categorias.length === 0 ? (
                <div className="rounded-2xl bg-[#f7f7f7] px-4 py-10 text-center">
                  <p className="text-[14px] font-semibold text-[#000000]">
                    Aún no hay categorías
                  </p>
                  <p className="text-[12.5px] text-[#7a7a7a] mt-1">
                    Crea la primera para poder añadir platos a la carta.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#f2f2f2]">
                  {categorias.map((categoria) => (
                    <div
                      key={categoria.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[#f3f3f3] text-[#000000] flex items-center justify-center text-[12px] font-semibold tabular-nums shrink-0">
                          {categoria.orden}
                        </span>
                        <div className="min-w-0">
                          <input
                            type="text"
                            defaultValue={categoria.nombre}
                            aria-label={`Nombre de ${categoria.nombre}`}
                            onBlur={(e) => {
                              const nombre = e.target.value.trim();
                              if (nombre.length >= 2 && nombre !== categoria.nombre) {
                                onUpdateCategoria(categoria.id, nombre);
                              } else {
                                e.target.value = categoria.nombre;
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            className="bg-transparent text-[14px] font-semibold text-[#000000] rounded-lg px-1.5 py-0.5 -ml-1.5 focus:outline-none focus:bg-[#f6f6f6] w-full max-w-[260px]"
                          />
                          <p className="text-[12px] text-[#7a7a7a] mt-0.5">
                            {categoria._count?.platos ?? 0} plato
                            {(categoria._count?.platos ?? 0) === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `¿Eliminar la categoría "${categoria.nombre}"? Solo es posible si no tiene platos.`,
                            )
                          ) {
                            onDeleteCategoria(categoria.id);
                          }
                        }}
                        aria-label={`Eliminar categoría ${categoria.nombre}`}
                        className="w-9 h-9 rounded-xl bg-[#f6f6f6] text-[#7a1f1f] flex items-center justify-center hover:bg-[#faf0f0] transition-colors shrink-0"
                      >
                        <IconTrash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'mesas' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Crear ambiente */}
              <form
                onSubmit={handleCreateAmbiente}
                className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-[16.5px] font-semibold">Añadir Ambiente</h2>
                  <p className="text-[12.5px] text-[#a3a3a3] mt-0.5">
                    Define zonas como Terraza, Salón Principal, Barra o Privado para
                    visualizarlas en el módulo Salón.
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
                      onChange={(event) => setNewAmbName(event.target.value)}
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
                      onChange={(event) => setNewAmbDesc(event.target.value)}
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

              {/* Crear mesa */}
              <form
                onSubmit={(event) => void handleCreateTable(event)}
                className="bg-[#ffffff] rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-[16.5px] font-semibold text-[#000000]">
                    Añadir Mesa a un Ambiente
                  </h2>
                  <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                    Asigna la nueva mesa directamente a una zona del salón y define su
                    capacidad.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#666666] mb-1.5">
                      Ambiente
                    </label>
                    <AnimatedSelect
                      value={tableAmbienteId || ambientesState.ambientes[0]?.id || ''}
                      onChange={setTableAmbienteId}
                      ariaLabel="Ambiente de la nueva mesa"
                      options={ambientesState.ambientes.map((ambiente) => ({
                        value: ambiente.id,
                        label: ambiente.nombre,
                      }))}
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#666666] mb-1.5">
                      Capacidad (pax)
                    </label>
                    <AnimatedSelect
                      value={String(tableCapacity)}
                      onChange={(value) => setTableCapacity(Number(value))}
                      ariaLabel="Capacidad de la nueva mesa"
                      options={[2, 4, 6, 8, 10, 12].map((capacidad) => ({
                        value: String(capacidad),
                        label: `${capacidad} personas`,
                      }))}
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#666666] mb-1.5">
                      Nombre (opcional)
                    </label>
                    <input
                      type="text"
                      value={tableCustomName}
                      onChange={(event) => setTableCustomName(event.target.value)}
                      placeholder={`Mesa ${tables.length + 1}`}
                      className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingTable}
                  className="px-5 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <IconPlus className="w-4 h-4" />
                  <span>{creatingTable ? 'Creando…' : 'Añadir Mesa'}</span>
                </button>
              </form>
            </div>

            {/* Ambientes existentes y sus mesas */}
            <div className="space-y-4">
              {ambientesState.ambientes.map((ambiente) => {
                const mesasAmbiente = tables.filter(
                  (table) =>
                    ambienteIdDeMesa(ambientesState, table.number) === ambiente.id,
                );
                const puedeEliminar =
                  mesasAmbiente.length === 0 && ambientesState.ambientes.length > 1;

                return (
                  <section
                    key={ambiente.id}
                    className="bg-[#ffffff] rounded-2xl p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#f0f0f0]">
                      <div className="flex-1 min-w-[200px]">
                        <input
                          type="text"
                          value={ambiente.nombre}
                          onChange={(event) =>
                            mutarAmbientes((previo) => ({
                              ...previo,
                              ambientes: previo.ambientes.map((item) =>
                                item.id === ambiente.id
                                  ? { ...item, nombre: event.target.value }
                                  : item,
                              ),
                            }))
                          }
                          aria-label={`Nombre del ambiente ${ambiente.nombre}`}
                          className="text-[16px] font-semibold text-[#000000] bg-transparent border-b border-transparent focus:border-[#000000] focus:outline-none"
                        />
                        <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                          {ambiente.descripcion} · {mesasAmbiente.length}{' '}
                          {mesasAmbiente.length === 1 ? 'mesa' : 'mesas'}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!puedeEliminar}
                        onClick={() => handleDeleteAmbiente(ambiente.id)}
                        title={
                          mesasAmbiente.length > 0
                            ? 'Mueve las mesas antes de eliminar el ambiente'
                            : 'Eliminar ambiente'
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-[#f6f6f6] text-[#666666] text-[12.5px] font-medium hover:bg-[#000000] hover:text-[#ffffff] transition-colors disabled:opacity-30 disabled:hover:bg-[#f6f6f6] disabled:hover:text-[#666666]"
                      >
                        Eliminar ambiente
                      </button>
                    </div>

                    {mesasAmbiente.length === 0 ? (
                      <p className="text-[13px] text-[#7a7a7a] py-2">
                        Aún no hay mesas asignadas a este ambiente.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {mesasAmbiente.map((table) => (
                          <div
                            key={table.number}
                            className="bg-[#f6f6f6] rounded-2xl p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={nombreDeMesa(ambientesState, table.number)}
                                onChange={(event) =>
                                  mutarAmbientes((previo) => ({
                                    ...previo,
                                    nombres: {
                                      ...previo.nombres,
                                      [String(table.number)]: event.target.value,
                                    },
                                  }))
                                }
                                aria-label={`Nombre de la mesa ${table.number}`}
                                className="text-[14.5px] font-semibold text-[#000000] bg-transparent border-b border-transparent focus:border-[#000000] focus:outline-none min-w-0 flex-1"
                              />
                              <div className="flex items-center gap-1.5 shrink-0">
                                <IconTable className="w-4 h-4 text-[#666666]" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `¿Eliminar la mesa ${table.number}? Esta acción no se puede deshacer.`,
                                      )
                                    ) {
                                      void onDeleteTable(table.number);
                                    }
                                  }}
                                  title="Eliminar mesa"
                                  aria-label={`Eliminar mesa ${table.number}`}
                                  className="w-7 h-7 rounded-full bg-[#ececec] text-[#666666] hover:bg-[#000000] hover:text-[#ffffff] transition-colors flex items-center justify-center"
                                >
                                  <IconTrash className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[12px]">
                              <AnimatedSelect
                                value={ambienteIdDeMesa(ambientesState, table.number)}
                                onChange={(value) =>
                                  mutarAmbientes((previo) => ({
                                    ...previo,
                                    asignaciones: {
                                      ...previo.asignaciones,
                                      [String(table.number)]: value,
                                    },
                                  }))
                                }
                                ariaLabel={`Ambiente de la mesa ${table.number}`}
                                size="sm"
                                surface="elevated"
                                options={ambientesState.ambientes.map((opcion) => ({
                                  value: opcion.id,
                                  label: opcion.nombre,
                                }))}
                              />

                              <AnimatedSelect
                                value={String(
                                  capacidadDeMesa(
                                    ambientesState,
                                    table.number,
                                    table.capacity,
                                  ),
                                )}
                                onChange={(value) =>
                                  mutarAmbientes((previo) => ({
                                    ...previo,
                                    capacidades: {
                                      ...previo.capacidades,
                                      [String(table.number)]: Number(value),
                                    },
                                  }))
                                }
                                ariaLabel={`Capacidad de la mesa ${table.number}`}
                                size="sm"
                                surface="elevated"
                                options={[2, 4, 6, 8, 10, 12].map((capacidad) => ({
                                  value: String(capacidad),
                                  label: `${capacidad} pax`,
                                }))}
                              />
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
                    Genera el ticket térmico de 80 mm al enviar la orden desde el Salón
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

            <div className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 space-y-3">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-[15px] font-semibold">
                    Impresora térmica 80 mm
                  </h3>
                  <p className="text-[12.5px] text-[#a3a3a3] mt-1 leading-relaxed max-w-xl">
                    El navegador imprime en la <b>impresora predeterminada de
                    Windows</b>. Deja la <b>Series Printer</b> como predeterminada
                    y usa papel de 80 mm. Para imprimir sin diálogo, abre Chrome o
                    Edge con <code className="text-[#ffffff]">--kiosk-printing</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => imprimirTicketPrueba(formState.businessName)}
                  className="px-4 py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[12.5px] font-semibold hover:bg-[#eaeaea] transition-colors shrink-0"
                >
                  Imprimir prueba
                </button>
              </div>
              <ol className="text-[12px] text-[#c9c9c9] space-y-1 list-decimal list-inside">
                <li>Windows → Configuración → Bluetooth y dispositivos → Impresoras y escáneres.</li>
                <li>Abre <b>Series Printer</b> → Administrar → Establecer como predeterminada.</li>
                <li>En Preferencias del driver elige papel <b>80 mm / Roll Paper</b>.</li>
                <li>Acceso directo del navegador: <code>chrome.exe --kiosk-printing http://localhost:3000</code>.</li>
              </ol>
            </div>

            <div className="bg-[#ffffff] rounded-2xl p-6 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#000000]">
                  Restablecer datos de demostración
                </h3>
                <p className="text-[12.5px] text-[#666666] mt-0.5">
                  Vuelve al estado inicial de comandas, caja y catálogo.
                </p>
              </div>
              <button
                type="button"
                onClick={onResetDemoData}
                className="px-4 py-2.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-semibold hover:bg-[#000000] hover:text-[#ffffff] transition-colors shrink-0"
              >
                Restablecer
              </button>
            </div>
          </div>
        )}

        {activeTab === 'terminal' && (
          <div className="max-w-3xl space-y-5">
            <div className="bg-[#ffffff] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[16.5px] font-semibold text-[#000000]">
                    Estado de la terminal
                  </h2>
                  <p className="text-[12.5px] text-[#666666] mt-0.5">
                    Operación local-first: los datos viven en esta terminal y se
                    sincronizan con el servidor en orden.
                  </p>
                </div>
                <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#f3f3f3] text-[12.5px] font-medium">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      !online
                        ? 'bg-[#ff6b6b]'
                        : socketConnected
                        ? 'bg-[#000000]'
                        : 'bg-[#a3a3a3]'
                    }`}
                  />
                  {!online
                    ? 'Sin conexión'
                    : socketConnected
                    ? 'En vivo'
                    : 'Reconectando'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
                <div className="rounded-xl bg-[#f6f6f6] p-4">
                  <p className="text-[11px] uppercase tracking-wide text-[#8a8a8a]">
                    En cola
                  </p>
                  <p className="text-[24px] font-semibold tabular-nums mt-1">
                    {syncPending}
                  </p>
                </div>
                <div className="rounded-xl bg-[#f6f6f6] p-4">
                  <p className="text-[11px] uppercase tracking-wide text-[#8a8a8a]">
                    Con error
                  </p>
                  <p className="text-[24px] font-semibold tabular-nums mt-1">
                    {syncFailed}
                  </p>
                </div>
                <div className="rounded-xl bg-[#f6f6f6] p-4">
                  <p className="text-[11px] uppercase tracking-wide text-[#8a8a8a]">
                    Última sincronización
                  </p>
                  <p className="text-[13px] font-semibold mt-2">
                    {lastSyncAt
                      ? new Date(lastSyncAt).toLocaleTimeString('es-PE', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })
                      : 'Aún no sincronizado'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={onRetrySync}
                  disabled={syncing}
                  className="px-4 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-50"
                >
                  {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
                </button>
                <button
                  type="button"
                  onClick={onDownloadData}
                  className="px-4 py-2.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[12.5px] font-semibold hover:bg-[#e5e5e5] transition-colors"
                >
                  Descargar datos del servidor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        'Se borrará la caché local y la cola pendiente de esta terminal. ¿Continuar?',
                      )
                    ) {
                      onClearLocal();
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#ffffff] border border-[#e5e5e5] text-[#7a1f1f] text-[12.5px] font-semibold hover:bg-[#faf0f0] transition-colors"
                >
                  Borrar caché local
                </button>
              </div>
            </div>

            <div className="bg-[#ffffff] rounded-2xl p-6">
              <h3 className="text-[15px] font-semibold text-[#000000]">
                Modo offline
              </h3>
              <p className="text-[12.5px] text-[#666666] mt-1 leading-relaxed">
                Si se cae la red puedes seguir tomando comandas, uniendo mesas y
                cobrando. Cada operación se guarda con un UUID del cliente y se
                reintenta automáticamente; el servidor descarta duplicados.
              </p>
              <ul className="mt-3 text-[12.5px] text-[#555555] space-y-1.5">
                <li>1. Comandas y mesas se aplican al instante en IndexedDB.</li>
                <li>2. La cola respeta el orden: órdenes → mesas → pagos.</li>
                <li>3. Al volver la conexión se sincroniza y refresca el salón.</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {editingItem && (
        <PlatoEditorModal
          item={editingItem}
          categorias={categorias}
          currencySymbol={settings.currencySymbol}
          onClose={() => setEditingItem(null)}
          onSave={onUpdateMenuItem}
          onUploadImage={onUploadMenuItemImage}
          onDeleteImage={onDeleteMenuItemImage}
        />
      )}
    </div>
  );
};
