import React, { useMemo, useState } from 'react';
import {
  CashSession,
  Invoice,
  InvoiceStatus,
  PaymentMethod,
  RestaurantSettings,
} from '../types/pos';
import {
  IconArrowDown,
  IconArrowUp,
  IconCaja,
  IconCheck,
  IconClose,
  IconDownload,
  IconFacturas,
  IconPlus,
  IconPrint,
  IconSearch,
} from './icons/PosIcons';

interface CajaViewProps {
  cashSessions: CashSession[];
  invoices: Invoice[];
  settings: RestaurantSettings;
  onOpenCashSession: (payload: {
    openingAmount: number;
    openedBy: string;
    openingNotes?: string;
  }) => void;
  onCloseCashSession: (payload: {
    sessionId: string;
    countedClosingAmount: number;
    closedBy: string;
    closingNotes?: string;
  }) => void;
  onAddCashMovement: (
    sessionId: string,
    payload: { type: 'ingreso' | 'retiro'; amount: number; reason: string }
  ) => void;
  onUpdateInvoiceStatus: (invoiceId: string, status: InvoiceStatus) => void;
}

type CajaTab = 'actual' | 'cobros' | 'historial';
type StatusFilter = 'todas' | InvoiceStatus;
type PaymentFilter = 'todos' | PaymentMethod;

