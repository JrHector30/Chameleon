import React, { useEffect, useMemo, useState } from 'react';
import { useOperacion } from '../context/OperacionContext';
import type { ApiMesa, MetodoPagoApi } from '../types/api';
import type { RestaurantSettings } from '../types/pos';
import {
  ambienteDeMesa,
  capacidadDeMesa,
  nombreDeMesa,
  useAmbientes,
} from '../lib/ambientes';
import { AnimatedSelect } from './ui/AnimatedSelect';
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
  settings: RestaurantSettings;
  onOpenComandar: (mesaId: string) => void;
  onOpenCaja: () => void;
  onToast: (title: string, subtitle: string) => void;
}

interface ReservaLocal {
  id: string;
  cliente: string;
  telefono: string;
  fecha: string;
  hora: string;
  personas: number;
  mesaId: string;
  notas: string;
  creadaEn: string;
}

type StatusFilter =
  | 'todas'
  | 'libre'
  | 'no_disponible'
  | 'reservada'
  | 'ocupada'
  | 'por_cobrar';

const RESERVAS_KEY = 'chameleon.reservas';
const METODOS: Array<{ id: MetodoPagoApi; label: string }> = [
  { id: 'EFECTIVO', label: 'Efectivo' },
  { id: 'TARJETA', label: 'Tarjeta' },
  { id: 'YAPE', label: 'Yape' },
  { id: 'PLIN', label: 'Plin' },
];

function cargarReservas(): ReservaLocal[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RESERVAS_KEY);
    return raw ? (JSON.parse(raw) as ReservaLocal[]) : [];
  } catch {
    return [];
  }
}

function totalMesa(mesa: ApiMesa): number {
  return mesa.comandas.reduce(
    (acc, comanda) =>
      acc +
      comanda.detalles.reduce(
        (sum, detalle) => sum + Number(detalle.precioUnitario) * detalle.cantidad,
        0,
      ),
    0,
  );
}

