import React, { useMemo, useState } from 'react';
import {
  Ambiente,
  Reservation,
  RestaurantSettings,
  TableInfo,
  TableStatus,
} from '../types/pos';
import {
  IconCheck,
  IconClose,
  IconComandar,
  IconMerge,
  IconPay,
  IconPlus,
  IconReservas,
  IconTable,
} from './icons/PosIcons';

interface SalonViewProps {
  ambientes: Ambiente[];
  tables: TableInfo[];
  reservations: Reservation[];
  settings: RestaurantSettings;
  onGoToComandar: (tableNum: number) => void;
  onUpdateTableStatus: (tableNum: number, status: TableStatus) => void;
  onOpenChargeModal: (tableNum: number) => void;
  onMergeTables: (parentTableNumber: number, childTableNumber: number) => void;
  onUnmergeTable: (childTableNumber: number) => void;
  onSeatReservation: (reservationId: string) => void;
  onCancelReservation: (reservationId: string) => void;
  onCreateReservation: (payload: {
    customerName: string;
    phone: string;
    date: string;
    time: string;
    partySize: number;
    ambienteId: string;
    tableNumber: number;
    notes?: string;
  }) => void;
}

type StatusFilter = 'todas' | TableStatus;

export const SalonView: React.FC<SalonViewProps> = ({
  ambientes,
  tables,
  reservations,
  settings,
  onGoToComandar,
  onUpdateTableStatus,
  onOpenChargeModal,
  onMergeTables,
  onUnmergeTable,
  onSeatReservation,
  onCancelReservation,
  onCreateReservation,
}) => {
  const [selectedAmbienteId, setSelectedAmbienteId] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todas');
  const [selectedTableNumber, setSelectedTableNumber] = useState<number>(
    tables[0]?.number ?? 1
  );

  // Modals triggered by the physical buttons in Salón
  const [showReservasModal, setShowReservasModal] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Merge form state
  const [mergeParentNum, setMergeParentNum] = useState<number>(
    tables[0]?.number ?? 1
  );
  const [mergeChildNum, setMergeChildNum] = useState<number>(
    tables[1]?.number ?? 2
  );

  // Reservation modal form state
  const today = new Date().toISOString().slice(0, 10);
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resDate, setResDate] = useState(today);
  const [resTime, setResTime] = useState('20:00');
  const [resPartySize, setResPartySize] = useState(4);
  const [resAmbienteId, setResAmbienteId] = useState(ambientes[0]?.id ?? '');
  const [resTableNumber, setResTableNumber] = useState<number>(
    tables.find((t) => t.status === 'libre')?.number ?? tables[0]?.number ?? 1
  );
  const [resNotes, setResNotes] = useState('');

  const tablesInAmbiente = useMemo(() => {
    if (selectedAmbienteId === 'todos') return tables;
    return tables.filter((t) => t.ambienteId === selectedAmbienteId);
  }, [tables, selectedAmbienteId]);

  const counts = useMemo(() => {
    return {
      todas: tablesInAmbiente.length,
      libre: tablesInAmbiente.filter((t) => t.status === 'libre').length,
      reservada: tablesInAmbiente.filter((t) => t.status === 'reservada').length,
      ocupada: tablesInAmbiente.filter((t) => t.status === 'ocupada').length,
      por_cobrar: tablesInAmbiente.filter((t) => t.status === 'por_cobrar').length,
    };
  }, [tablesInAmbiente]);

  const filteredTables = useMemo(() => {
    if (statusFilter === 'todas') return tablesInAmbiente;
    return tablesInAmbiente.filter((t) => t.status === statusFilter);
  }, [tablesInAmbiente, statusFilter]);

  const selectedTable = useMemo(() => {
    return (
      tables.find((t) => t.number === selectedTableNumber) ||
      filteredTables[0] ||
      tables[0] ||
      null
    );
  }, [tables, selectedTableNumber, filteredTables]);

  const activeReservations = useMemo(
    () => reservations.filter((r) => r.status === 'confirmada'),
    [reservations]
  );

  const getAmbienteName = (ambienteId: string) =>
    ambientes.find((a) => a.id === ambienteId)?.name || 'Sin ambiente';

  const getActiveReservationForTable = (tableNumber: number) =>
    reservations.find(
      (r) => r.tableNumber === tableNumber && r.status === 'confirmada'
    );

  const getChildTables = (parentNum: number) =>
    tables.filter((t) => t.mergedIntoTableNumber === parentNum);

  const selectedReservation = selectedTable
    ? getActiveReservationForTable(selectedTable.number)
    : undefined;

  const selectedChildTables = selectedTable
    ? getChildTables(selectedTable.number)
    : [];

  const formatMoney = (value: number) =>
    `${settings.currencySymbol} ${value.toFixed(2)}`;

  const handleSelectAmbiente = (ambienteId: string) => {
    setSelectedAmbienteId(ambienteId);
    const firstMatch =
      ambienteId === 'todos'
        ? tables[0]
        : tables.find((t) => t.ambienteId === ambienteId);
    if (firstMatch) {
      setSelectedTableNumber(firstMatch.number);
    }
  };

  const openMergeModal = () => {
    const validParents = tables.filter((t) => !t.mergedIntoTableNumber);
    const defaultParent =
      selectedTable && !selectedTable.mergedIntoTableNumber
        ? selectedTable.number
        : validParents[0]?.number ?? 1;
    const validChild =
      tables.find(
        (t) =>
          t.number !== defaultParent &&
          !t.mergedIntoTableNumber &&
          getChildTables(t.number).length === 0
      ) || tables.find((t) => t.number !== defaultParent);

    setMergeParentNum(defaultParent);
    if (validChild) setMergeChildNum(validChild.number);
    setShowMergeModal(true);
  };

  const openReservasModal = (preselectedTable?: TableInfo) => {
    if (preselectedTable) {
      setResAmbienteId(preselectedTable.ambienteId);
      setResTableNumber(preselectedTable.number);
      setResPartySize(Math.min(2, preselectedTable.capacity));
    } else {
      const firstLibre = tables.find((t) => t.status === 'libre') || tables[0];
      if (firstLibre) {
        setResAmbienteId(firstLibre.ambienteId);
        setResTableNumber(firstLibre.number);
      }
    }
    setShowReservasModal(true);
  };

  const handleConfirmMerge = (e: React.FormEvent) => {
    e.preventDefault();
    if (mergeParentNum === mergeChildNum) return;
    onMergeTables(mergeParentNum, mergeChildNum);
    setSelectedTableNumber(mergeParentNum);
    setShowMergeModal(false);
  };

  const handleCreateResSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) return;
    onCreateReservation({
      customerName: resName.trim(),
      phone: resPhone.trim() || 'Sin teléfono',
      date: resDate,
      time: resTime,
      partySize: Math.max(1, resPartySize),
      ambienteId: resAmbienteId,
      tableNumber: resTableNumber,
      notes: resNotes.trim() || undefined,
    });
    setResName('');
    setResPhone('');
    setResNotes('');
  };

  const getStatusLabel = (table: TableInfo) => {
    if (table.mergedIntoTableNumber) {
      return `Unida a Mesa ${table.mergedIntoTableNumber}`;
    }
    switch (table.status) {
      case 'libre':
        return 'Disponible';
      case 'reservada':
        return 'Reservada';
      case 'ocupada':
        return 'Ocupada';
      case 'por_cobrar':
        return 'Por cobrar';
    }
  };

  const eligibleParents = tables.filter((t) => !t.mergedIntoTableNumber);
  const eligibleChildren = tables.filter(
    (t) =>
      t.number !== mergeParentNum &&
      !t.mergedIntoTableNumber &&
      getChildTables(t.number).length === 0
  );

  const parentPreview = tables.find((t) => t.number === mergeParentNum);
  const childPreview = tables.find((t) => t.number === mergeChildNum);

  const resAmbienteTables = tables.filter((t) => t.ambienteId === resAmbienteId);

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden relative">
      {/* Center Salon Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5]">
        {/* Top White Header with Physical Buttons: Reservas & Unir Mesas */}
        <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#efefef] shrink-0">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight whitespace-nowrap">
              Salón
            </h1>
            <p className="text-[12.5px] sm:text-[13px] text-[#7a7a7a] tabular-nums hidden md:block">
              {counts.libre} disponibles · {counts.reservada} reservadas · {counts.ocupada} ocupadas
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={openMergeModal}
              className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[12.5px] sm:text-[13px] font-semibold hover:bg-[#e5e5e5] transition-colors flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
            >
              <IconMerge className="w-4 h-4" />
              <span>Unir Mesas</span>
            </button>

            <button
              type="button"
              onClick={() => openReservasModal()}
              className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] sm:text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
            >
              <IconReservas className="w-4 h-4" />
              <span>
                Reservas{activeReservations.length > 0 ? ` (${activeReservations.length})` : ''}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 pos-scroll-y">
          {/* Ambientes Navigation Strip */}
          <section className="bg-[#ffffff] rounded-2xl px-4 sm:px-6 py-4 sm:py-5">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h2 className="text-[16.5px] font-semibold text-[#000000]">
                  Ambientes
                </h2>
                <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                  {selectedAmbienteId === 'todos'
                    ? 'Vista general de todas las zonas del restaurante'
                    : ambientes.find((a) => a.id === selectedAmbienteId)?.description}
                </p>
              </div>
              <span className="text-[12.5px] text-[#7a7a7a] tabular-nums">
                {ambientes.length} ambientes
              </span>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto pb-2 pos-scroll-x">
              <button
                type="button"
                onClick={() => handleSelectAmbiente('todos')}
                className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedAmbienteId === 'todos'
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ececec]'
                }`}
              >
                Todos ({tables.length})
              </button>
              {ambientes.map((amb) => {
                const isActive = selectedAmbienteId === amb.id;
                const ambCount = tables.filter((t) => t.ambienteId === amb.id).length;
                return (
                  <button
                    key={amb.id}
                    type="button"
                    onClick={() => handleSelectAmbiente(amb.id)}
                    className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-[#000000] text-[#ffffff]'
                        : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ececec]'
                    }`}
                  >
                    {amb.name} ({ambCount})
                  </button>
                );
              })}
            </div>
          </section>

          {/* Status Filter + Tables Floor Grid */}
          <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-[16px] sm:text-[16.5px] font-semibold text-[#000000]">
                Distribución de Mesas
              </h2>

              <div className="flex items-center gap-1.5 bg-[#f3f3f3] p-1 rounded-xl overflow-x-auto pos-scroll-x max-w-full">
                {(
                  [
                    { id: 'todas', label: `Todas (${counts.todas})` },
                    { id: 'libre', label: `Disponibles (${counts.libre})` },
                    { id: 'reservada', label: `Reservadas (${counts.reservada})` },
                    { id: 'ocupada', label: `Ocupadas (${counts.ocupada})` },
                    { id: 'por_cobrar', label: `Por cobrar (${counts.por_cobrar})` },
                  ] as { id: StatusFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                      statusFilter === tab.id
                        ? 'bg-[#000000] text-[#ffffff]'
                        : 'text-[#666666] hover:text-[#000000]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTables.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-[15px] font-semibold text-[#000000]">
                  No hay mesas con este filtro
                </p>
                <p className="text-[13px] text-[#7a7a7a] mt-1">
                  Cambia el estado o selecciona otro ambiente para ver más mesas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {filteredTables.map((table) => {
                  const isSelected = selectedTable?.number === table.number;
                  const activeRes = getActiveReservationForTable(table.number);
                  const children = getChildTables(table.number);
                  const isChild = Boolean(table.mergedIntoTableNumber);
                  const isOccupied = table.status === 'ocupada' && !isChild;
                  const isBilling = table.status === 'por_cobrar' && !isChild;
                  const isReserved = table.status === 'reservada';

                  const cardBase = isChild
                    ? 'bg-[#e9e9e9] text-[#333333] border-[#cccccc]'
                    : isOccupied
                    ? 'bg-[#000000] text-[#ffffff] border-[#000000]'
                    : isBilling
                    ? 'bg-[#2d2d2d] text-[#ffffff] border-[#2d2d2d]'
                    : isReserved
                    ? 'bg-[#ffffff] text-[#000000] border-[#000000]'
                    : 'bg-[#f6f6f6] text-[#000000] border-[#e6e6e6] hover:bg-[#eeeeee]';

                  const ringClass = isSelected
                    ? 'ring-2 ring-offset-2 ring-[#000000]'
                    : '';

                  return (
                    <button
                      key={table.number}
                      type="button"
                      onClick={() => {
                        setSelectedTableNumber(table.number);
                        setMobileDetailOpen(true);
                      }}
                      className={`rounded-2xl p-4 text-left border transition-all flex flex-col justify-between min-h-[132px] ${cardBase} ${ringClass}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[15.5px] font-semibold block">
                            {table.name}
                          </span>
                          <span
                            className={`text-[12px] block mt-0.5 ${
                              isOccupied || isBilling
                                ? 'text-[#b5b5b5]'
                                : 'text-[#666666]'
                            }`}
                          >
                            {getAmbienteName(table.ambienteId)}
                          </span>
                        </div>
                        <IconTable
                          className={`w-4 h-4 shrink-0 ${
                            isOccupied || isBilling
                              ? 'text-[#a3a3a3]'
                              : 'text-[#666666]'
                          }`}
                        />
                      </div>

                      <div className="mt-4 pt-3 border-t border-current/10 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`text-[12px] font-medium ${
                              isOccupied || isBilling
                                ? 'text-[#e5e5e5]'
                                : 'text-[#000000]'
                            }`}
                          >
                            {getStatusLabel(table)} · {table.capacity} pax
                          </p>
                          <p
                            className={`text-[12px] truncate mt-0.5 ${
                              isOccupied || isBilling
                                ? 'text-[#a3a3a3]'
                                : 'text-[#666666]'
                            }`}
                          >
                            {children.length > 0
                              ? `Padre de ${children.map((c) => c.name).join(', ')}`
                              : isChild
                              ? `Cuenta en Mesa ${table.mergedIntoTableNumber}`
                              : isReserved && activeRes
                              ? `${activeRes.customerName} · ${activeRes.time}`
                              : isOccupied || isBilling
                              ? `Mesero: ${table.waiterName}`
                              : 'Lista para asignar'}
                          </p>
                        </div>

                        {!isChild && (isOccupied || isBilling) && table.totalCurrent > 0 && (
                          <span className="text-[14px] font-semibold tabular-nums shrink-0">
                            {formatMoney(table.totalCurrent)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Mobile Bottom Selected Table Bar (< lg) */}
        {selectedTable && (
          <div className="lg:hidden shrink-0 bg-[#000000] text-[#ffffff] border-t border-[#1c1c1c] px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[#ffffff] truncate">
                {selectedTable.name} · {getStatusLabel(selectedTable)}
              </p>
              <p className="text-[12px] text-[#a3a3a3] tabular-nums truncate">
                {getAmbienteName(selectedTable.ambienteId)}
                {selectedTable.totalCurrent > 0
                  ? ` · ${formatMoney(selectedTable.totalCurrent)}`
                  : ` · ${selectedTable.capacity} pax`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileDetailOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[13px] font-semibold hover:bg-[#e9e9e9] transition-colors whitespace-nowrap shrink-0"
            >
              Gestionar Mesa
            </button>
          </div>
        )}
      </div>

      {/* Right Dark Inspector Panel (#000000) — Desktop fixed + Mobile slide-over */}
      {mobileDetailOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setMobileDetailOpen(false)}
        />
      )}
      <aside
        className={`${
          mobileDetailOpen
            ? 'fixed inset-y-0 right-0 z-50 flex w-full max-w-md shadow-2xl'
            : 'hidden'
        } lg:static lg:flex lg:w-[335px] xl:w-[368px] shrink-0 bg-[#000000] text-[#ffffff] flex-col border-l border-[#1a1a1a]`}
      >
        <div className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-[#1c1c1c] shrink-0">
          <h2 className="text-[18px] font-semibold text-[#ffffff] tracking-tight">
            Detalle de Mesa
          </h2>
          <div className="flex items-center gap-2.5">
            {selectedTable && (
              <span className="text-[12.5px] font-medium text-[#a3a3a3]">
                {getStatusLabel(selectedTable)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              aria-label="Cerrar detalle de mesa"
              className="lg:hidden w-9 h-9 rounded-full bg-[#1c1c1c] text-[#ffffff] hover:bg-[#2d2d2d] flex items-center justify-center transition-colors"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {selectedTable ? (
          <div className="flex-1 flex flex-col justify-between overflow-y-auto p-6 pos-scroll-dark">
            <div className="space-y-4">
              {/* Table summary card */}
              <div className="bg-[#121212] rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-[20px] font-semibold text-[#ffffff]">
                      {selectedTable.name}
                    </h3>
                    <p className="text-[13px] text-[#a3a3a3] mt-0.5">
                      {getAmbienteName(selectedTable.ambienteId)} · {selectedTable.capacity} personas
                    </p>
                  </div>
                  <IconTable className="w-5 h-5 text-[#a3a3a3]" />
                </div>

                {selectedChildTables.length > 0 && (
                  <div className="pt-2.5 border-t border-[#222222]">
                    <p className="text-[11.5px] text-[#a3a3a3] mb-1.5">
                      Mesa Padre de:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedChildTables.map((child) => (
                        <span
                          key={child.number}
                          className="inline-flex items-center gap-2 bg-[#1c1c1c] border border-[#2d2d2d] rounded-lg px-2.5 py-1 text-[12px] text-[#ffffff]"
                        >
                          <span>{child.name}</span>
                          <button
                            type="button"
                            onClick={() => onUnmergeTable(child.number)}
                            className="text-[#a3a3a3] hover:text-[#ffffff] underline"
                          >
                            Separar
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-[#222222] grid grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <span className="text-[#7a7a7a] block text-[11.5px]">Mesero asignado</span>
                    <span className="text-[#ffffff] font-medium">
                      {selectedTable.waiterName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#7a7a7a] block text-[11.5px]">Por cobrar</span>
                    <span className="text-[#ffffff] font-semibold tabular-nums">
                      {formatMoney(selectedTable.totalCurrent)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Merged child notice */}
              {selectedTable.mergedIntoTableNumber && (
                <div className="bg-[#121212] rounded-2xl p-5 space-y-3 border border-[#2d2d2d]">
                  <p className="text-[13px] text-[#cccccc]">
                    Esta mesa está unida como <strong className="text-[#ffffff]">Mesa Hija</strong> de la{' '}
                    <strong className="text-[#ffffff]">
                      Mesa {selectedTable.mergedIntoTableNumber} (Padre)
                    </strong>.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTableNumber(selectedTable.mergedIntoTableNumber!)
                      }
                      className="py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[12.5px] font-semibold hover:bg-[#e5e5e5] transition-colors"
                    >
                      Ir a Mesa Padre
                    </button>
                    <button
                      type="button"
                      onClick={() => onUnmergeTable(selectedTable.number)}
                      className="py-2.5 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[12.5px] font-medium hover:bg-[#3a3a3a] transition-colors"
                    >
                      Separar Mesa
                    </button>
                  </div>
                </div>
              )}

              {/* Open items on the table */}
              {!selectedTable.mergedIntoTableNumber &&
                selectedTable.openItems.length > 0 && (
                  <div className="bg-[#121212] rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-[12px] text-[#a3a3a3] pb-1.5 border-b border-[#222222]">
                      <span>Consumo en mesa</span>
                      <span className="tabular-nums">
                        {selectedTable.openItems.length} platos
                      </span>
                    </div>
                    <div className="space-y-2 max-h-52 overflow-y-auto pos-scroll-dark">
                      {selectedTable.openItems.map((item) => (
                        <div
                          key={item.menuItemId}
                          className="flex items-center justify-between text-[13px]"
                        >
                          <span className="text-[#ffffff] truncate pr-2">
                            <span className="font-semibold tabular-nums mr-1.5">
                              {item.quantity}×
                            </span>
                            {item.name}
                          </span>
                          <span className="text-[#cccccc] tabular-nums shrink-0">
                            {formatMoney(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Linked Reservation Info */}
              {selectedTable.status === 'reservada' && selectedReservation && (
                <div className="bg-[#121212] rounded-2xl p-5 space-y-2 border border-[#2d2d2d]">
                  <p className="text-[12px] text-[#a3a3a3] font-medium">
                    Reserva Confirmada
                  </p>
                  <p className="text-[16px] font-semibold text-[#ffffff]">
                    {selectedReservation.customerName}
                  </p>
                  <p className="text-[13px] text-[#cccccc] tabular-nums">
                    {selectedReservation.date} · {selectedReservation.time} ·{' '}
                    {selectedReservation.partySize} comensales
                  </p>
                  <p className="text-[12.5px] text-[#8f8f8f]">
                    Tel: {selectedReservation.phone}
                  </p>
                  {selectedReservation.notes && (
                    <p className="text-[12.5px] text-[#a3a3a3] pt-2 border-t border-[#222222]">
                      {selectedReservation.notes}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            {!selectedTable.mergedIntoTableNumber && (
              <div className="pt-5 border-t border-[#1c1c1c] space-y-2.5 mt-4">
                {selectedTable.status === 'libre' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onGoToComandar(selectedTable.number)}
                      className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors flex items-center justify-center gap-2"
                    >
                      <IconComandar className="w-4 h-4" />
                      <span>Abrir Comanda</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => openReservasModal(selectedTable)}
                        className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors flex items-center justify-center gap-1.5"
                      >
                        <IconReservas className="w-4 h-4" />
                        <span>Reservar</span>
                      </button>
                      <button
                        type="button"
                        onClick={openMergeModal}
                        className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors flex items-center justify-center gap-1.5"
                      >
                        <IconMerge className="w-4 h-4" />
                        <span>Unir</span>
                      </button>
                    </div>
                  </>
                )}

                {selectedTable.status === 'reservada' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedReservation) {
                          onSeatReservation(selectedReservation.id);
                        } else {
                          onUpdateTableStatus(selectedTable.number, 'ocupada');
                          onGoToComandar(selectedTable.number);
                        }
                      }}
                      className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors"
                    >
                      Sentar Clientes y Comandar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedReservation) {
                          onCancelReservation(selectedReservation.id);
                        } else {
                          onUpdateTableStatus(selectedTable.number, 'libre');
                        }
                      }}
                      className="w-full py-3 rounded-xl bg-[#121212] border border-[#2d2d2d] text-[#a3a3a3] text-[13px] font-medium hover:text-[#ffffff] transition-colors"
                    >
                      Cancelar Reserva y Liberar
                    </button>
                  </>
                )}

                {(selectedTable.status === 'ocupada' ||
                  selectedTable.status === 'por_cobrar') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDetailOpen(false);
                        onOpenChargeModal(selectedTable.number);
                      }}
                      className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors flex items-center justify-center gap-2"
                    >
                      <IconPay className="w-4 h-4" />
                      <span>
                        Cobrar Mesa ({formatMoney(selectedTable.totalCurrent)})
                      </span>
                    </button>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => onGoToComandar(selectedTable.number)}
                        className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors"
                      >
                        Añadir Platos
                      </button>
                      <button
                        type="button"
                        onClick={openMergeModal}
                        className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors"
                      >
                        Unir Mesas
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-center text-[#777777] text-[13.5px]">
            Selecciona una mesa del salón para gestionar su estado.
          </div>
        )}
      </aside>

      {/* Modal 1: Unir Mesas (Mesa Padre + Mesa Hija) */}
      {showMergeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setShowMergeModal(false)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#000000] text-[#ffffff] px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <IconMerge className="w-5 h-5" />
                <h2 className="text-[17px] font-semibold">Unir Mesas</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowMergeModal(false)}
                className="text-[13px] text-[#a3a3a3] hover:text-[#ffffff]"
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleConfirmMerge} className="p-6 space-y-4">
              <p className="text-[13px] text-[#555555]">
                Selecciona la <strong>Mesa Padre</strong> que concentrará la cuenta y la{' '}
                <strong>Mesa Hija</strong> que se unirá a ella.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-semibold text-[#000000] mb-1.5">
                    Mesa Padre (Principal)
                  </label>
                  <select
                    value={mergeParentNum}
                    onChange={(e) => {
                      const nextParent = Number(e.target.value);
                      setMergeParentNum(nextParent);
                      if (nextParent === mergeChildNum) {
                        const alt = tables.find(
                          (t) =>
                            t.number !== nextParent &&
                            !t.mergedIntoTableNumber &&
                            getChildTables(t.number).length === 0
                        );
                        if (alt) setMergeChildNum(alt.number);
                      }
                    }}
                    className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] font-medium focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  >
                    {eligibleParents.map((t) => (
                      <option key={t.number} value={t.number}>
                        {t.name} · {getAmbienteName(t.ambienteId)} (
                        {formatMoney(t.totalCurrent)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#000000] mb-1.5">
                    Mesa Hija (Se une a Padre)
                  </label>
                  <select
                    value={mergeChildNum}
                    onChange={(e) => setMergeChildNum(Number(e.target.value))}
                    className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] font-medium focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  >
                    {eligibleChildren.map((t) => (
                      <option key={t.number} value={t.number}>
                        {t.name} · {getAmbienteName(t.ambienteId)} (
                        {formatMoney(t.totalCurrent)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {parentPreview && childPreview && (
                <div className="bg-[#f6f6f6] rounded-2xl p-4 space-y-1.5 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-[#666666]">Mesa Padre</span>
                    <span className="font-semibold text-[#000000]">
                      {parentPreview.name} ({getAmbienteName(parentPreview.ambienteId)})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#666666]">Mesa Hija</span>
                    <span className="font-semibold text-[#000000]">
                      {childPreview.name} ({getAmbienteName(childPreview.ambienteId)})
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#e5e5e5]">
                    <span className="text-[#666666]">Capacidad / Total combinado</span>
                    <span className="font-bold text-[#000000] tabular-nums">
                      {parentPreview.capacity + childPreview.capacity} pax ·{' '}
                      {formatMoney(parentPreview.totalCurrent + childPreview.totalCurrent)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMergeModal(false)}
                  className="px-5 py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-medium hover:bg-[#e5e5e5]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    eligibleChildren.length === 0 ||
                    mergeParentNum === mergeChildNum
                  }
                  className="flex-1 py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  <IconCheck className="w-4 h-4" />
                  <span>Confirmar Unión</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Reservas del Salón (Crear y Gestionar Reservas) */}
      {showReservasModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setShowReservasModal(false)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#000000] text-[#ffffff] px-6 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <IconReservas className="w-5 h-5" />
                <h2 className="text-[17px] font-semibold">
                  Reservas del Salón
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowReservasModal(false)}
                className="text-[13px] text-[#a3a3a3] hover:text-[#ffffff]"
              >
                Cerrar
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-5 gap-6 pos-scroll-y">
              {/* Create Reservation Form */}
              <form
                onSubmit={handleCreateResSubmit}
                className="lg:col-span-2 bg-[#f6f6f6] rounded-2xl p-5 space-y-3 h-fit"
              >
                <h3 className="text-[15px] font-semibold text-[#000000]">
                  Nueva Reserva
                </h3>

                <div>
                  <label className="block text-[11.5px] text-[#555555] mb-1">
                    Cliente
                  </label>
                  <input
                    type="text"
                    required
                    value={resName}
                    onChange={(e) => setResName(e.target.value)}
                    placeholder="Nombre completo"
                    className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">
                      Fecha
                    </label>
                    <input
                      type="date"
                      required
                      value={resDate}
                      onChange={(e) => setResDate(e.target.value)}
                      className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[12.5px] text-[#000000] tabular-nums focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">
                      Hora
                    </label>
                    <input
                      type="time"
                      required
                      value={resTime}
                      onChange={(e) => setResTime(e.target.value)}
                      className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[12.5px] text-[#000000] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">
                      Ambiente
                    </label>
                    <select
                      value={resAmbienteId}
                      onChange={(e) => {
                        const nextAmb = e.target.value;
                        setResAmbienteId(nextAmb);
                        const match = tables.find((t) => t.ambienteId === nextAmb);
                        if (match) setResTableNumber(match.number);
                      }}
                      className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[12.5px] text-[#000000] focus:outline-none"
                    >
                      {ambientes.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">
                      Personas
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={resPartySize}
                      onChange={(e) => setResPartySize(Number(e.target.value))}
                      className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11.5px] text-[#555555] mb-1">
                    Mesa
                  </label>
                  <select
                    value={resTableNumber}
                    onChange={(e) => setResTableNumber(Number(e.target.value))}
                    className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] focus:outline-none"
                  >
                    {resAmbienteTables.map((t) => (
                      <option key={t.number} value={t.number}>
                        {t.name} ({t.capacity} pax)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11.5px] text-[#555555] mb-1">
                    Teléfono / Notas
                  </label>
                  <input
                    type="text"
                    value={resPhone}
                    onChange={(e) => setResPhone(e.target.value)}
                    placeholder="+51 999 000 000"
                    className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] mb-2 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={resNotes}
                    onChange={(e) => setResNotes(e.target.value)}
                    placeholder="Nota opcional"
                    className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] flex items-center justify-center gap-1.5"
                >
                  <IconPlus className="w-4 h-4" />
                  <span>Guardar Reserva</span>
                </button>
              </form>

              {/* Active Reservations List */}
              <div className="lg:col-span-3 space-y-3">
                <h3 className="text-[15px] font-semibold text-[#000000]">
                  Reservas Activas ({activeReservations.length})
                </h3>

                {activeReservations.length === 0 ? (
                  <div className="bg-[#f6f6f6] rounded-2xl p-8 text-center text-[13px] text-[#666666]">
                    No hay reservas pendientes en este momento.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeReservations.map((res) => (
                      <div
                        key={res.id}
                        className="bg-[#f6f6f6] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-[14.5px] font-semibold text-[#000000]">
                            {res.customerName}
                          </p>
                          <p className="text-[12.5px] text-[#555555] tabular-nums">
                            {res.date} · {res.time} · {res.partySize} pax · Mesa{' '}
                            {res.tableNumber} ({getAmbienteName(res.ambienteId)})
                          </p>
                          {res.notes && (
                            <p className="text-[12px] text-[#777777] mt-0.5">
                              {res.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSeatReservation(res.id);
                              setShowReservasModal(false);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] font-semibold hover:bg-[#2d2d2d]"
                          >
                            Sentar en Mesa
                          </button>
                          <button
                            type="button"
                            onClick={() => onCancelReservation(res.id)}
                            className="px-3 py-2 rounded-xl bg-[#ffffff] text-[#555555] text-[12.5px] font-medium hover:text-[#000000]"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
