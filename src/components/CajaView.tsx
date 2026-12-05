import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, mensajeError } from '../lib/api';
import { useOperacion } from '../context/OperacionContext';
import type {
  ApiCajaResumen,
  ApiCajaVenta,
  MetodoPagoApi,
} from '../types/api';
import type { RestaurantSettings } from '../types/pos';
import { AnimatedSelect } from './ui/AnimatedSelect';
import {
  IconArrowDown,
  IconArrowUp,
  IconCaja,
  IconCheck,
  IconClose,
  IconDownload,
  IconPay,
  IconPlus,
  IconPrint,
  IconSearch,
  IconTable,
} from './icons/PosIcons';

interface CajaViewProps {
  settings: RestaurantSettings;
  onToast: (title: string, subtitle: string) => void;
  onRefresh?: () => void | Promise<void>;
}

type CajaTab = 'actual' | 'cobros' | 'historial';
type PaymentFilter = 'todos' | MetodoPagoApi;

interface VentaConCaja extends ApiCajaVenta {
  cajaId: string;
  cajaCodigo: string;
  cajaAbiertaEn: string;
  cajaEstado: 'ABIERTA' | 'CERRADA';
}

const METODO_LABEL: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  YAPE: 'Yape',
  PLIN: 'Plin',
};

const TIPO_LABEL: Record<string, string> = {
  APERTURA: 'Apertura',
  VENTA: 'Venta',
  INGRESO: 'Ingreso',
  EGRESO: 'Egreso',
  AJUSTE: 'Ajuste',
  CIERRE: 'Cierre',
};