export const SalonView: React.FC<SalonViewProps> = ({
  settings,
  onOpenComandar,
  onOpenCaja,
  onToast,
}) => {
  const { bootstrap, mesas, loading, unirMesas, desunirMesas, checkoutMesa } =
    useOperacion();
  const cajaAbierta = Boolean(bootstrap?.caja);
  const ambientesState = useAmbientes();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedAmbienteId, setSelectedAmbienteId] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todas');
  const [showReservasModal, setShowReservasModal] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [showCobrarModal, setShowCobrarModal] = useState(false);
  const [mergeParentId, setMergeParentId] = useState('');
  const [mergeChildId, setMergeChildId] = useState('');
  const [metodo, setMetodo] = useState<MetodoPagoApi>('EFECTIVO');
  const [busy, setBusy] = useState(false);
  const [reservas, setReservas] = useState<ReservaLocal[]>(cargarReservas);

  const [resCliente, setResCliente] = useState('');
  const [resTelefono, setResTelefono] = useState('');
  const [resFecha, setResFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [resHora, setResHora] = useState('20:00');
  const [resPersonas, setResPersonas] = useState(4);
  const [resMesaId, setResMesaId] = useState('');
  const [resNotas, setResNotas] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(RESERVAS_KEY, JSON.stringify(reservas));
    } catch {
      // La terminal puede estar en modo privado: seguimos en memoria.
    }
  }, [reservas]);

  useEffect(() => {
    if (!cajaAbierta && statusFilter === 'libre') setStatusFilter('todas');
    if (cajaAbierta && statusFilter === 'no_disponible') setStatusFilter('todas');
  }, [cajaAbierta, statusFilter]);

  const roots = useMemo(
    () => mesas.filter((mesa) => !mesa.mesaPadreId),
    [mesas],
  );
  const mesaPorId = useMemo(
    () => new Map(mesas.map((mesa) => [mesa.id, mesa])),
    [mesas],
  );

  useEffect(() => {
    if (mesas.length === 0) return;
    if (selectedId && mesaPorId.has(selectedId)) return;
    const activa = mesas.find((mesa) => mesa.estado !== 'LIBRE');
    setSelectedId((activa ?? mesas[0]).id);
  }, [mesas, mesaPorId, selectedId]);

  const selected = selectedId ? mesaPorId.get(selectedId) ?? null : null;
  const raiz = selected
    ? selected.mesaPadreId
      ? mesaPorId.get(selected.mesaPadreId) ?? selected
      : selected
    : null;

  const hijasDe = (mesa: ApiMesa | null): ApiMesa[] =>
    mesa
      ? mesa.mesasHijas
        .map((hija) => mesaPorId.get(hija.id))
        .filter((hija): hija is ApiMesa => Boolean(hija))
      : [];

  const selectedChildren = raiz ? hijasDe(raiz).filter((h) => h.id !== raiz.id) : [];

  const grupo = useMemo(() => {
    if (!raiz) return [] as ApiMesa[];
    return [raiz, ...hijasDe(raiz)];
  }, [raiz, mesaPorId]);

  const grupoComandas = useMemo(
    () => grupo.flatMap((mesa) => mesa.comandas.map((c) => ({ ...c, mesa }))),
    [grupo],
  );

  const grupoTotal = useMemo(
    () => Math.round(grupo.reduce((acc, mesa) => acc + totalMesa(mesa), 0) * 100) / 100,
    [grupo],
  );

  const reservaDeMesa = (mesaId: string) =>
    reservas.find((reserva) => reserva.mesaId === mesaId);

  const estadoMesa = (mesa: ApiMesa): StatusFilter => {
    if (mesa.mesaPadreId) return 'ocupada';
    const total = totalMesa(mesa);
    if (mesa.estado === 'PAGANDO') return 'por_cobrar';
    if (mesa.estado === 'OCUPADA' || total > 0) return 'ocupada';
    if (reservaDeMesa(mesa.id)) return 'reservada';
    // Sin caja abierta no se puede iniciar atención: la mesa deja de estar
    // disponible, salvo que tenga una reserva (que sí se puede registrar).
    if (!cajaAbierta) return 'no_disponible';
    return 'libre';
  };

  const mesasDelAmbiente = useMemo(
    () =>
      selectedAmbienteId === 'todos'
        ? roots
        : roots.filter(
          (mesa) =>
            ambienteDeMesa(ambientesState, mesa.numero)?.id === selectedAmbienteId,
        ),
    [roots, selectedAmbienteId, ambientesState],
  );

  const counts = useMemo(() => {
    const base = {
      todas: mesasDelAmbiente.length,
      libre: 0,
      no_disponible: 0,
      reservada: 0,
      ocupada: 0,
      por_cobrar: 0,
    };
    for (const mesa of mesasDelAmbiente) {
      base[estadoMesa(mesa)] += 1;
    }
    return base;
  }, [mesasDelAmbiente, reservas, cajaAbierta]);

  const filteredTables = useMemo(
    () =>
      statusFilter === 'todas'
        ? mesasDelAmbiente
        : mesasDelAmbiente.filter((mesa) => estadoMesa(mesa) === statusFilter),
    [mesasDelAmbiente, statusFilter, reservas, cajaAbierta],
  );

  const activeReservations = useMemo(() => reservas, [reservas]);

  const handleSelectTable = (mesa: ApiMesa) => {
    setSelectedId(mesa.id);
    setMobileDetailOpen(true);
  };

  const handleTableClick = (mesa: ApiMesa) => {
    if (!cajaAbierta && estadoMesa(mesa) === 'no_disponible') {
      onToast(
        'Caja cerrada',
        'Abre un turno en Caja para habilitar las mesas y tomar pedidos.',
      );
      return;
    }
    handleSelectTable(mesa);
    if (cajaAbierta) onOpenComandar(mesa.id);
  };

  const handleSelectAmbiente = (ambienteId: string) => {
    setSelectedAmbienteId(ambienteId);
    const primera =
      ambienteId === 'todos'
        ? roots[0]
        : roots.find(
          (mesa) =>
            ambienteDeMesa(ambientesState, mesa.numero)?.id === ambienteId,
        );
    if (primera) setSelectedId(primera.id);
  };

  const abrirUnir = (mesa?: ApiMesa | null) => {
    if (!cajaAbierta) {
      onToast(
        'Caja cerrada',
        'Abre un turno en Caja para habilitar las mesas y unir grupos.',
      );
      return;
    }
    const parent = mesa && !mesa.mesaPadreId ? mesa : raiz ?? roots[0];
    const child = roots.find(
      (candidate) =>
        candidate.id !== parent?.id && hijasDe(candidate).length === 0,
    );
    setMergeParentId(parent?.id ?? '');
    setMergeChildId(child?.id ?? '');
    setShowMergeModal(true);
  };

  const abrirReserva = (mesa?: ApiMesa | null) => {
    const target =
      mesa ??
      selected ??
      mesasDelAmbiente.find(
        (m) => m.estado === 'LIBRE' && totalMesa(m) === 0 && !reservaDeMesa(m.id),
      ) ??
      mesasDelAmbiente[0] ??
      roots[0];
    if (target) setResMesaId(target.id);
    setShowReservasModal(true);
  };

  const confirmarUnion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!mergeParentId || !mergeChildId || mergeParentId === mergeChildId) return;
    setBusy(true);
    try {
      await unirMesas(mergeParentId, [mergeChildId]);
      setSelectedId(mergeParentId);
      setShowMergeModal(false);
      onToast(
        'Mesas unidas',
        `${mesaPorId.get(mergeChildId)?.numero ?? ''} ahora forma parte de la mesa ${mesaPorId.get(mergeParentId)?.numero ?? ''
        }.`,
      );
    } catch (error) {
      onToast('No se pudo unir', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const confirmarDesunion = async () => {
    if (!raiz) return;
    setBusy(true);
    try {
      await desunirMesas(raiz.id);
      onToast('Grupo desunido', `La mesa ${raiz.numero} quedó independiente.`);
    } catch (error) {
      onToast('No se pudo desunir', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const confirmarCobro = async () => {
    if (!raiz) return;
    setBusy(true);
    try {
      const venta = await checkoutMesa(raiz.id, metodo);
      onToast(
        'Mesa cobrada',
        `${settings.currencySymbol}${Number(venta.total).toFixed(2)} · ${metodo}. Ya aparece en Caja.`,
      );
      setShowCobrarModal(false);
      setMobileDetailOpen(false);
    } catch (error) {
      onToast('Cobro rechazado', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const crearReserva = (event: React.FormEvent) => {
    event.preventDefault();
    if (!resCliente.trim() || !resMesaId) return;
    const nueva: ReservaLocal = {
      id: crypto.randomUUID(),
      cliente: resCliente.trim(),
      telefono: resTelefono.trim() || 'Sin teléfono',
      fecha: resFecha,
      hora: resHora,
      personas: Math.max(1, resPersonas),
      mesaId: resMesaId,
      notas: resNotas.trim(),
      creadaEn: new Date().toISOString(),
    };
    setReservas((prev) => [nueva, ...prev.filter((r) => r.mesaId !== resMesaId)]);
    setResCliente('');
    setResTelefono('');
    setResNotas('');
    onToast(
      'Reserva registrada',
      `${nueva.cliente} · ${nueva.fecha} ${nueva.hora} · Mesa ${mesaPorId.get(nueva.mesaId)?.numero ?? ''
      }.`,
    );
  };

  const sentarReserva = (reserva: ReservaLocal) => {
    if (!cajaAbierta) {
      onToast(
        'Caja cerrada',
        'La reserva se mantiene. Abre un turno en Caja para sentar a los clientes.',
      );
      return;
    }
    setReservas((prev) => prev.filter((r) => r.id !== reserva.id));
    setShowReservasModal(false);
    onOpenComandar(reserva.mesaId);
  };

  const cancelarReserva = (reserva: ReservaLocal) => {
    setReservas((prev) => prev.filter((r) => r.id !== reserva.id));
    onToast('Reserva cancelada', `La mesa ${mesaPorId.get(reserva.mesaId)?.numero ?? ''} quedó libre.`);
  };

  const formato = (valor: number) =>
    `${settings.currencySymbol} ${valor.toFixed(2)}`;

  const estadoLabel = (mesa: ApiMesa) => {
    if (mesa.mesaPadreId) return `Unida a Mesa ${mesaPorId.get(mesa.mesaPadreId)?.numero ?? ''}`;
    switch (estadoMesa(mesa)) {
      case 'libre':
        return 'Disponible';
      case 'no_disponible':
        return 'No Disponible';
      case 'reservada':
        return 'Reservada';
      case 'ocupada':
        return 'Ocupada';
      default:
        return 'Por cobrar';
    }
  };

  const renderDetalle = (enDrawer: boolean) => (
    <>
      <div className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-[#1c1c1c] shrink-0">
        <h2 className="text-[18px] font-semibold text-[#ffffff] tracking-tight">
          Detalle de Mesa
        </h2>
        <div className="flex items-center gap-2.5">
          {selected && (
            <span className="text-[12.5px] font-medium text-[#a3a3a3]">
              {estadoLabel(selected)}
            </span>
          )}
          {enDrawer && (
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              aria-label="Cerrar detalle de mesa"
              className="w-9 h-9 rounded-full bg-[#1c1c1c] text-[#ffffff] hover:bg-[#2d2d2d] flex items-center justify-center transition-colors"
            >
              <IconClose className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {selected ? (
        <div className="flex-1 flex flex-col justify-between overflow-y-auto p-6 pos-scroll-dark">
          <div className="space-y-4">
            <div className="bg-[#121212] rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-[20px] font-semibold text-[#ffffff]">
                    {nombreDeMesa(ambientesState, selected.numero)}
                  </h3>
                  <p className="text-[13px] text-[#a3a3a3] mt-0.5">
                    {ambienteDeMesa(ambientesState, selected.numero)?.nombre ??
                      'Sin ambiente'}{' '}
                    ·{' '}
                    {capacidadDeMesa(
                      ambientesState,
                      selected.numero,
                      selected.capacidad,
                    )}{' '}
                    personas
                  </p>
                </div>
                <IconTable className="w-5 h-5 text-[#a3a3a3]" />
              </div>

              {!selected.mesaPadreId && selectedChildren.length > 0 && (
                <div className="pt-2.5 border-t border-[#222222]">
                  <p className="text-[11.5px] text-[#a3a3a3] mb-1.5">Mesa Padre de:</p>
                  <div className="flex flex-wrap gap-2">
                    {selectedChildren.map((child) => (
                      <span
                        key={child.id}
                        className="inline-flex items-center gap-2 bg-[#1c1c1c] border border-[#2d2d2d] rounded-lg px-2.5 py-1 text-[12px] text-[#ffffff]"
                      >
                        <span>Mesa {child.numero}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedId(child.id)}
                          className="text-[#a3a3a3] hover:text-[#ffffff] underline"
                        >
                          Ver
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
                    {grupoComandas[0]?.mozo?.nombre ?? settings.defaultWaiter}
                  </span>
                </div>
                <div>
                  <span className="text-[#7a7a7a] block text-[11.5px]">Por cobrar</span>
                  <span className="text-[#ffffff] font-semibold tabular-nums">
                    {formato(grupoTotal)}
                  </span>
                </div>
              </div>
            </div>

            {selected.mesaPadreId && (
              <div className="bg-[#121212] rounded-2xl p-5 space-y-3 border border-[#2d2d2d]">
                <p className="text-[13px] text-[#cccccc]">
                  Esta mesa está unida como <strong className="text-[#ffffff]">Mesa Hija</strong>{' '}
                  de la{' '}
                  <strong className="text-[#ffffff]">
                    Mesa {mesaPorId.get(selected.mesaPadreId)?.numero ?? ''} (Padre)
                  </strong>
                  .
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(selected.mesaPadreId!)}
                    className="py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[12.5px] font-semibold hover:bg-[#e5e5e5] transition-colors"
                  >
                    Ir a Mesa Padre
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmarDesunion()}
                    disabled={busy}
                    className="py-2.5 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[12.5px] font-medium hover:bg-[#3a3a3a] transition-colors disabled:opacity-40"
                  >
                    Separar Mesa
                  </button>
                </div>
              </div>
            )}

            {!selected.mesaPadreId && grupoComandas.length > 0 && (
              <div className="bg-[#121212] rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[12px] text-[#a3a3a3] pb-1.5 border-b border-[#222222]">
                  <span>Consumo en mesa</span>
                  <span className="tabular-nums">
                    {grupoComandas.reduce(
                      (acc, comanda) =>
                        acc +
                        comanda.detalles.reduce((sum, d) => sum + d.cantidad, 0),
                      0,
                    )}{' '}
                    platos
                  </span>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto pos-scroll-dark">
                  {grupoComandas.flatMap((comanda) =>
                    comanda.detalles.map((detalle) => (
                      <div
                        key={detalle.id}
                        className="flex items-center justify-between text-[13px]"
                      >
                        <span className="text-[#ffffff] truncate pr-2">
                          <span className="font-semibold tabular-nums mr-1.5">
                            {detalle.cantidad}×
                          </span>
                          {detalle.plato.nombre}
                        </span>
                        <span className="text-[#cccccc] tabular-nums shrink-0">
                          {formato(Number(detalle.precioUnitario) * detalle.cantidad)}
                        </span>
                      </div>
                    )),
                  )}
                </div>
              </div>
            )}

            {reservaDeMesa(selected.id) && estadoMesa(selected) === 'reservada' && (
              <div className="bg-[#121212] rounded-2xl p-5 space-y-2 border border-[#2d2d2d]">
                <p className="text-[12px] text-[#a3a3a3] font-medium">
                  Reserva Confirmada
                </p>
                <p className="text-[16px] font-semibold text-[#ffffff]">
                  {reservaDeMesa(selected.id)!.cliente}
                </p>
                <p className="text-[13px] text-[#cccccc] tabular-nums">
                  {reservaDeMesa(selected.id)!.fecha} · {reservaDeMesa(selected.id)!.hora} ·{' '}
                  {reservaDeMesa(selected.id)!.personas} comensales
                </p>
                <p className="text-[12.5px] text-[#8f8f8f]">
                  Tel: {reservaDeMesa(selected.id)!.telefono}
                </p>
                {reservaDeMesa(selected.id)!.notas && (
                  <p className="text-[12.5px] text-[#a3a3a3] pt-2 border-t border-[#222222]">
                    {reservaDeMesa(selected.id)!.notas}
                  </p>
                )}
              </div>
            )}
          </div>

          {!selected.mesaPadreId && (
            <div className="pt-5 border-t border-[#1c1c1c] space-y-2.5 mt-4">
              {estadoMesa(selected) === 'no_disponible' && (
                <>
                  <div className="bg-[#121212] rounded-xl p-4 border border-[#2d2d2d]">
                    <p className="text-[13px] font-semibold text-[#ffffff]">
                      Caja cerrada
                    </p>
                    <p className="text-[12px] text-[#a3a3a3] mt-1 leading-relaxed">
                      Esta mesa no está disponible. Abre un turno de caja para
                      habilitarla y tomar pedidos. Mientras tanto puedes dejar una
                      reserva.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenCaja}
                    className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors"
                  >
                    Abrir Caja
                  </button>
                  <button
                    type="button"
                    onClick={() => abrirReserva(selected)}
                    className="w-full py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors flex items-center justify-center gap-1.5"
                  >
                    <IconReservas className="w-4 h-4" />
                    <span>Reservar Mesa</span>
                  </button>
                </>
              )}

              {estadoMesa(selected) === 'libre' && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenComandar(selected.id)}
                    className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors flex items-center justify-center gap-2"
                  >
                    <IconComandar className="w-4 h-4" />
                    <span>Abrir Comanda</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => abrirReserva(selected)}
                      className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <IconReservas className="w-4 h-4" />
                      <span>Reservar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirUnir(selected)}
                      className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <IconMerge className="w-4 h-4" />
                      <span>Unir</span>
                    </button>
                  </div>
                </>
              )}

              {estadoMesa(selected) === 'reservada' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const reserva = reservaDeMesa(selected.id);
                      if (reserva) sentarReserva(reserva);
                      else onOpenComandar(selected.id);
                    }}
                    className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors"
                  >
                    Sentar Clientes y Comandar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reserva = reservaDeMesa(selected.id);
                      if (reserva) cancelarReserva(reserva);
                    }}
                    className="w-full py-3 rounded-xl bg-[#121212] border border-[#2d2d2d] text-[#a3a3a3] text-[13px] font-medium hover:text-[#ffffff] transition-colors"
                  >
                    Cancelar Reserva y Liberar
                  </button>
                </>
              )}

              {(estadoMesa(selected) === 'ocupada' ||
                estadoMesa(selected) === 'por_cobrar') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDetailOpen(false);
                        setShowCobrarModal(true);
                      }}
                      className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors flex items-center justify-center gap-2"
                    >
                      <IconPay className="w-4 h-4" />
                      <span>Cobrar Mesa ({formato(grupoTotal)})</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenComandar(selected.id)}
                        className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors"
                      >
                        Añadir Platos
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirUnir(selected)}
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
    </>
  );

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden relative">
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5]">
        <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#efefef] shrink-0">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight whitespace-nowrap">
              Salón
            </h1>
            <p className="text-[12.5px] sm:text-[13px] text-[#7a7a7a] tabular-nums hidden md:block">
              {cajaAbierta
                ? `${counts.libre} disponibles · ${counts.reservada} reservadas · ${counts.ocupada} ocupadas`
                : `${counts.no_disponible} no disponibles · ${counts.reservada} reservadas · ${counts.ocupada} ocupadas`}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => abrirUnir(selected)}
              disabled={!cajaAbierta}
              className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[12.5px] sm:text-[13px] font-semibold hover:bg-[#e5e5e5] transition-colors flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <IconMerge className="w-4 h-4" />
              <span>Unir Mesas</span>
            </button>

            <button
              type="button"
              onClick={() => abrirReserva(selected)}
              className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] sm:text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
            >
              <IconReservas className="w-4 h-4" />
              <span>
                Reservas{activeReservations.length > 0 ? ` (${activeReservations.length})` : ''}
              </span>
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 pos-scroll-y">
          <section className="bg-[#ffffff] rounded-2xl px-4 sm:px-6 py-4 sm:py-5">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h2 className="text-[16.5px] font-semibold text-[#000000]">
                  Ambientes
                </h2>
                <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                  {selectedAmbienteId === 'todos'
                    ? 'Vista general de todas las zonas del restaurante'
                    : ambientesState.ambientes.find(
                      (ambiente) => ambiente.id === selectedAmbienteId,
                    )?.descripcion}
                </p>
              </div>
              <span className="text-[12.5px] text-[#7a7a7a] tabular-nums">
                {ambientesState.ambientes.length} ambientes
              </span>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto pb-2 pos-scroll-x">
              <button
                type="button"
                onClick={() => handleSelectAmbiente('todos')}
                className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${selectedAmbienteId === 'todos'
                  ? 'bg-[#000000] text-[#ffffff]'
                  : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ececec]'
                  }`}
              >
                Todos ({roots.length})
              </button>

              {ambientesState.ambientes.map((ambiente) => {
                const totalAmbiente = roots.filter(
                  (mesa) =>
                    ambienteDeMesa(ambientesState, mesa.numero)?.id === ambiente.id,
                ).length;
                const activo = selectedAmbienteId === ambiente.id;
                return (
                  <button
                    key={ambiente.id}
                    type="button"
                    onClick={() => handleSelectAmbiente(ambiente.id)}
                    className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${activo
                      ? 'bg-[#000000] text-[#ffffff]'
                      : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ececec]'
                      }`}
                  >
                    {ambiente.nombre} ({totalAmbiente})
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] sm:text-[16.5px] font-semibold text-[#000000]">
                  Distribución de Mesas
                </h2>
                <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                  {cajaAbierta
                    ? 'Pulsa una mesa para abrir Comandar y agregar platos a su cuenta.'
                    : 'Caja cerrada: las mesas están bloqueadas. Puedes registrar reservas sin abrir caja.'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-[#f3f3f3] p-1 rounded-xl overflow-x-auto pos-scroll-x max-w-full">
                {(
                  [
                    { id: 'todas', label: `Todas (${counts.todas})` },
                    ...(cajaAbierta
                      ? [
                        {
                          id: 'libre' as StatusFilter,
                          label: `Disponibles (${counts.libre})`,
                        },
                      ]
                      : [
                        {
                          id: 'no_disponible' as StatusFilter,
                          label: `No disp. (${counts.no_disponible})`,
                        },
                      ]),
                    { id: 'reservada', label: `Reservadas (${counts.reservada})` },
                    { id: 'ocupada', label: `Ocupadas (${counts.ocupada})` },
                    { id: 'por_cobrar', label: `Por cobrar (${counts.por_cobrar})` },
                  ] as { id: StatusFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap transition-colors ${statusFilter === tab.id
                      ? 'bg-[#000000] text-[#ffffff]'
                      : 'text-[#666666] hover:text-[#000000]'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-[13.5px] text-[#7a7a7a]">
                Cargando salón…
              </div>
            ) : filteredTables.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-[15px] font-semibold text-[#000000]">
                  No hay mesas con este filtro
                </p>
                <p className="text-[13px] text-[#7a7a7a] mt-1">
                  Cambia el estado para ver más mesas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {filteredTables.map((table) => {
                  const estado = estadoMesa(table);
                  const children = hijasDe(table);
                  const isSelected = selected?.id === table.id || raiz?.id === table.id;
                  const ocupada = estado === 'ocupada' || estado === 'por_cobrar';
                  const bloqueada = estado === 'no_disponible';
                  const reserva = reservaDeMesa(table.id);

                  const cardBase =
                    estado === 'ocupada'
                      ? 'bg-[#000000] text-[#ffffff] border-[#000000]'
                      : estado === 'por_cobrar'
                        ? 'bg-[#2d2d2d] text-[#ffffff] border-[#2d2d2d]'
                        : estado === 'reservada'
                          ? 'bg-[#ffffff] text-[#000000] border-[#000000]'
                          : estado === 'no_disponible'
                            ? 'bg-[#f1f1f1] text-[#8a8a8a] border-[#e6e6e6] border-dashed'
                            : 'bg-[#f6f6f6] text-[#000000] border-[#e6e6e6] hover:bg-[#eeeeee]';

                  return (
                    <div
                      key={table.id}
                      role="button"
                      tabIndex={bloqueada ? -1 : 0}
                      aria-disabled={bloqueada}
                      onClick={() => handleTableClick(table)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleTableClick(table);
                        }
                      }}
                      className={`rounded-2xl p-4 text-left border transition-all flex flex-col justify-between min-h-[132px] ${bloqueada ? 'cursor-not-allowed' : 'cursor-pointer'
                        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#000000] ${cardBase} ${isSelected ? 'ring-2 ring-offset-2 ring-[#000000]' : ''
                        }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[15.5px] font-semibold block">
                            {nombreDeMesa(ambientesState, table.numero)}
                          </span>
                          <span
                            className={`text-[12px] block mt-0.5 ${bloqueada
                              ? 'text-[#9a9a9a]'
                              : ocupada
                                ? 'text-[#b5b5b5]'
                                : 'text-[#666666]'
                              }`}
                          >
                            {ambienteDeMesa(ambientesState, table.numero)?.nombre ??
                              'Sin ambiente'}
                          </span>
                        </div>
                        <IconTable
                          className={`w-4 h-4 shrink-0 ${bloqueada
                            ? 'text-[#b5b5b5]'
                            : ocupada
                              ? 'text-[#a3a3a3]'
                              : 'text-[#666666]'
                            }`}
                        />
                      </div>

                      <div className="mt-4 pt-3 border-t border-current/10 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`text-[11.5px] font-medium whitespace-nowrap ${bloqueada
                              ? 'text-[#8a8a8a]'
                              : ocupada
                                ? 'text-[#e5e5e5]'
                                : 'text-[#000000]'
                              }`}
                          >
                            {estadoLabel(table)} ·{' '}
                            {capacidadDeMesa(
                              ambientesState,
                              table.numero,
                              table.capacidad,
                            )}{' '}
                            pax
                          </p>
                          <p
                            className={`text-[12px] truncate mt-0.5 ${bloqueada
                              ? 'text-[#9a9a9a]'
                              : ocupada
                                ? 'text-[#a3a3a3]'
                                : 'text-[#666666]'
                              }`}
                          >
                            {children.length > 0
                              ? `Padre de ${children.map((c) => `Mesa ${c.numero}`).join(', ')}`
                              : estado === 'reservada' && reserva
                                ? `${reserva.cliente} · ${reserva.hora}`
                                : ocupada
                                  ? `Mesero: ${table.comandas[0]?.mozo?.nombre ?? settings.defaultWaiter
                                  }`
                                  : bloqueada
                                    ? 'Abre caja para habilitar'
                                    : 'Lista para asignar'}
                          </p>
                        </div>

                        {totalMesa(table) > 0 && (
                          <span className="text-[14px] font-semibold tabular-nums shrink-0">
                            {formato(totalMesa(table))}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {selected && (
          <div className="lg:hidden shrink-0 bg-[#000000] text-[#ffffff] border-t border-[#1c1c1c] px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[#ffffff] truncate">
                {nombreDeMesa(ambientesState, selected.numero)} ·{' '}
                {estadoLabel(selected)}
              </p>
              <p className="text-[12px] text-[#a3a3a3] tabular-nums truncate">
                {ambienteDeMesa(ambientesState, selected.numero)?.nombre ??
                  'Sin ambiente'}
                {grupoTotal > 0
                  ? ` · ${formato(grupoTotal)}`
                  : ` · ${capacidadDeMesa(
                    ambientesState,
                    selected.numero,
                    selected.capacidad,
                  )} pax`}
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

      {mobileDetailOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setMobileDetailOpen(false)}
        />
      )}
      <aside
        className={`${mobileDetailOpen
          ? 'fixed inset-y-0 right-0 z-50 flex w-full max-w-md shadow-2xl'
          : 'hidden'
          } lg:static lg:flex lg:w-[335px] xl:w-[368px] shrink-0 bg-[#000000] text-[#ffffff] flex-col border-l border-[#1a1a1a]`}
      >
        {renderDetalle(mobileDetailOpen)}
      </aside>

      {showMergeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setShowMergeModal(false)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(event) => event.stopPropagation()}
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

            <form onSubmit={(event) => void confirmarUnion(event)} className="p-6 space-y-4">
              <p className="text-[13px] text-[#555555]">
                Selecciona la <strong>Mesa Padre</strong> que concentrará la cuenta y la{' '}
                <strong>Mesa Hija</strong> que se unirá a ella.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-semibold text-[#000000] mb-1.5">
                    Mesa Padre (Principal)
                  </label>
                  <AnimatedSelect
                    value={mergeParentId}
                    onChange={setMergeParentId}
                    ariaLabel="Mesa Padre (Principal)"
                    size="sm"
                    options={roots.map((mesa) => ({
                      value: mesa.id,
                      label: `Mesa ${mesa.numero} · ${formato(totalMesa(mesa))}`,
                    }))}
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#000000] mb-1.5">
                    Mesa Hija (Se une a Padre)
                  </label>
                  <AnimatedSelect
                    value={mergeChildId}
                    onChange={setMergeChildId}
                    ariaLabel="Mesa Hija (se une a Padre)"
                    size="sm"
                    options={roots
                      .filter(
                        (mesa) =>
                          mesa.id !== mergeParentId && hijasDe(mesa).length === 0,
                      )
                      .map((mesa) => ({
                        value: mesa.id,
                        label: `Mesa ${mesa.numero} · ${formato(totalMesa(mesa))}`,
                      }))}
                  />
                </div>
              </div>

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
                  disabled={busy || !mergeChildId || mergeParentId === mergeChildId}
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

      {showReservasModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setShowReservasModal(false)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="bg-[#000000] text-[#ffffff] px-6 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <IconReservas className="w-5 h-5" />
                <h2 className="text-[17px] font-semibold">Reservas del Salón</h2>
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
              <form
                onSubmit={crearReserva}
                className="lg:col-span-2 bg-[#f6f6f6] rounded-2xl p-5 space-y-3 h-fit"
              >
                <h3 className="text-[15px] font-semibold text-[#000000]">Nueva Reserva</h3>

                <div>
                  <label className="block text-[11.5px] text-[#555555] mb-1">Cliente</label>
                  <input
                    type="text"
                    required
                    value={resCliente}
                    onChange={(event) => setResCliente(event.target.value)}
                    placeholder="Nombre completo"
                    className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">Fecha</label>
                    <input
                      type="date"
                      required
                      value={resFecha}
                      onChange={(event) => setResFecha(event.target.value)}
                      className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[12.5px] text-[#000000] tabular-nums focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">Hora</label>
                    <input
                      type="time"
                      required
                      value={resHora}
                      onChange={(event) => setResHora(event.target.value)}
                      className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[12.5px] text-[#000000] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">Mesa</label>
                    <AnimatedSelect
                      value={resMesaId}
                      onChange={setResMesaId}
                      ariaLabel="Mesa de la reserva"
                      size="sm"
                      surface="elevated"
                      options={roots.map((mesa) => ({
                        value: mesa.id,
                        label: `Mesa ${mesa.numero} (${mesa.capacidad} pax)`,
                      }))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#555555] mb-1">Personas</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={resPersonas}
                      onChange={(event) => setResPersonas(Number(event.target.value))}
                      className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11.5px] text-[#555555] mb-1">
                    Teléfono / Notas
                  </label>
                  <input
                    type="text"
                    value={resTelefono}
                    onChange={(event) => setResTelefono(event.target.value)}
                    placeholder="+51 999 000 000"
                    className="w-full bg-[#ffffff] rounded-xl px-3 py-2 text-[13px] text-[#000000] mb-2 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={resNotas}
                    onChange={(event) => setResNotas(event.target.value)}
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
                    {activeReservations.map((reserva) => (
                      <div
                        key={reserva.id}
                        className="bg-[#f6f6f6] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-[14.5px] font-semibold text-[#000000]">
                            {reserva.cliente}
                          </p>
                          <p className="text-[12.5px] text-[#555555] tabular-nums">
                            {reserva.fecha} · {reserva.hora} · {reserva.personas} pax · Mesa{' '}
                            {mesaPorId.get(reserva.mesaId)?.numero ?? ''}
                          </p>
                          {reserva.notas && (
                            <p className="text-[12px] text-[#777777] mt-0.5">{reserva.notas}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => sentarReserva(reserva)}
                            className="px-3.5 py-2 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] font-semibold hover:bg-[#2d2d2d]"
                          >
                            Sentar en Mesa
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelarReserva(reserva)}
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

      {showCobrarModal && selected && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setShowCobrarModal(false)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="bg-[#000000] text-[#ffffff] px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <IconPay className="w-5 h-5" />
                <h2 className="text-[17px] font-semibold">Cobrar Mesa</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCobrarModal(false)}
                className="text-[13px] text-[#a3a3a3] hover:text-[#ffffff]"
              >
                Cerrar
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-[#f6f6f6] rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-[12px] text-[#777777]">Mesa a cobrar</p>
                  <p className="text-[16px] font-semibold text-[#000000]">
                    Mesa {raiz?.numero ?? selected.numero}
                  </p>
                </div>
                <p className="text-[22px] font-bold tabular-nums text-[#000000]">
                  {formato(grupoTotal)}
                </p>
              </div>

              <div>
                <p className="text-[12px] font-semibold text-[#555555] mb-2">
                  Método de pago
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {METODOS.map((opcion) => (
                    <button
                      key={opcion.id}
                      type="button"
                      onClick={() => setMetodo(opcion.id)}
                      className={`py-2.5 rounded-xl text-[12.5px] font-medium transition-colors ${metodo === opcion.id
                        ? 'bg-[#000000] text-[#ffffff]'
                        : 'bg-[#f4f4f4] text-[#333333] hover:bg-[#e9e9e9]'
                        }`}
                    >
                      {opcion.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void confirmarCobro()}
                disabled={busy || grupoTotal <= 0}
                className="w-full py-3.5 rounded-2xl bg-[#000000] text-[#ffffff] text-[14px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-40"
              >
                {busy ? 'Procesando…' : `Confirmar cobro ${formato(grupoTotal)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