export const CajaView: React.FC<CajaViewProps> = ({
  cashSessions,
  invoices,
  settings,
  onOpenCashSession,
  onCloseCashSession,
  onAddCashMovement,
  onUpdateInvoiceStatus,
}) => {
  const [activeTab, setActiveTab] = useState<CajaTab>('actual');
  const activeSession = useMemo(
    () => cashSessions.find((s) => s.status === 'abierta') || null,
    [cashSessions]
  );
  const closedSessions = useMemo(
    () => cashSessions.filter((s) => s.status === 'cerrada'),
    [cashSessions]
  );

  const [selectedHistoryId, setSelectedHistoryId] = useState<string>(
    closedSessions[0]?.id ?? ''
  );
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

  // Filters for Cobros
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todas');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('todos');
  const [printMessage, setPrintMessage] = useState<string | null>(null);

  // Open register form
  const [openingAmountInput, setOpeningAmountInput] = useState('150.00');
  const [openedByInput, setOpenedByInput] = useState(settings.defaultWaiter);
  const [openingNotesInput, setOpeningNotesInput] = useState('');

  // Close register form
  const [countedClosingInput, setCountedClosingInput] = useState('');
  const [closingNotesInput, setClosingNotesInput] = useState('');

  // Cash movement inline form
  const [showMovementForm, setShowMovementForm] = useState(false);
  const [movType, setMovType] = useState<'ingreso' | 'retiro'>('retiro');
  const [movAmount, setMovAmount] = useState('');
  const [movReason, setMovReason] = useState('');

  const viewedSession: CashSession | null =
    activeTab === 'actual'
      ? activeSession
      : activeTab === 'historial'
      ? closedSessions.find((s) => s.id === selectedHistoryId) ||
        closedSessions[0] ||
        null
      : null;

  const sessionMetrics = useMemo(() => {
    if (!viewedSession) return null;

    const sessionInvoices = invoices.filter(
      (inv) => inv.cashSessionId === viewedSession.id
    );
    const validInvoices = sessionInvoices.filter((inv) => inv.status !== 'anulada');

    const totalSales = validInvoices.reduce((acc, inv) => acc + inv.total, 0);
    const cashSales = validInvoices
      .filter((inv) => inv.paymentMethod === 'Efectivo')
      .reduce((acc, inv) => acc + inv.total, 0);
    const cardSales = validInvoices
      .filter((inv) => inv.paymentMethod === 'Tarjeta')
      .reduce((acc, inv) => acc + inv.total, 0);
    const walletSales = validInvoices
      .filter((inv) => inv.paymentMethod === 'Billetera')
      .reduce((acc, inv) => acc + inv.total, 0);

    const ingresos = viewedSession.movements
      .filter((m) => m.type === 'ingreso')
      .reduce((acc, m) => acc + m.amount, 0);
    const retiros = viewedSession.movements
      .filter((m) => m.type === 'retiro')
      .reduce((acc, m) => acc + m.amount, 0);

    const expectedCash =
      viewedSession.openingAmount + cashSales + ingresos - retiros;

    return {
      sessionInvoices,
      validCount: validInvoices.length,
      totalSales,
      cashSales,
      cardSales,
      walletSales,
      ingresos,
      retiros,
      expectedCash,
    };
  }, [viewedSession, invoices]);

  // Filtered invoices for current shift or all cobros tab
  const filteredSessionInvoices = useMemo(() => {
    const base =
      activeTab === 'cobros'
        ? invoices
        : sessionMetrics?.sessionInvoices ?? [];
    const q = searchQuery.trim().toLowerCase();
    return base.filter((inv) => {
      const matchesStatus =
        activeTab !== 'cobros' ||
        statusFilter === 'todas' ||
        inv.status === statusFilter;
      const matchesPayment =
        paymentFilter === 'todos' || inv.paymentMethod === paymentFilter;
      const matchesQuery =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.documentType.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        (inv.customerDocument &&
          inv.customerDocument.toLowerCase().includes(q)) ||
        inv.orderNumber.toLowerCase().includes(q) ||
        `mesa ${inv.tableNumber}`.includes(q);
      return matchesStatus && matchesPayment && matchesQuery;
    });
  }, [activeTab, invoices, sessionMetrics, searchQuery, statusFilter, paymentFilter]);

  const allCobrosSummary = useMemo(() => {
    const paid = invoices
      .filter((i) => i.status === 'pagada')
      .reduce((acc, i) => acc + i.total, 0);
    const pending = invoices
      .filter((i) => i.status === 'pendiente')
      .reduce((acc, i) => acc + i.total, 0);
    return { paid, pending };
  }, [invoices]);

  const selectedInvoice = useMemo(() => {
    if (!selectedInvoiceId) return null;
    return invoices.find((i) => i.id === selectedInvoiceId) || null;
  }, [selectedInvoiceId, invoices]);

  const formatMoney = (val: number) =>
    `${settings.currencySymbol} ${val.toFixed(2)}`;

  const formatDateTime = (iso: string) => {
    const d = new Date(iso);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}.${mm}.${d.getFullYear()} · ${hh}:${min}`;
  };

  const getCashSessionCode = (cashSessionId?: string) => {
    if (!cashSessionId) return 'Sin turno';
    const found = cashSessions.find((s) => s.id === cashSessionId);
    return found ? found.code : cashSessionId;
  };

  const getStatusText = (status: InvoiceStatus) => {
    if (status === 'pagada') return 'Cobrada';
    if (status === 'pendiente') return 'Pendiente';
    return 'Anulada';
  };

  const handleSelectInvoice = (invoiceId: string) => {
    setSelectedInvoiceId(invoiceId);
    setPrintMessage(null);
    setMobilePanelOpen(true);
  };

  const handleOpenClosePanelMobile = () => {
    setSelectedInvoiceId(null);
    setMobilePanelOpen(true);
  };

  const handleOpenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(openingAmountInput);
    if (Number.isNaN(parsed) || parsed < 0) return;
    onOpenCashSession({
      openingAmount: parsed,
      openedBy: openedByInput.trim() || settings.defaultWaiter,
      openingNotes: openingNotesInput.trim() || undefined,
    });
    setOpeningNotesInput('');
  };

  const handleCloseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !sessionMetrics) return;
    const counted =
      countedClosingInput.trim() === ''
        ? sessionMetrics.expectedCash
        : parseFloat(countedClosingInput);
    if (Number.isNaN(counted) || counted < 0) return;

    onCloseCashSession({
      sessionId: activeSession.id,
      countedClosingAmount: counted,
      closedBy: settings.defaultWaiter,
      closingNotes: closingNotesInput.trim() || undefined,
    });
    setCountedClosingInput('');
    setClosingNotesInput('');
    setSelectedInvoiceId(null);
    setMobilePanelOpen(false);
  };

  const handleMovementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    const amt = parseFloat(movAmount);
    if (Number.isNaN(amt) || amt <= 0 || !movReason.trim()) return;
    onAddCashMovement(activeSession.id, {
      type: movType,
      amount: amt,
      reason: movReason.trim(),
    });
    setMovAmount('');
    setMovReason('');
    setShowMovementForm(false);
  };

  const handleExportCsv = () => {
    const listToExport =
      activeTab === 'cobros'
        ? filteredSessionInvoices
        : sessionMetrics?.sessionInvoices ?? [];
    if (listToExport.length === 0) return;

    const headers = [
      'Caja',
      'Tipo',
      'Comprobante',
      'Orden',
      'Fecha',
      'Hora',
      'Mesa',
      'Cliente',
      'DNI_RUC',
      'Metodo',
      'Efectivo Recibido',
      'Vuelto',
      'Subtotal',
      'IGV',
      'Total',
      'Estado',
    ];
    const rows = listToExport.map((inv) => [
      getCashSessionCode(inv.cashSessionId),
      inv.documentType,
      inv.invoiceNumber,
      inv.orderNumber,
      inv.dateFormatted,
      inv.timeFormatted,
      `Mesa ${inv.tableNumber}`,
      inv.customerName,
      inv.customerDocument || '',
      inv.paymentMethod,
      inv.cashReceived != null ? inv.cashReceived.toFixed(2) : '',
      inv.changeAmount != null ? inv.changeAmount.toFixed(2) : '',
      inv.subtotal.toFixed(2),
      inv.tax.toFixed(2),
      inv.total.toFixed(2),
      inv.status,
    ]);

    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix =
      activeTab === 'cobros'
        ? 'cobros'
        : viewedSession?.code.toLowerCase() ?? 'caja';
    link.download = `chameleon-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (!selectedInvoice) return;
    setPrintMessage(
      `${selectedInvoice.documentType} ${selectedInvoice.invoiceNumber} enviado a cola de impresión.`
    );
    window.setTimeout(() => setPrintMessage(null), 3000);
  };

  const countedNumeric =
    countedClosingInput.trim() === ''
      ? sessionMetrics?.expectedCash ?? 0
      : parseFloat(countedClosingInput) || 0;
  const liveDifference = sessionMetrics
    ? countedNumeric - sessionMetrics.expectedCash
    : 0;

  const renderRightPanelContent = () => (
    <>
      <div className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-[#1c1c1c] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#ffffff] tracking-tight truncate">
            {selectedInvoice
              ? `Cobro ${selectedInvoice.invoiceNumber}`
              : viewedSession?.status === 'abierta'
              ? 'Arqueo y Cierre de Caja'
              : 'Resumen de Turno'}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedInvoice && (
            <>
              <button
                type="button"
                onClick={handlePrint}
                title="Imprimir comprobante"
                aria-label="Imprimir comprobante"
                className="w-9 h-9 rounded-full bg-[#2d2d2d] text-[#ffffff] hover:bg-[#3a3a3a] flex items-center justify-center transition-colors"
              >
                <IconPrint className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedInvoiceId(null);
                  setPrintMessage(null);
                }}
                className="text-[12.5px] text-[#a3a3a3] hover:text-[#ffffff] underline underline-offset-4 px-1.5"
              >
                Volver
              </button>
            </>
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

      {selectedInvoice ? (
        <div className="flex-1 flex flex-col justify-between overflow-y-auto p-5 sm:p-6 pos-scroll-dark">
          <div className="space-y-3">
            <div className="text-[13px] text-[#a3a3a3] pb-3 border-b border-[#1c1c1c]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[#ffffff] font-semibold">
                  Mesa {selectedInvoice.tableNumber} · {selectedInvoice.customerName}
                </p>
                <span className="text-[11.5px] text-[#a3a3a3]">
                  {selectedInvoice.documentType}
                </span>
              </div>
              {selectedInvoice.customerDocument && (
                <p className="text-[12px] text-[#cccccc] tabular-nums mt-0.5">
                  DNI / RUC: {selectedInvoice.customerDocument}
                </p>
              )}
              <p className="mt-1 tabular-nums text-[12px]">
                {selectedInvoice.dateFormatted} · {selectedInvoice.timeFormatted} ·{' '}
                {selectedInvoice.paymentMethod} ·{' '}
                {getCashSessionCode(selectedInvoice.cashSessionId)}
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
              {selectedInvoice.items.map((item) => (
                <div
                  key={`${selectedInvoice.id}-${item.menuItemId}`}
                  className="bg-[#121212] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#ffffff] truncate">
                      {item.name}
                    </p>
                    <p className="text-[12px] text-[#8f8f8f] tabular-nums">
                      {item.quantity} × {formatMoney(item.price)}
                    </p>
                  </div>
                  <span className="text-[13.5px] font-semibold tabular-nums shrink-0">
                    {formatMoney(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#1c1c1c] space-y-4 mt-4">
            <div className="space-y-2 text-[13px]">
              <div className="flex justify-between text-[#a3a3a3]">
                <span>Subtotal</span>
                <span className="text-[#ffffff] tabular-nums">
                  {formatMoney(selectedInvoice.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#a3a3a3]">
                <span>IGV / Impuesto ({selectedInvoice.taxRate}%)</span>
                <span className="text-[#ffffff] tabular-nums">
                  {formatMoney(selectedInvoice.tax)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#2d2d2d] text-[15px] font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(selectedInvoice.total)}</span>
              </div>
              {selectedInvoice.paymentMethod === 'Efectivo' &&
                selectedInvoice.cashReceived != null && (
                  <div className="pt-2 border-t border-[#1c1c1c] space-y-1 text-[12px]">
                    <div className="flex justify-between text-[#8f8f8f]">
                      <span>Efectivo recibido</span>
                      <span className="text-[#cccccc] tabular-nums">
                        {formatMoney(selectedInvoice.cashReceived)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#8f8f8f]">
                      <span>Vuelto entregado</span>
                      <span className="text-[#cccccc] tabular-nums">
                        {formatMoney(selectedInvoice.changeAmount ?? 0)}
                      </span>
                    </div>
                  </div>
                )}
            </div>

            <div className="space-y-2.5">
              {selectedInvoice.status === 'pendiente' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInvoiceStatus(selectedInvoice.id, 'pagada')
                  }
                  className="w-full py-3 rounded-xl bg-[#ffffff] text-[#000000] font-semibold text-[13.5px] hover:bg-[#e9e9e9] transition-colors"
                >
                  Marcar como Cobrada
                </button>
              )}

              {selectedInvoice.status !== 'anulada' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors"
                  >
                    Imprimir Ticket
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateInvoiceStatus(selectedInvoice.id, 'anulada')
                    }
                    className="py-3 rounded-xl bg-[#121212] border border-[#2d2d2d] text-[#a3a3a3] text-[13px] font-medium hover:text-[#ffffff] hover:border-[#444444] transition-colors"
                  >
                    Anular
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInvoiceStatus(selectedInvoice.id, 'pagada')
                  }
                  className="w-full py-3 rounded-xl bg-[#2d2d2d] text-[#ffffff] text-[13px] font-medium hover:bg-[#3a3a3a] transition-colors"
                >
                  Restaurar Comprobante
                </button>
              )}
            </div>
          </div>
        </div>
      ) : viewedSession && sessionMetrics ? (
        viewedSession.status === 'abierta' ? (
          <form
            onSubmit={handleCloseSubmit}
            className="flex-1 flex flex-col justify-between overflow-y-auto p-5 sm:p-6 pos-scroll-dark space-y-4"
          >
            <div className="space-y-4">
              <div className="bg-[#121212] rounded-2xl p-4 space-y-2 text-[13px]">
                <div className="flex justify-between text-[#a3a3a3]">
                  <span>Fondo inicial</span>
                  <span className="text-[#ffffff] tabular-nums">
                    {formatMoney(viewedSession.openingAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-[#a3a3a3]">
                  <span>+ Ventas en efectivo</span>
                  <span className="text-[#ffffff] tabular-nums">
                    {formatMoney(sessionMetrics.cashSales)}
                  </span>
                </div>
                <div className="flex justify-between text-[#a3a3a3]">
                  <span>+ Ingresos / - Retiros</span>
                  <span className="text-[#ffffff] tabular-nums">
                    {formatMoney(sessionMetrics.ingresos - sessionMetrics.retiros)}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-[#2d2d2d] flex justify-between text-[14.5px] font-semibold">
                  <span>Efectivo esperado</span>
                  <span className="tabular-nums">
                    {formatMoney(sessionMetrics.expectedCash)}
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
                  value={countedClosingInput}
                  onChange={(e) => setCountedClosingInput(e.target.value)}
                  placeholder={sessionMetrics.expectedCash.toFixed(2)}
                  className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-3 text-[15px] font-semibold text-[#ffffff] tabular-nums placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff]"
                />
              </div>

              <div className="bg-[#121212] rounded-2xl p-4 flex items-center justify-between text-[13.5px]">
                <span className="text-[#a3a3a3]">Diferencia de arqueo</span>
                <span className="font-semibold tabular-nums text-[#ffffff]">
                  {liveDifference === 0
                    ? `Cuadrado (${formatMoney(0)})`
                    : `${liveDifference > 0 ? '+' : ''}${formatMoney(liveDifference)}`}
                </span>
              </div>

              <div>
                <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                  Observaciones de cierre
                </label>
                <textarea
                  rows={2}
                  value={closingNotesInput}
                  onChange={(e) => setClosingNotesInput(e.target.value)}
                  placeholder="Comentarios del arqueo..."
                  className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[13px] text-[#ffffff] placeholder:text-[#666666] focus:outline-none focus:border-[#ffffff] resize-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors shrink-0"
            >
              Cerrar Caja
            </button>
          </form>
        ) : (
          <div className="flex-1 p-5 sm:p-6 space-y-4 text-[13px] overflow-y-auto pos-scroll-dark">
            <div className="bg-[#121212] rounded-2xl p-5 space-y-2.5">
              <p className="text-[16px] font-semibold text-[#ffffff]">
                {viewedSession.code} · Cerrada
              </p>
              <p className="text-[#a3a3a3] tabular-nums">
                Cierre: {viewedSession.closedAt ? formatDateTime(viewedSession.closedAt) : '—'}
              </p>
              <p className="text-[#a3a3a3]">
                Responsable: {viewedSession.closedBy || viewedSession.openedBy}
              </p>
            </div>

            <div className="bg-[#121212] rounded-2xl p-5 space-y-2.5 tabular-nums">
              <div className="flex justify-between text-[#a3a3a3]">
                <span>Esperado en efectivo</span>
                <span className="text-[#ffffff]">
                  {formatMoney(viewedSession.expectedClosingAmount ?? sessionMetrics.expectedCash)}
                </span>
              </div>
              <div className="flex justify-between text-[#a3a3a3]">
                <span>Contado al cierre</span>
                <span className="text-[#ffffff] font-semibold">
                  {formatMoney(viewedSession.countedClosingAmount ?? 0)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#2d2d2d] flex justify-between font-semibold">
                <span>Diferencia</span>
                <span>
                  {(viewedSession.difference ?? 0) === 0
                    ? 'Cuadrado'
                    : formatMoney(viewedSession.difference ?? 0)}
                </span>
              </div>
            </div>

            {viewedSession.closingNotes && (
              <div className="bg-[#121212] rounded-2xl p-4 text-[#a3a3a3]">
                <p className="text-[11.5px] text-[#777777] mb-1">Notas de cierre</p>
                <p className="text-[#ffffff]">{viewedSession.closingNotes}</p>
              </div>
            )}
          </div>
        )
      ) : (
        <div className="flex-1 flex items-center justify-center p-6 text-center text-[#777777] text-[13.5px]">
          {activeTab === 'cobros'
            ? 'Selecciona cualquier cobro del listado para ver su comprobante, platos e imprimir o anular.'
            : 'Apertura una caja para visualizar el arqueo y el cierre del turno.'}
        </div>
      )}
    </>
  );

  const renderInvoicesCollection = (list: Invoice[], emptyMessage: string) => {
    if (list.length === 0) {
      return (
        <div className="px-6 py-12 text-center">
          <div className="w-11 h-11 rounded-2xl bg-[#f3f3f3] text-[#000000] flex items-center justify-center mx-auto mb-3">
            <IconFacturas className="w-5 h-5" />
          </div>
          <p className="text-[14.5px] font-semibold text-[#000000]">
            Sin comprobantes registrados
          </p>
          <p className="text-[13px] text-[#7a7a7a] mt-1">{emptyMessage}</p>
        </div>
      );
    }

    return (
      <>
        {/* Mobile Card List (< md) */}
        <div className="md:hidden divide-y divide-[#efefef]">
          {list.map((inv) => {
            const isSelected = selectedInvoiceId === inv.id;
            return (
              <button
                key={inv.id}
                type="button"
                onClick={() => handleSelectInvoice(inv.id)}
                className={`w-full text-left p-4 transition-colors flex flex-col gap-2 ${
                  isSelected ? 'bg-[#f2f2f2]' : 'bg-[#ffffff] hover:bg-[#fafafa]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[14px] font-semibold text-[#000000] tabular-nums block">
                      {inv.invoiceNumber}
                    </span>
                    <span className="text-[12px] text-[#666666]">
                      {inv.documentType} · Mesa {inv.tableNumber}
                      {activeTab === 'cobros'
                        ? ` · ${getCashSessionCode(inv.cashSessionId)}`
                        : ''}
                    </span>
                  </div>
                  <span className="text-[14.5px] font-bold text-[#000000] tabular-nums shrink-0">
                    {formatMoney(inv.total)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[12px] text-[#555555]">
                  <span className="truncate">
                    {inv.customerName}
                    {inv.customerDocument ? ` (${inv.customerDocument})` : ''}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {inv.paymentMethod} · {inv.timeFormatted} ·{' '}
                    <span
                      className={
                        inv.status === 'anulada'
                          ? 'line-through text-[#888888]'
                          : 'font-medium text-[#000000]'
                      }
                    >
                      {getStatusText(inv.status)}
                    </span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Desktop Table (>= md) */}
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
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f2f2] text-[13.5px]">
              {list.map((inv) => {
                const isSelected = selectedInvoiceId === inv.id;
                return (
                  <tr
                    key={inv.id}
                    onClick={() => handleSelectInvoice(inv.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#f2f2f2]' : 'hover:bg-[#fafafa]'
                    }`}
                  >
                    <td className="py-3 px-5 whitespace-nowrap">
                      <span className="font-semibold text-[#000000] tabular-nums block">
                        {inv.invoiceNumber}
                      </span>
                      <span className="text-[11.5px] text-[#777777]">
                        {inv.documentType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#555555] tabular-nums whitespace-nowrap">
                      {activeTab === 'cobros'
                        ? `${inv.dateFormatted} · ${inv.timeFormatted}`
                        : inv.timeFormatted}
                    </td>
                    <td className="py-3 px-4 text-[#000000] whitespace-nowrap">
                      Mesa {inv.tableNumber}
                    </td>
                    <td className="py-3 px-4 text-[#555555] whitespace-nowrap">
                      <span className="text-[#000000] block">{inv.customerName}</span>
                      {inv.customerDocument && (
                        <span className="text-[11.5px] text-[#777777] tabular-nums">
                          Doc: {inv.customerDocument}
                        </span>
                      )}
                    </td>
                    {activeTab === 'cobros' && (
                      <td className="py-3 px-4 text-[#555555] tabular-nums whitespace-nowrap">
                        {getCashSessionCode(inv.cashSessionId)}
                      </td>
                    )}
                    <td className="py-3 px-4 text-[#555555] whitespace-nowrap">
                      {inv.paymentMethod}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium ${
                          inv.status === 'pagada'
                            ? 'text-[#000000]'
                            : inv.status === 'pendiente'
                            ? 'text-[#555555]'
                            : 'text-[#999999] line-through'
                        }`}
                      >
                        {inv.status === 'pagada' && (
                          <IconCheck className="w-3.5 h-3.5" />
                        )}
                        <span>{getStatusText(inv.status)}</span>
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right font-semibold text-[#000000] tabular-nums whitespace-nowrap">
                      {formatMoney(inv.total)}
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

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden relative">
      {/* Center Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5]">
        {/* Top Header */}
        <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#efefef] shrink-0">
          <div className="flex items-baseline justify-between sm:justify-start gap-3">
            <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight">
              Caja
            </h1>
            <p className="text-[12.5px] sm:text-[13px] text-[#7a7a7a] truncate">
              {activeSession
                ? `Turno abierto · ${activeSession.code} (${activeSession.openedBy})`
                : 'Sin turno abierto'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto pos-scroll-x pb-0.5 sm:pb-0">
            <div className="flex items-center gap-1 bg-[#f3f3f3] p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('actual');
                  setSelectedInvoiceId(null);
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
                  setSelectedInvoiceId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'cobros'
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                Cobros ({invoices.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('historial');
                  setSelectedInvoiceId(null);
                  if (!selectedHistoryId && closedSessions[0]) {
                    setSelectedHistoryId(closedSessions[0].id);
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'historial'
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                Turnos ({closedSessions.length})
              </button>
            </div>

            {((viewedSession && sessionMetrics) || activeTab === 'cobros') && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] sm:text-[13px] font-medium hover:bg-[#2d2d2d] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <IconDownload className="w-4 h-4" />
                <span className="hidden sm:inline">Exportar CSV</span>
                <span className="sm:hidden">CSV</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 pos-scroll-y">
          {/* TAB: TODOS LOS COBROS */}
          {activeTab === 'cobros' && (
            <>
              <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#000000]">
                      Mesas Cobradas y Comprobantes
                    </h2>
                    <p className="text-[12.5px] text-[#7a7a7a] tabular-nums mt-0.5">
                      Cobrado total: {formatMoney(allCobrosSummary.paid)}
                      {allCobrosSummary.pending > 0
                        ? ` · Pendiente: ${formatMoney(allCobrosSummary.pending)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center bg-[#f3f3f3] rounded-full px-4 py-2.5 w-full md:w-72">
                    <IconSearch className="w-4 h-4 text-[#777777] shrink-0 mr-2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Serie, DNI/RUC, mesa o cliente..."
                      className="bg-transparent text-[13px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  <div className="flex items-center gap-1 bg-[#f3f3f3] p-1 rounded-xl overflow-x-auto pos-scroll-x">
                    {(
                      [
                        { id: 'todas', label: 'Todas' },
                        { id: 'pagada', label: 'Cobradas' },
                        { id: 'pendiente', label: 'Pendientes' },
                        { id: 'anulada', label: 'Anuladas' },
                      ] as { id: StatusFilter; label: string }[]
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                          statusFilter === tab.id
                            ? 'bg-[#000000] text-[#ffffff]'
                            : 'text-[#666666] hover:text-[#000000]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pos-scroll-x pb-0.5 sm:pb-0">
                    {(
                      ['todos', 'Efectivo', 'Tarjeta', 'Billetera'] as PaymentFilter[]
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
                        {pm === 'todos' ? 'Todos los pagos' : pm}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="bg-[#ffffff] rounded-2xl overflow-hidden">
                {renderInvoicesCollection(
                  filteredSessionInvoices,
                  'Los pagos procesados desde Cobrar Mesa en Salón o Comandar aparecerán aquí.'
                )}
              </section>
            </>
          )}

          {/* TAB: HISTORIAL DE TURNOS */}
          {activeTab === 'historial' && (
            <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[15.5px] font-semibold text-[#000000]">
                  Turnos de Caja Cerrados
                </h2>
                {viewedSession && (
                  <button
                    type="button"
                    onClick={handleOpenClosePanelMobile}
                    className="lg:hidden text-[12.5px] font-semibold text-[#000000] underline underline-offset-4"
                  >
                    Ver Arqueo
                  </button>
                )}
              </div>
              {closedSessions.length === 0 ? (
                <p className="text-[13px] text-[#7a7a7a]">
                  Aún no hay cierres de caja registrados.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {closedSessions.map((session) => {
                    const isSelected = viewedSession?.id === session.id;
                    return (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => {
                          setSelectedHistoryId(session.id);
                          setSelectedInvoiceId(null);
                        }}
                        className={`text-left rounded-2xl p-4 border transition-colors ${
                          isSelected
                            ? 'bg-[#000000] text-[#ffffff] border-[#000000]'
                            : 'bg-[#f6f6f6] text-[#000000] border-[#e6e6e6] hover:bg-[#eeeeee]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[14.5px] font-semibold tabular-nums">
                            {session.code}
                          </span>
                          <span
                            className={`text-[12px] tabular-nums ${
                              isSelected ? 'text-[#cccccc]' : 'text-[#666666]'
                            }`}
                          >
                            {session.closedBy || session.openedBy}
                          </span>
                        </div>
                        <p
                          className={`text-[12px] mt-1 tabular-nums ${
                            isSelected ? 'text-[#a3a3a3]' : 'text-[#7a7a7a]'
                          }`}
                        >
                          {formatDateTime(session.openedAt)}
                        </p>
                        <div className="mt-3 pt-2.5 border-t border-current/10 flex items-center justify-between text-[12.5px] tabular-nums">
                          <span>Contado: {formatMoney(session.countedClosingAmount ?? 0)}</span>
                          <span>
                            Dif: {(session.difference ?? 0) >= 0 ? '+' : ''}
                            {formatMoney(session.difference ?? 0)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* CLOSED STATE IN ACTUAL TAB -> APERTURA DE CAJA */}
          {activeTab === 'actual' && !activeSession && (
            <section className="bg-[#ffffff] rounded-2xl p-5 sm:p-8 max-w-2xl">
              <div className="w-12 h-12 rounded-2xl bg-[#000000] text-[#ffffff] flex items-center justify-center mb-4">
                <IconCaja className="w-5 h-5" />
              </div>
              <h2 className="text-[18px] font-semibold text-[#000000]">
                Aperturar Caja
              </h2>
              <p className="text-[13.5px] text-[#666666] mt-1">
                Inicia un nuevo turno registrando el fondo inicial en gaveta para almacenar las mesas cobradas, movimientos e ingresos del servicio.
              </p>

              <form onSubmit={handleOpenSubmit} className="mt-6 space-y-4">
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
                      value={openingAmountInput}
                      onChange={(e) => setOpeningAmountInput(e.target.value)}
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
                      onChange={(e) => setOpenedByInput(e.target.value)}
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
                    value={openingNotesInput}
                    onChange={(e) => setOpeningNotesInput(e.target.value)}
                    placeholder="Ej. Cambio completo en monedas y billetes de baja denominación"
                    className="w-full bg-[#f6f6f6] rounded-xl px-4 py-3 text-[14px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[#000000] text-[#ffffff] text-[14px] font-semibold hover:bg-[#2d2d2d] transition-colors"
                >
                  Aperturar Caja Ahora
                </button>
              </form>
            </section>
          )}

          {/* ACTIVE OR SELECTED HISTORICAL SESSION METRICS & BREAKDOWN */}
          {viewedSession && sessionMetrics && (
            <>
              {/* 4 KPI Summary Cards */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="bg-[#000000] text-[#ffffff] rounded-2xl p-5 flex flex-col justify-between">
                  <div>
                    <span className="text-[12.5px] text-[#a3a3a3] font-medium">
                      Efectivo Esperado
                    </span>
                    <p className="text-[24px] font-bold tracking-tight tabular-nums mt-1.5">
                      {formatMoney(sessionMetrics.expectedCash)}
                    </p>
                    <p className="text-[12px] text-[#a3a3a3] mt-1.5 tabular-nums">
                      Fondo: {formatMoney(viewedSession.openingAmount)}
                    </p>
                  </div>

                  {viewedSession.status === 'abierta' && (
                    <button
                      type="button"
                      onClick={handleOpenClosePanelMobile}
                      className="lg:hidden mt-3.5 w-full py-2.5 rounded-xl bg-[#ffffff] text-[#000000] text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors"
                    >
                      Realizar Cierre de Caja
                    </button>
                  )}
                </div>

                <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5">
                  <span className="text-[12.5px] text-[#666666] font-medium">
                    Cobrado en Turno ({viewedSession.code})
                  </span>
                  <p className="text-[24px] font-bold tracking-tight tabular-nums mt-1.5">
                    {formatMoney(sessionMetrics.totalSales)}
                  </p>
                  <p className="text-[12px] text-[#666666] mt-1.5 tabular-nums">
                    {sessionMetrics.validCount} mesas / comprobantes válidos
                  </p>
                </div>

                <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5">
                  <span className="text-[12.5px] text-[#666666] font-medium">
                    Desglose por Métodos
                  </span>
                  <div className="mt-2 space-y-1 text-[12.5px] tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Efectivo</span>
                      <span className="font-semibold">
                        {formatMoney(sessionMetrics.cashSales)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Tarjeta</span>
                      <span className="font-semibold">
                        {formatMoney(sessionMetrics.cardSales)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Billetera</span>
                      <span className="font-semibold">
                        {formatMoney(sessionMetrics.walletSales)}
                      </span>
                    </div>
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
                          +{formatMoney(sessionMetrics.ingresos)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#666666]">Retiros</span>
                        <span className="font-semibold">
                          -{formatMoney(sessionMetrics.retiros)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {viewedSession.status === 'abierta' && (
                    <button
                      type="button"
                      onClick={() => setShowMovementForm((p) => !p)}
                      className="mt-3 text-[12.5px] font-semibold text-[#000000] underline underline-offset-4 text-left hover:text-[#555555]"
                    >
                      {showMovementForm ? 'Ocultar formulario' : '+ Registrar ingreso / retiro'}
                    </button>
                  )}
                </div>
              </section>

              {/* Inline Movement Form */}
              {showMovementForm && viewedSession.status === 'abierta' && (
                <form
                  onSubmit={handleMovementSubmit}
                  className="bg-[#ffffff] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[12px] text-[#666666] mb-1">
                      Tipo de movimiento
                    </label>
                    <select
                      value={movType}
                      onChange={(e) =>
                        setMovType(e.target.value as 'ingreso' | 'retiro')
                      }
                      className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium text-[#000000] focus:outline-none"
                    >
                      <option value="retiro">Retiro de efectivo</option>
                      <option value="ingreso">Ingreso de efectivo</option>
                    </select>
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
                      value={movAmount}
                      onChange={(e) => setMovAmount(e.target.value)}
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
                      required
                      value={movReason}
                      onChange={(e) => setMovReason(e.target.value)}
                      placeholder="Ej. Pago a proveedor o reposición de cambio"
                      className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <IconPlus className="w-4 h-4" />
                      <span>Guardar</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Mesas Cobradas y Comprobantes de esta Apertura */}
              <section className="bg-[#ffffff] rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-[#efefef] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[15.5px] sm:text-[16px] font-semibold text-[#000000]">
                        Mesas Cobradas y Comprobantes — {viewedSession.code}
                      </h2>
                      <p className="text-[12px] sm:text-[12.5px] text-[#7a7a7a] mt-0.5 tabular-nums">
                        Apertura: {formatDateTime(viewedSession.openedAt)} · Selecciona un cobro para ver su detalle
                      </p>
                    </div>
                    <span className="text-[12.5px] font-semibold text-[#000000] tabular-nums">
                      {filteredSessionInvoices.length} comprobantes
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center bg-[#f3f3f3] rounded-full px-3.5 py-2 w-full sm:w-64">
                      <IconSearch className="w-4 h-4 text-[#777777] shrink-0 mr-2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar mesa, serie o cliente..."
                        className="bg-transparent text-[13px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none w-full"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pos-scroll-x pb-0.5 sm:pb-0">
                      {(
                        ['todos', 'Efectivo', 'Tarjeta', 'Billetera'] as PaymentFilter[]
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
                          {pm === 'todos' ? 'Todos' : pm}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {renderInvoicesCollection(
                  filteredSessionInvoices,
                  'Todavía no hay mesas cobradas en este turno de caja.'
                )}

                {/* Movements list if any */}
                {viewedSession.movements.length > 0 && (
                  <div className="px-4 sm:px-6 py-4 border-t border-[#efefef] bg-[#fafafa]">
                    <p className="text-[12.5px] font-semibold text-[#000000] mb-2.5">
                      Movimientos de Ingresos y Retiros
                    </p>
                    <div className="space-y-2">
                      {viewedSession.movements.map((mov) => (
                        <div
                          key={mov.id}
                          className="flex items-center justify-between gap-3 text-[13px] bg-[#ffffff] rounded-xl px-3.5 py-2.5 border border-[#efefef]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-[#f3f3f3] text-[#000000] flex items-center justify-center shrink-0">
                              {mov.type === 'ingreso' ? (
                                <IconArrowDown className="w-3.5 h-3.5" />
                              ) : (
                                <IconArrowUp className="w-3.5 h-3.5" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[#000000] font-medium truncate">
                                {mov.reason}
                              </p>
                              <p className="text-[11.5px] text-[#777777] tabular-nums">
                                {mov.type === 'ingreso' ? 'Ingreso' : 'Retiro'} ·{' '}
                                {formatDateTime(mov.createdAt)}
                              </p>
                            </div>
                          </div>
                          <span className="font-semibold text-[#000000] tabular-nums shrink-0">
                            {mov.type === 'ingreso' ? '+' : '-'}
                            {formatMoney(mov.amount)}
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

      {/* Desktop Right Dark Panel (#000000) */}
      <aside className="hidden lg:flex w-[335px] xl:w-[368px] shrink-0 bg-[#000000] text-[#ffffff] flex-col border-l border-[#1a1a1a]">
        {renderRightPanelContent()}
      </aside>

      {/* Mobile Slide-over Drawer for Cobro Detail / Arqueo y Cierre */}
      {mobilePanelOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60 flex justify-end"
          onClick={() => setMobilePanelOpen(false)}
        >
          <aside
            className="w-full max-w-md h-full bg-[#000000] text-[#ffffff] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderRightPanelContent()}
          </aside>
        </div>
      )}
    </div>
  );
};