function fecha(iso: string): string {
  return new Date(iso).toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function soloHora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function codigoCaja(caja: ApiCajaResumen): string {
  const abierta = new Date(caja.abiertaEn);
  const dia = String(abierta.getDate()).padStart(2, '0');
  const mes = String(abierta.getMonth() + 1).padStart(2, '0');
  return `Turno ${dia}/${mes} ${soloHora(caja.abiertaEn)}`;
}

export const CajaView: React.FC<CajaViewProps> = ({
  settings,
  onToast,
  onRefresh,
}) => {
  const [cajas, setCajas] = useState<ApiCajaResumen[]>([]);
  const [actual, setActual] = useState<ApiCajaResumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<CajaTab>('actual');
  const [selectedHistoryId, setSelectedHistoryId] = useState('');
  const [selectedVentaId, setSelectedVentaId] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

  const [apertura, setApertura] = useState('150.00');
  const [openedByInput, setOpenedByInput] = useState(settings.defaultWaiter);
  const [openingNotes, setOpeningNotes] = useState('');
  const [cierre, setCierre] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('todos');
  const [showMovementForm, setShowMovementForm] = useState(false);
  const [movTipo, setMovTipo] = useState<'INGRESO' | 'EGRESO'>('EGRESO');
  const [movMonto, setMovMonto] = useState('');
  const [movDescripcion, setMovDescripcion] = useState('');
  const [printMessage, setPrintMessage] = useState<string | null>(null);
  const [cobrarMesaId, setCobrarMesaId] = useState<string | null>(null);
  const [cobrarMetodo, setCobrarMetodo] = useState<MetodoPagoApi>('EFECTIVO');

  const { mesas, comandas, checkoutMesa, refreshMesas } = useOperacion();

  const money = useCallback(
    (valor: string | number) =>
      `${settings.currencySymbol} ${Number(valor).toFixed(2)}`,
    [settings.currencySymbol],
  );

  const cargar = useCallback(async () => {
    try {
      const [lista, abierta] = await Promise.all([api.cajas(), api.cajaActual()]);
      setCajas(lista.cajas);
      setActual(abierta.caja);
      setSelectedHistoryId((prev) => {
        if (prev && lista.cajas.some((caja) => caja.id === prev)) return prev;
        return lista.cajas.find((caja) => caja.estado === 'CERRADA')?.id ?? '';
      });
    } catch (caught) {
      onToast('No se pudo cargar la caja', mensajeError(caught));
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cerradas = useMemo(
    () => cajas.filter((caja) => caja.estado === 'CERRADA'),
    [cajas],
  );

  const allVentas = useMemo<VentaConCaja[]>(
    () =>
      cajas.flatMap((caja) =>
        caja.ventas.map((venta) => ({
          ...venta,
          cajaId: caja.id,
          cajaCodigo: codigoCaja(caja),
          cajaAbiertaEn: caja.abiertaEn,
          cajaEstado: caja.estado,
        })),
      ),
    [cajas],
  );

  const mesasPendientes = useMemo(() => {
    return mesas
      .filter((mesa) => !mesa.mesaPadreId)
      .map((raiz) => {
        const grupo = [raiz.id, ...raiz.mesasHijas.map((hija) => hija.id)];
        const delGrupo = comandas.filter((comanda) =>
          grupo.includes(comanda.mesaId),
        );
        const total = delGrupo.reduce(
          (acumulado, comanda) =>
            acumulado +
            comanda.detalles.reduce(
              (subtotal, detalle) =>
                subtotal + Number(detalle.precioUnitario) * detalle.cantidad,
              0,
            ),
          0,
        );
        const platos = delGrupo.reduce(
          (acumulado, comanda) =>
            acumulado +
            comanda.detalles.reduce(
              (unidades, detalle) => unidades + detalle.cantidad,
              0,
            ),
          0,
        );
        return {
          id: raiz.id,
          numero: raiz.numero,
          estado: raiz.estado,
          mozo: delGrupo.find((comanda) => comanda.mozo)?.mozo?.nombre ?? 'Salón',
          comandas: delGrupo.length,
          platos,
          total: Math.round(total * 100) / 100,
        };
      })
      .filter((mesa) => mesa.comandas > 0 || mesa.estado !== 'LIBRE')
      .sort((a, b) => a.numero - b.numero);
  }, [mesas, comandas]);

  const mesaCobrando = useMemo(
    () => mesasPendientes.find((mesa) => mesa.id === cobrarMesaId) ?? null,
    [mesasPendientes, cobrarMesaId],
  );

  const viewedCaja = useMemo(() => {
    if (activeTab === 'actual') return actual;
    if (activeTab === 'historial') {
      return (
        cajas.find((caja) => caja.id === selectedHistoryId) ??
        cerradas[0] ??
        null
      );
    }
    return null;
  }, [activeTab, actual, cajas, selectedHistoryId, cerradas]);

  const ventasDelTurno = useMemo(
    () =>
      viewedCaja
        ? allVentas.filter((venta) => venta.cajaId === viewedCaja.id)
        : [],
    [allVentas, viewedCaja],
  );

  const movimientosManuales = useMemo(
    () =>
      (viewedCaja?.movimientos ?? []).filter(
        (mov) => mov.tipo === 'INGRESO' || mov.tipo === 'EGRESO',
      ),
    [viewedCaja],
  );

  const selectedVenta = useMemo(
    () => allVentas.find((venta) => venta.id === selectedVentaId) ?? null,
    [allVentas, selectedVentaId],
  );

  const filteredVentas = useMemo(() => {
    const base = activeTab === 'cobros' ? allVentas : ventasDelTurno;
    const q = searchQuery.trim().toLowerCase();
    return base.filter((venta) => {
      const matchesPayment =
        paymentFilter === 'todos' || venta.metodoPago === paymentFilter;
      const matchesQuery =
        !q ||
        (venta.correlativo ?? '').toLowerCase().includes(q) ||
        (venta.clienteDoc ?? '').toLowerCase().includes(q) ||
        (venta.mozo ?? '').toLowerCase().includes(q) ||
        venta.id.toLowerCase().includes(q) ||
        String(venta.mesaNumero ?? '').includes(q) ||
        `mesa ${venta.mesaNumero ?? ''}`.includes(q);
      return matchesPayment && matchesQuery;
    });
  }, [activeTab, allVentas, ventasDelTurno, searchQuery, paymentFilter]);

  const allCobrosSummary = useMemo(() => {
    const paid = allVentas.reduce((acc, venta) => acc + Number(venta.total), 0);
    return { paid };
  }, [allVentas]);

  const diferenciaPrevista = useMemo(() => {
    if (!actual) return 0;
    const declarado = Number(cierre);
    if (cierre.trim() === '' || Number.isNaN(declarado)) return 0;
    return Math.round((declarado - Number(actual.efectivoEsperado)) * 100) / 100;
  }, [actual, cierre]);

  const countedNumeric =
    cierre.trim() === '' ? Number(actual?.efectivoEsperado ?? 0) : Number(cierre) || 0;

  const handleAbrir = async (event: React.FormEvent) => {
    event.preventDefault();
    const monto = Number(apertura);
    if (Number.isNaN(monto) || monto < 0) {
      onToast('Monto inválido', 'Ingresa un monto de apertura válido.');
      return;
    }
    setBusy(true);
    try {
      await api.abrirCaja({
        montoApertura: monto,
        notas: openingNotes.trim() || undefined,
      });
      setOpeningNotes('');
      await cargar();
      await onRefresh?.();
      onToast('Caja abierta', `Turno iniciado con ${money(monto)}.`);
    } catch (caught) {
      onToast('No se pudo abrir la caja', mensajeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const handleCerrar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actual) return;
    const declarado = Number(cierre);
    if (Number.isNaN(declarado) || declarado < 0) {
      onToast('Monto inválido', 'Ingresa el efectivo contado al cierre.');
      return;
    }
    setBusy(true);
    try {
      await api.cerrarCaja(actual.id, {
        montoCierre: declarado,
        notas: closingNotes.trim() || undefined,
      });
      setCierre('');
      setClosingNotes('');
      setSelectedVentaId(null);
      await cargar();
      await onRefresh?.();
      onToast(
        'Caja cerrada',
        diferenciaPrevista === 0
          ? 'El arqueo cuadra perfectamente.'
          : `Diferencia de ${money(diferenciaPrevista)} registrada.`,
      );
    } catch (caught) {
      onToast('No se pudo cerrar la caja', mensajeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const handleMovimiento = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actual) return;
    const monto = Number(movMonto);
    if (Number.isNaN(monto) || monto <= 0) {
      onToast('Monto inválido', 'Ingresa un monto mayor a cero.');
      return;
    }
    setBusy(true);
    try {
      await api.registrarMovimientoCaja(actual.id, {
        tipo: movTipo,
        monto,
        descripcion: movDescripcion.trim() || undefined,
      });
      setMovMonto('');
      setMovDescripcion('');
      setShowMovementForm(false);
      await cargar();
      onToast(
        movTipo === 'INGRESO' ? 'Ingreso registrado' : 'Egreso registrado',
        `${money(monto)} en caja.`,
      );
    } catch (caught) {
      onToast('No se pudo registrar el movimiento', mensajeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const handleCobrarMesa = async () => {
    if (!mesaCobrando) return;
    setBusy(true);
    try {
      const venta = await checkoutMesa(mesaCobrando.id, cobrarMetodo);
      await Promise.all([cargar(), refreshMesas()]);
      await onRefresh?.();
      setCobrarMesaId(null);
      onToast(
        'Mesa cobrada',
        `Mesa ${mesaCobrando.numero} · ${money(venta.total)} registrado en ${
          METODO_LABEL[cobrarMetodo] ?? cobrarMetodo
        }.`,
      );
    } catch (caught) {
      onToast('No se pudo cobrar la mesa', mensajeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredVentas.length === 0) return;
    const headers = [
      'Turno',
      'Comprobante',
      'Fecha',
      'Hora',
      'Mesa',
      'Cliente',
      'DNI_RUC',
      'Mozo',
      'Metodo',
      'Total',
    ];
    const rows = filteredVentas.map((venta) => [
      venta.cajaCodigo,
      venta.correlativo ?? venta.id.slice(0, 8),
      fecha(venta.vendidaEn),
      soloHora(venta.vendidaEn),
      venta.mesaNumero ? `Mesa ${venta.mesaNumero}` : '',
      'Cliente varios',
      venta.clienteDoc ?? '',
      venta.mozo ?? '',
      METODO_LABEL[venta.metodoPago] ?? venta.metodoPago,
      Number(venta.total).toFixed(2),
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chameleon-${
      activeTab === 'cobros' ? 'cobros' : viewedCaja?.id.slice(0, 6) ?? 'caja'
    }-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const abrirVenta = (ventaId: string) => {
    setSelectedVentaId(ventaId);
    setPrintMessage(null);
    setMobilePanelOpen(true);
  };

  const abrirPanelMovil = () => {
    setSelectedVentaId(null);
    setMobilePanelOpen(true);
  };

  const imprimirVenta = () => {
    if (!selectedVenta) return;
    setPrintMessage(
      `Ticket ${
        selectedVenta.correlativo ?? selectedVenta.id.slice(0, 8)
      } enviado a la cola de impresión.`,
    );
    window.setTimeout(() => setPrintMessage(null), 3000);
  };

  const renderRightPanel = () => (
    <>
      <div className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-[#1c1c1c] shrink-0">
        <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#ffffff] tracking-tight truncate">
          {selectedVenta
            ? `Cobro ${selectedVenta.correlativo ?? selectedVenta.id.slice(0, 8)}`
            : viewedCaja?.estado === 'ABIERTA'
            ? 'Arqueo y Cierre de Caja'
            : 'Resumen de Turno'}
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          {selectedVenta && (
            <button
              type="button"
              onClick={imprimirVenta}
              title="Imprimir comprobante"
              aria-label="Imprimir comprobante"
              className="w-9 h-9 rounded-full bg-[#2d2d2d] text-[#ffffff] hover:bg-[#3a3a3a] flex items-center justify-center transition-colors"
            >
              <IconPrint className="w-4 h-4" />
            </button>
          )}
          {selectedVenta && (
            <button
              type="button"
              onClick={() => {
                setSelectedVentaId(null);
                setPrintMessage(null);
              }}
              className="text-[12.5px] text-[#a3a3a3] hover:text-[#ffffff] underline underline-offset-4 px-1.5"
            >
              Volver
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobilePanelOpen(false)}
            aria-label="Cerrar panel"
            className="lg:hidden w-9 h-9 rounded-full bg-[#1f1f1f] text-[#ffffff] flex items-center justify-center hover:bg-[#2d2d2d]"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {selectedVenta ? (
        <div className="flex-1 flex flex-col justify-between overflow-y-auto p-5 sm:p-6 pos-scroll-dark">
          <div className="space-y-3">
            <div className="text-[13px] text-[#a3a3a3] pb-3 border-b border-[#1c1c1c]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[#ffffff] font-semibold">
                  {selectedVenta.mesaNumero
                    ? `Mesa ${selectedVenta.mesaNumero}`
                    : 'Venta directa'}{' '}
                  · {selectedVenta.cajaCodigo}
                </p>
                <span className="text-[11.5px] text-[#a3a3a3]">
                  {METODO_LABEL[selectedVenta.metodoPago] ?? selectedVenta.metodoPago}
                </span>
              </div>
              {selectedVenta.clienteDoc && (
                <p className="text-[12px] text-[#cccccc] tabular-nums mt-0.5">
                  DNI / RUC: {selectedVenta.clienteDoc}
                </p>
              )}
              <p className="mt-1 tabular-nums text-[12px]">
                {fecha(selectedVenta.vendidaEn)} · {selectedVenta.mozo ?? 'Sin mozo'}
              </p>
              <p className="mt-0.5 text-[11.5px] text-[#777777]">
                {settings.businessName} · RUC {settings.taxId}
              </p>
            </div>

            {printMessage && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#121212] border border-[#2d2d2d] text-[12.5px] text-[#ffffff]">
                {printMessage}
              </div>
            )}

            <div className="space-y-2">
              {selectedVenta.detalles.map((detalle) => (
                <div
                  key={detalle.id}
                  className="bg-[#121212] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#ffffff] truncate">
                      {detalle.plato.nombre}
                    </p>
                    <p className="text-[12px] text-[#8f8f8f] tabular-nums">
                      {detalle.cantidad} × {money(detalle.precioUnitario)}
                    </p>
                    {detalle.notas && (
                      <p className="text-[11.5px] text-[#777777] mt-0.5">
                        {detalle.notas}
                      </p>
                    )}
                  </div>
                  <span className="text-[13.5px] font-semibold tabular-nums shrink-0">
                    {money(detalle.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#1c1c1c] space-y-4 mt-4">
            <div className="space-y-2 text-[13px]">
              <div className="flex justify-between pt-2 border-t border-[#2d2d2d] text-[15px] font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{money(selectedVenta.total)}</span>
              </div>
              <div className="pt-2 border-t border-[#1c1c1c] space-y-1 text-[12px]">
                {selectedVenta.pagos.map((pago, index) => (
                  <div
                    key={`${selectedVenta.id}-${index}`}
                    className="flex justify-between text-[#8f8f8f]"
                  >
                    <span>{METODO_LABEL[pago.metodoPago] ?? pago.metodoPago}</span>
                    <span className="text-[#cccccc] tabular-nums">
                      {money(pago.monto)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={imprimirVenta}
              className="w-full py-3 rounded-xl bg-[#ffffff] text-[#000000] font-semibold text-[13.5px] hover:bg-[#e9e9e9] transition-colors"
            >
              Imprimir Ticket
            </button>
          </div>
        </div>
      ) : viewedCaja && viewedCaja.estado === 'ABIERTA' ? (
        <form
          onSubmit={(event) => void handleCerrar(event)}
          className="flex-1 flex flex-col justify-between overflow-y-auto p-5 sm:p-6 pos-scroll-dark space-y-4"
        >
          <div className="space-y-4">
            <div className="bg-[#121212] rounded-2xl p-4 space-y-2 text-[13px]">
              <div className="flex justify-between text-[#a3a3a3]">
                <span>Fondo inicial</span>
                <span className="text-[#ffffff] tabular-nums">
                  {money(viewedCaja.montoApertura)}
                </span>
              </div>
              <div className="flex justify-between text-[#a3a3a3]">
                <span>+ Ventas en efectivo</span>
                <span className="text-[#ffffff] tabular-nums">
                  {money(viewedCaja.efectivoVentas)}
                </span>
              </div>
              <div className="flex justify-between text-[#a3a3a3]">
                <span>+ Ingresos / - Egresos</span>
                <span className="text-[#ffffff] tabular-nums">
                  {money(Number(viewedCaja.ingresos) - Number(viewedCaja.egresos))}
                </span>
              </div>
              <div className="pt-2.5 border-t border-[#2d2d2d] flex justify-between text-[14.5px] font-semibold">
                <span>Efectivo esperado</span>
                <span className="tabular-nums">
                  {money(viewedCaja.efectivoEsperado)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                Efectivo contado en gaveta ({settings.currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cierre}
                onChange={(event) => setCierre(event.target.value)}
                placeholder={Number(viewedCaja.efectivoEsperado).toFixed(2)}
                className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-3 text-[15px] font-semibold text-[#ffffff] tabular-nums placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
              />
            </div>

            <div className="bg-[#121212] rounded-2xl p-4 flex items-center justify-between text-[13.5px]">
              <span className="text-[#a3a3a3]">Diferencia de arqueo</span>
              <span className="font-semibold tabular-nums text-[#ffffff]">
                {diferenciaPrevista === 0
                  ? `Cuadrado (${money(0)})`
                  : `${diferenciaPrevista > 0 ? '+' : ''}${money(diferenciaPrevista)}`}
              </span>
            </div>

            <div>
              <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                Observaciones de cierre
              </label>
              <textarea
                rows={2}
                value={closingNotes}
                onChange={(event) => setClosingNotes(event.target.value)}
                placeholder="Comentarios del arqueo..."
                className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff] resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors shrink-0 disabled:opacity-50"
          >
            {busy ? 'Cerrando…' : 'Cerrar Caja'}
          </button>
        </form>
      ) : viewedCaja ? (
        <div className="flex-1 p-5 sm:p-6 space-y-4 text-[13px] overflow-y-auto pos-scroll-dark">
          <div className="bg-[#121212] rounded-2xl p-5 space-y-2.5">
            <p className="text-[16px] font-semibold text-[#ffffff]">
              {codigoCaja(viewedCaja)} · Cerrada
            </p>
            <p className="text-[#a3a3a3] tabular-nums">
              Cierre: {viewedCaja.cerradaEn ? fecha(viewedCaja.cerradaEn) : '—'}
            </p>
            <p className="text-[#a3a3a3]">Responsable: {viewedCaja.usuario.nombre}</p>
          </div>

          <div className="bg-[#121212] rounded-2xl p-5 space-y-2.5 tabular-nums">
            <div className="flex justify-between text-[#a3a3a3]">
              <span>Esperado en efectivo</span>
              <span className="text-[#ffffff]">{money(viewedCaja.efectivoEsperado)}</span>
            </div>
            <div className="flex justify-between text-[#a3a3a3]">
              <span>Contado al cierre</span>
              <span className="text-[#ffffff] font-semibold">
                {money(viewedCaja.montoCierre ?? 0)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#2d2d2d] flex justify-between font-semibold">
              <span>Diferencia</span>
              <span>
                {Number(viewedCaja.diferencia ?? 0) === 0
                  ? 'Cuadrado'
                  : money(viewedCaja.diferencia ?? 0)}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center p-6 text-center text-[#777777] text-[13.5px]">
          {activeTab === 'cobros'
            ? 'Selecciona cualquier cobro para ver su comprobante y el detalle de platos.'
            : 'Apertura una caja para visualizar el arqueo y el cierre del turno.'}
        </div>
      )}
    </>
  );

  const renderVentas = (list: VentaConCaja[], emptyMessage: string) => {
    if (list.length === 0) {
      return (
        <div className="px-6 py-12 text-center">
          <div className="w-11 h-11 rounded-2xl bg-[#f3f3f3] text-[#000000] flex items-center justify-center mx-auto mb-3">
            <IconCaja className="w-5 h-5" />
          </div>
          <p className="text-[14.5px] font-semibold text-[#000000]">
            Sin mesas cobradas
          </p>
          <p className="text-[13px] text-[#7a7a7a] mt-1">{emptyMessage}</p>
        </div>
      );
    }

    return (
      <>
        <div className="md:hidden divide-y divide-[#efefef]">
          {list.map((venta) => {
            const isSelected = selectedVentaId === venta.id;
            return (
              <button
                key={venta.id}
                type="button"
                onClick={() => abrirVenta(venta.id)}
                className={`w-full text-left p-4 transition-colors flex flex-col gap-2 ${
                  isSelected ? 'bg-[#f2f2f2]' : 'bg-[#ffffff] hover:bg-[#fafafa]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[14px] font-semibold text-[#000000] tabular-nums block">
                      {venta.correlativo ?? venta.id.slice(0, 8)}
                    </span>
                    <span className="text-[12px] text-[#666666]">
                      {venta.mesaNumero ? `Mesa ${venta.mesaNumero}` : 'Venta directa'}
                      {activeTab === 'cobros' ? ` · ${venta.cajaCodigo}` : ''}
                    </span>
                  </div>
                  <span className="text-[14.5px] font-bold text-[#000000] tabular-nums shrink-0">
                    {money(venta.total)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[12px] text-[#555555]">
                  <span className="truncate">
                    {venta.detalles.length} platos
                    {venta.clienteDoc ? ` · ${venta.clienteDoc}` : ''}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {METODO_LABEL[venta.metodoPago] ?? venta.metodoPago} ·{' '}
                    {soloHora(venta.vendidaEn)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#efefef] text-[12px] font-semibold text-[#7a7a7a]">
                <th className="py-3 px-5">Comprobante</th>
                <th className="py-3 px-4">Fecha / Hora</th>
                <th className="py-3 px-4">Mesa</th>
                <th className="py-3 px-4">Cliente / Doc.</th>
                {activeTab === 'cobros' && <th className="py-3 px-4">Turno</th>}
                <th className="py-3 px-4">Método</th>
                <th className="py-3 px-4">Platos</th>
                <th className="py-3 px-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f2f2] text-[13.5px]">
              {list.map((venta) => {
                const isSelected = selectedVentaId === venta.id;
                return (
                  <tr
                    key={venta.id}
                    onClick={() => abrirVenta(venta.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#f2f2f2]' : 'hover:bg-[#fafafa]'
                    }`}
                  >
                    <td className="py-3 px-5 whitespace-nowrap">
                      <span className="font-semibold text-[#000000] tabular-nums block">
                        {venta.correlativo ?? venta.id.slice(0, 8)}
                      </span>
                      <span className="text-[11.5px] text-[#777777]">Venta</span>
                    </td>
                    <td className="py-3 px-4 text-[#555555] tabular-nums whitespace-nowrap">
                      {activeTab === 'cobros'
                        ? `${fecha(venta.vendidaEn)}`
                        : soloHora(venta.vendidaEn)}
                    </td>
                    <td className="py-3 px-4 text-[#000000] whitespace-nowrap">
                      {venta.mesaNumero ? `Mesa ${venta.mesaNumero}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-[#555555] whitespace-nowrap">
                      <span className="text-[#000000] block">Cliente varios</span>
                      {venta.clienteDoc && (
                        <span className="text-[11.5px] text-[#777777] tabular-nums">
                          Doc: {venta.clienteDoc}
                        </span>
                      )}
                    </td>
                    {activeTab === 'cobros' && (
                      <td className="py-3 px-4 text-[#555555] tabular-nums whitespace-nowrap">
                        {venta.cajaCodigo}
                      </td>
                    )}
                    <td className="py-3 px-4 text-[#555555] whitespace-nowrap">
                      {METODO_LABEL[venta.metodoPago] ?? venta.metodoPago}
                    </td>
                    <td className="py-3 px-4 text-[#555555] tabular-nums whitespace-nowrap">
                      {venta.detalles.length}
                    </td>
                    <td className="py-3 px-5 text-right font-semibold text-[#000000] tabular-nums whitespace-nowrap">
                      {money(venta.total)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#f5f5f5] text-[#7a7a7a] text-[13.5px]">
        Cargando caja…
      </div>
    );
  }

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden relative">
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5]">
        <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#efefef] shrink-0">
          <div className="flex items-baseline justify-between sm:justify-start gap-3">
            <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight">
              Caja
            </h1>
            <p className="text-[12.5px] sm:text-[13px] text-[#7a7a7a] truncate">
              {actual
                ? `Turno abierto · ${codigoCaja(actual)} (${actual.usuario.nombre})`
                : 'Sin turno abierto'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto pos-scroll-x pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredVentas.length === 0}
              className="px-3.5 py-2 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] sm:text-[13px] font-medium hover:bg-[#2d2d2d] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 disabled:hover:bg-[#000000]"
            >
              <IconDownload className="w-4 h-4" />
              <span className="hidden sm:inline">Exportar CSV</span>
              <span className="sm:hidden">CSV</span>
            </button>

            <div className="flex items-center gap-1 bg-[#f3f3f3] p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('actual');
                  setSelectedVentaId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'actual'
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                Turno Actual
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('cobros');
                  setSelectedVentaId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'cobros'
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                Cobros ({allVentas.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('historial');
                  setSelectedVentaId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'historial'
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                Turnos ({cerradas.length})
              </button>
            </div>

          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 pos-scroll-y">
          {activeTab === 'cobros' && (
            <>
              <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#000000]">
                      Mesas Cobradas y Comprobantes
                    </h2>
                    <p className="text-[12.5px] text-[#7a7a7a] tabular-nums mt-0.5">
                      Cobrado total: {money(allCobrosSummary.paid)} · {allVentas.length}{' '}
                      tickets
                    </p>
                  </div>

                  <div className="flex items-center bg-[#f3f3f3] rounded-full px-4 py-2.5 w-full md:w-72">
                    <IconSearch className="w-4 h-4 text-[#777777] shrink-0 mr-2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Serie, DNI/RUC, mesa o mozo..."
                      className="bg-transparent text-[13px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none w-full"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pos-scroll-x pb-0.5">
                  {(
                    ['todos', 'EFECTIVO', 'TARJETA', 'YAPE', 'PLIN'] as PaymentFilter[]
                  ).map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentFilter(pm)}
                      className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        paymentFilter === pm
                          ? 'bg-[#000000] text-[#ffffff]'
                          : 'bg-[#f5f5f5] text-[#555555] hover:bg-[#eaeaea] hover:text-[#000000]'
                      }`}
                    >
                      {pm === 'todos' ? 'Todos los pagos' : METODO_LABEL[pm] ?? pm}
                    </button>
                  ))}
                </div>
              </section>

              <section className="bg-[#ffffff] rounded-2xl overflow-hidden">
                {renderVentas(
                  filteredVentas,
                  'Los pagos procesados desde Cobrar Mesa en el Salón aparecerán aquí.',
                )}
              </section>
            </>
          )}

          {activeTab === 'historial' && (
            <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[15.5px] font-semibold text-[#000000]">
                  Turnos de Caja Cerrados
                </h2>
                {viewedCaja && (
                  <button
                    type="button"
                    onClick={abrirPanelMovil}
                    className="lg:hidden text-[12.5px] font-semibold text-[#000000] underline underline-offset-4"
                  >
                    Ver Arqueo
                  </button>
                )}
              </div>

              {cerradas.length === 0 ? (
                <p className="text-[13px] text-[#7a7a7a]">
                  Aún no hay cierres de caja registrados.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {cerradas.map((caja) => {
                    const isSelected = viewedCaja?.id === caja.id;
                    return (
                      <button
                        key={caja.id}
                        type="button"
                        onClick={() => {
                          setSelectedHistoryId(caja.id);
                          setSelectedVentaId(null);
                        }}
                        className={`text-left rounded-2xl p-4 border transition-colors ${
                          isSelected
                            ? 'bg-[#000000] text-[#ffffff] border-[#000000]'
                            : 'bg-[#f6f6f6] text-[#000000] border-[#e6e6e6] hover:bg-[#eeeeee]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[14.5px] font-semibold tabular-nums">
                            {codigoCaja(caja)}
                          </span>
                          <span
                            className={`text-[12px] tabular-nums ${
                              isSelected ? 'text-[#cccccc]' : 'text-[#666666]'
                            }`}
                          >
                            {caja.usuario.nombre}
                          </span>
                        </div>
                        <p
                          className={`text-[12px] mt-1 tabular-nums ${
                            isSelected ? 'text-[#a3a3a3]' : 'text-[#7a7a7a]'
                          }`}
                        >
                          {fecha(caja.abiertaEn)}
                        </p>
                        <div className="mt-3 pt-2.5 border-t border-current/10 flex items-center justify-between text-[12.5px] tabular-nums">
                          <span>Contado: {money(caja.montoCierre ?? 0)}</span>
                          <span>
                            Dif: {Number(caja.diferencia ?? 0) >= 0 ? '+' : ''}
                            {money(caja.diferencia ?? 0)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'actual' && !actual && (
            <section className="bg-[#ffffff] rounded-2xl p-5 sm:p-8 max-w-2xl">
              <div className="w-12 h-12 rounded-2xl bg-[#000000] text-[#ffffff] flex items-center justify-center mb-4">
                <IconCaja className="w-5 h-5" />
              </div>
              <h2 className="text-[18px] font-semibold text-[#000000]">
                Aperturar Caja
              </h2>
              <p className="text-[13.5px] text-[#666666] mt-1">
                Inicia un nuevo turno registrando el fondo inicial en gaveta para
                almacenar las mesas cobradas, movimientos e ingresos del servicio.
              </p>

              <form onSubmit={(event) => void handleAbrir(event)} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                      Fondo inicial ({settings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      required
                      value={apertura}
                      onChange={(event) => setApertura(event.target.value)}
                      className="w-full bg-[#f6f6f6] rounded-xl px-4 py-3 text-[15px] font-semibold text-[#000000] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#000000]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                      Responsable de apertura
                    </label>
                    <input
                      type="text"
                      required
                      value={openedByInput}
                      onChange={(event) => setOpenedByInput(event.target.value)}
                      className="w-full bg-[#f6f6f6] rounded-xl px-4 py-3 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                    Notas de apertura (opcional)
                  </label>
                  <input
                    type="text"
                    value={openingNotes}
                    onChange={(event) => setOpeningNotes(event.target.value)}
                    placeholder="Ej. Cambio completo en monedas y billetes de baja denominación"
                    className="w-full bg-[#f6f6f6] rounded-xl px-4 py-3 text-[14px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[#000000] text-[#ffffff] text-[14px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-50"
                >
                  {busy ? 'Abriendo…' : 'Aperturar Caja Ahora'}
                </button>
              </form>
            </section>
          )}

          {viewedCaja && (
            <>
              <section className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
                  <div>
                    <h2 className="text-[15.5px] sm:text-[16px] font-semibold text-[#000000]">
                      Resumen del Turno
                    </h2>
                    <p className="text-[12px] sm:text-[12.5px] text-[#7a7a7a] mt-0.5">
                      El efectivo esperado en gaveta es el indicador principal; el resto
                      desglosa la operación.
                    </p>
                  </div>
                  <span className="text-[12px] font-semibold text-[#000000] tabular-nums">
                    {codigoCaja(viewedCaja)}
                  </span>
                </div>

                <div className="bg-[#000000] text-[#ffffff] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <span className="text-[12.5px] text-[#a3a3a3] font-medium">
                        Efectivo Esperado · Caja
                      </span>
                      <p className="text-[30px] font-bold tracking-tight tabular-nums mt-1.5">
                        {money(viewedCaja.efectivoEsperado)}
                      </p>
                      <p className="text-[12px] text-[#a3a3a3] mt-1.5 tabular-nums">
                        Fondo inicial: {money(viewedCaja.montoApertura)}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-4 sm:gap-8 text-[11.5px] tabular-nums sm:text-right">
                      <div>
                        <p className="text-[#a3a3a3]">Ventas efectivo</p>
                        <p className="text-[#ffffff] font-semibold mt-0.5">
                          {money(viewedCaja.efectivoVentas)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#a3a3a3]">Ingresos</p>
                        <p className="text-[#ffffff] font-semibold mt-0.5">
                          +{money(viewedCaja.ingresos)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#a3a3a3]">Egresos</p>
                        <p className="text-[#ffffff] font-semibold mt-0.5">
                          -{money(viewedCaja.egresos)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {viewedCaja.estado === 'ABIERTA' && (
                    <button
                      type="button"
                      onClick={abrirPanelMovil}
                      className="lg:hidden w-full py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors"
                    >
                      Realizar Cierre de Caja
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5">
                    <span className="text-[12.5px] text-[#666666] font-medium">
                      Cobrado en Turno
                    </span>
                    <p className="text-[22px] font-bold tracking-tight tabular-nums mt-1.5">
                      {money(viewedCaja.totalVentas)}
                    </p>
                    <p className="text-[12px] text-[#666666] mt-1.5 tabular-nums">
                      {viewedCaja.tickets} mesas / comprobantes válidos
                    </p>
                  </div>

                  <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5">
                    <span className="text-[12.5px] text-[#666666] font-medium">
                      Desglose por Métodos
                    </span>
                    <div className="mt-2 space-y-1 text-[12.5px] tabular-nums">
                      {viewedCaja.porMetodo.length === 0 ? (
                        <p className="text-[12.5px] text-[#8a8a8a]">Sin ventas aún.</p>
                      ) : (
                        viewedCaja.porMetodo.map((metodo) => (
                          <div key={metodo.metodoPago} className="flex justify-between">
                            <span className="text-[#666666]">
                              {METODO_LABEL[metodo.metodoPago] ?? metodo.metodoPago}
                            </span>
                            <span className="font-semibold">{money(metodo.total)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5 flex flex-col justify-between">
                    <div>
                      <span className="text-[12.5px] text-[#666666] font-medium">
                        Movimientos de Gaveta
                      </span>
                      <div className="mt-2 space-y-1 text-[12.5px] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#666666]">Ingresos</span>
                          <span className="font-semibold">
                            +{money(viewedCaja.ingresos)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#666666]">Egresos</span>
                          <span className="font-semibold">
                            -{money(viewedCaja.egresos)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {viewedCaja.estado === 'ABIERTA' && (
                      <button
                        type="button"
                        onClick={() => setShowMovementForm((prev) => !prev)}
                        className="mt-3 text-[12.5px] font-semibold text-[#000000] underline underline-offset-4 text-left hover:text-[#555555]"
                      >
                        {showMovementForm
                          ? 'Ocultar formulario'
                          : '+ Registrar ingreso / egreso'}
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {viewedCaja.estado === 'ABIERTA' && (
                <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[15.5px] sm:text-[16px] font-semibold text-[#000000]">
                        Mesas con Consumo Pendiente
                      </h2>
                      <p className="text-[12px] sm:text-[12.5px] text-[#7a7a7a] mt-0.5 tabular-nums">
                        {mesasPendientes.length === 0
                          ? 'No hay mesas ocupadas pendientes de cobro.'
                          : `${mesasPendientes.length} ${
                              mesasPendientes.length === 1 ? 'mesa lista' : 'mesas listas'
                            } para cobrar`}
                      </p>
                    </div>
                    {mesasPendientes.length > 0 && (
                      <span className="text-[12.5px] font-semibold text-[#000000] tabular-nums">
                        Pendiente:{' '}
                        {money(
                          mesasPendientes.reduce(
                            (total, mesa) => total + mesa.total,
                            0,
                          ),
                        )}
                      </span>
                    )}
                  </div>

                  {mesasPendientes.length === 0 ? (
                    <div className="rounded-xl bg-[#f6f6f6] px-4 py-3 text-[12.5px] text-[#777777]">
                      Las mesas ocupadas y sus comandas entregadas aparecerán aquí
                      para finiquitar el turno.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                      {mesasPendientes.map((mesa) => (
                        <div
                          key={mesa.id}
                          className="rounded-2xl border border-[#ececec] bg-[#fafafa] p-4 flex flex-col gap-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-9 h-9 rounded-xl bg-[#000000] text-[#ffffff] flex items-center justify-center shrink-0">
                                <IconTable className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[14.5px] font-semibold text-[#000000] truncate">
                                  Mesa {mesa.numero}
                                </p>
                                <p className="text-[12px] text-[#777777] truncate">
                                  {mesa.mozo} · {mesa.platos}{' '}
                                  {mesa.platos === 1 ? 'plato' : 'platos'}
                                </p>
                              </div>
                            </div>
                            <span className="text-[15px] font-bold text-[#000000] tabular-nums shrink-0">
                              {money(mesa.total)}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setCobrarMesaId(mesa.id);
                              setCobrarMetodo('EFECTIVO');
                            }}
                            className="w-full py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] font-semibold hover:bg-[#2d2d2d] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <IconPay className="w-4 h-4" />
                            Cobrar Mesa
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {showMovementForm && viewedCaja.estado === 'ABIERTA' && (
                <form
                  onSubmit={(event) => void handleMovimiento(event)}
                  className="bg-[#ffffff] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[12px] text-[#666666] mb-1">
                      Tipo de movimiento
                    </label>
                    <AnimatedSelect
                      value={movTipo}
                      onChange={(value) =>
                        setMovTipo(value as 'INGRESO' | 'EGRESO')
                      }
                      ariaLabel="Tipo de movimiento"
                      options={[
                        { value: 'EGRESO', label: 'Egreso de efectivo' },
                        { value: 'INGRESO', label: 'Ingreso de efectivo' },
                      ]}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[12px] text-[#666666] mb-1">
                      Monto ({settings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      required
                      value={movMonto}
                      onChange={(event) => setMovMonto(event.target.value)}
                      placeholder="15.00"
                      className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] tabular-nums focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[12px] text-[#666666] mb-1">
                      Motivo / detalle
                    </label>
                    <input
                      type="text"
                      value={movDescripcion}
                      onChange={(event) => setMovDescripcion(event.target.value)}
                      placeholder="Ej. Pago a proveedor o reposición de cambio"
                      className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <IconPlus className="w-4 h-4" />
                      <span>Guardar</span>
                    </button>
                  </div>
                </form>
              )}

              <section className="bg-[#ffffff] rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-[#efefef] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[15.5px] sm:text-[16px] font-semibold text-[#000000]">
                        Mesas Cobradas y Comprobantes — {codigoCaja(viewedCaja)}
                      </h2>
                      <p className="text-[12px] sm:text-[12.5px] text-[#7a7a7a] mt-0.5 tabular-nums">
                        Apertura: {fecha(viewedCaja.abiertaEn)} · Selecciona un cobro
                        para ver su detalle
                      </p>
                    </div>
                    <span className="text-[12.5px] font-semibold text-[#000000] tabular-nums">
                      {filteredVentas.length} comprobantes
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center bg-[#f3f3f3] rounded-full px-3.5 py-2 w-full sm:w-64">
                      <IconSearch className="w-4 h-4 text-[#777777] shrink-0 mr-2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Buscar mesa, serie o doc..."
                        className="bg-transparent text-[13px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none w-full"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pos-scroll-x pb-0.5 sm:pb-0">
                      {(
                        ['todos', 'EFECTIVO', 'TARJETA', 'YAPE', 'PLIN'] as PaymentFilter[]
                      ).map((pm) => (
                        <button
                          key={pm}
                          type="button"
                          onClick={() => setPaymentFilter(pm)}
                          className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                            paymentFilter === pm
                              ? 'bg-[#000000] text-[#ffffff]'
                              : 'bg-[#f5f5f5] text-[#555555] hover:bg-[#eaeaea] hover:text-[#000000]'
                          }`}
                        >
                          {pm === 'todos' ? 'Todos' : METODO_LABEL[pm] ?? pm}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {renderVentas(
                  filteredVentas,
                  'Todavía no hay mesas cobradas en este turno de caja.',
                )}

                {movimientosManuales.length > 0 && (
                  <div className="px-4 sm:px-6 py-4 border-t border-[#efefef] bg-[#fafafa]">
                    <p className="text-[12.5px] font-semibold text-[#000000] mb-2.5">
                      Movimientos manuales de caja
                    </p>
                    <div className="space-y-2">
                      {movimientosManuales.map((mov) => (
                        <div
                          key={mov.id}
                          className="flex items-center justify-between gap-3 text-[13px] bg-[#ffffff] rounded-xl px-3.5 py-2.5 border border-[#efefef]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-[#f3f3f3] text-[#000000] flex items-center justify-center shrink-0">
                              {mov.tipo === 'INGRESO' ? (
                                <IconArrowDown className="w-3.5 h-3.5" />
                              ) : (
                                <IconArrowUp className="w-3.5 h-3.5" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[#000000] font-medium truncate">
                                {mov.descripcion || TIPO_LABEL[mov.tipo] || mov.tipo}
                              </p>
                              <p className="text-[11.5px] text-[#777777] tabular-nums">
                                {TIPO_LABEL[mov.tipo] ?? mov.tipo} · {fecha(mov.creadoEn)}
                              </p>
                            </div>
                          </div>
                          <span className="font-semibold text-[#000000] tabular-nums shrink-0">
                            {mov.tipo === 'INGRESO' ? '+' : '-'}
                            {money(mov.monto)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      {mesaCobrando && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setCobrarMesaId(null)}
        >
          <div
            className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="bg-[#000000] text-[#ffffff] px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <IconPay className="w-5 h-5" />
                <h2 className="text-[17px] font-semibold">Cobrar Mesa</h2>
              </div>
              <button
                type="button"
                onClick={() => setCobrarMesaId(null)}
                className="text-[13px] text-[#a3a3a3] hover:text-[#ffffff]"
              >
                Cerrar
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-2xl bg-[#f6f6f6] p-4">
                <p className="text-[15px] font-semibold">Mesa {mesaCobrando.numero}</p>
                <p className="text-[12.5px] text-[#666666] mt-0.5">
                  {mesaCobrando.mozo} · {mesaCobrando.platos}{' '}
                  {mesaCobrando.platos === 1 ? 'plato' : 'platos'}
                </p>
                <p className="text-[24px] font-bold tabular-nums mt-2">
                  {money(mesaCobrando.total)}
                </p>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#555555] mb-1.5">
                  Método de pago
                </label>
                <AnimatedSelect
                  value={cobrarMetodo}
                  onChange={(value) => setCobrarMetodo(value as MetodoPagoApi)}
                  ariaLabel="Método de pago"
                  options={[
                    { value: 'EFECTIVO', label: 'Efectivo' },
                    { value: 'TARJETA', label: 'Tarjeta' },
                    { value: 'YAPE', label: 'Yape' },
                    { value: 'PLIN', label: 'Plin' },
                  ]}
                />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCobrarMesa()}
                className="w-full py-3 rounded-2xl bg-[#000000] text-[#ffffff] text-[14px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <IconCheck className="w-4 h-4" />
                {busy ? 'Procesando…' : `Confirmar cobro · ${money(mesaCobrando.total)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      <aside className="hidden lg:flex w-[335px] xl:w-[368px] shrink-0 bg-[#000000] text-[#ffffff] flex-col border-l border-[#1a1a1a]">
        {renderRightPanel()}
      </aside>

      {mobilePanelOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60 flex justify-end"
          onClick={() => setMobilePanelOpen(false)}
        >
          <aside
            className="w-full max-w-md h-full bg-[#000000] text-[#ffffff] flex flex-col shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            {renderRightPanel()}
          </aside>
        </div>
      )}
    </div>
  );
};
