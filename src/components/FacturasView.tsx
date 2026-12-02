import React, { useMemo, useState } from 'react';
import {
  Invoice,
  InvoiceStatus,
  PaymentMethod,
  RestaurantSettings,
} from '../types/pos';
import {
  IconCheck,
  IconDownload,
  IconFacturas,
  IconPrint,
  IconSearch,
} from './icons/PosIcons';

interface FacturasViewProps {
  invoices: Invoice[];
  settings: RestaurantSettings;
  onUpdateInvoiceStatus: (invoiceId: string, status: InvoiceStatus) => void;
}

type StatusFilter = 'todas' | InvoiceStatus;
type PaymentFilter = 'todos' | PaymentMethod;

export const FacturasView: React.FC<FacturasViewProps> = ({
  invoices,
  settings,
  onUpdateInvoiceStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todas');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(
    invoices[0]?.id ?? ''
  );
  const [printMessage, setPrintMessage] = useState<string | null>(null);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      const matchesStatus = statusFilter === 'todas' || inv.status === statusFilter;
      const matchesPayment =
        paymentFilter === 'todos' || inv.paymentMethod === paymentFilter;
      const matchesQuery =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        `mesa ${inv.tableNumber}`.includes(q);
      return matchesStatus && matchesPayment && matchesQuery;
    });
  }, [invoices, statusFilter, paymentFilter, searchQuery]);

  const selectedInvoice = useMemo(() => {
    return (
      invoices.find((inv) => inv.id === selectedInvoiceId) ||
      filteredInvoices[0] ||
      null
    );
  }, [invoices, selectedInvoiceId, filteredInvoices]);

  const summary = useMemo(() => {
    const paid = invoices
      .filter((i) => i.status === 'pagada')
      .reduce((acc, i) => acc + i.total, 0);
    const pending = invoices
      .filter((i) => i.status === 'pendiente')
      .reduce((acc, i) => acc + i.total, 0);
    return { paid, pending };
  }, [invoices]);

  const formatMoney = (val: number) =>
    `${settings.currencySymbol}${val.toFixed(2)}`;

  const handleExportCsv = () => {
    const headers = [
      'Folio',
      'Orden',
      'Fecha',
      'Hora',
      'Mesa',
      'Cliente',
      'Metodo',
      'Subtotal',
      'Impuesto',
      'Total',
      'Estado',
    ];
    const rows = filteredInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.orderNumber,
      inv.dateFormatted,
      inv.timeFormatted,
      `Mesa ${inv.tableNumber}`,
      inv.customerName,
      inv.paymentMethod,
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
    link.download = `chameleon-facturas-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (!selectedInvoice) return;
    setPrintMessage(`Recibo ${selectedInvoice.invoiceNumber} enviado a cola de impresión.`);
    window.setTimeout(() => setPrintMessage(null), 3000);
  };

  const getStatusText = (status: InvoiceStatus) => {
    if (status === 'pagada') return 'Pagada';
    if (status === 'pendiente') return 'Pendiente';
    return 'Anulada';
  };

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden">
      {/* Left Invoices Table Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5]">
        {/* Top White Header */}
        <header className="bg-[#ffffff] px-7 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#efefef] shrink-0">
          <div className="flex items-baseline gap-4">
            <h1 className="text-[20px] font-semibold text-[#000000] tracking-tight">
              Facturas
            </h1>
            <p className="text-[13px] text-[#7a7a7a] tabular-nums hidden md:block">
              Cobrado: {formatMoney(summary.paid)} · Por cobrar: {formatMoney(summary.pending)}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center bg-[#f3f3f3] rounded-full px-4 py-2 w-56 sm:w-64">
              <IconSearch className="w-4 h-4 text-[#777777] shrink-0 mr-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Folio, mesa o cliente..."
                className="bg-transparent text-[13px] text-[#000000] placeholder:text-[#8a8a8a] focus:outline-none w-full"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-medium hover:bg-[#2d2d2d] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <IconDownload className="w-4 h-4" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </header>

        {/* Filters & Table */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 pos-scroll-y">
          {/* Filter Controls Bar */}
          <div className="bg-[#ffffff] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-[#f3f3f3] p-1 rounded-xl">
              {(
                [
                  { id: 'todas', label: 'Todas' },
                  { id: 'pagada', label: 'Pagadas' },
                  { id: 'pendiente', label: 'Pendientes' },
                  { id: 'anulada', label: 'Anuladas' },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-[#000000] text-[#ffffff]'
                      : 'text-[#666666] hover:text-[#000000]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {(['todos', 'Efectivo', 'Tarjeta', 'Billetera'] as PaymentFilter[]).map(
                (pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentFilter(pm)}
                    className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      paymentFilter === pm
                        ? 'bg-[#000000] text-[#ffffff]'
                        : 'bg-[#f5f5f5] text-[#555555] hover:bg-[#eaeaea] hover:text-[#000000]'
                    }`}
                  >
                    {pm === 'todos' ? 'Todos los pagos' : pm}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Invoices Table Card */}
          <div className="bg-[#ffffff] rounded-2xl overflow-hidden">
            {filteredInvoices.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#f3f3f3] text-[#000000] flex items-center justify-center mx-auto mb-3">
                  <IconFacturas className="w-5 h-5" />
                </div>
                <p className="text-[15px] font-semibold text-[#000000]">
                  No hay facturas que coincidan
                </p>
                <p className="text-[13px] text-[#7a7a7a] mt-1">
                  Ajusta los filtros o envía una nueva orden desde Comandar.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#efefef] text-[12px] font-semibold text-[#7a7a7a]">
                      <th className="py-3.5 px-5">Folio</th>
                      <th className="py-3.5 px-4">Fecha y Hora</th>
                      <th className="py-3.5 px-4">Mesa</th>
                      <th className="py-3.5 px-4">Cliente</th>
                      <th className="py-3.5 px-4">Método</th>
                      <th className="py-3.5 px-4">Estado</th>
                      <th className="py-3.5 px-5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2f2f2] text-[13.5px]">
                    {filteredInvoices.map((inv) => {
                      const isSelected = selectedInvoice?.id === inv.id;
                      return (
                        <tr
                          key={inv.id}
                          onClick={() => setSelectedInvoiceId(inv.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#f4f4f4]'
                              : 'hover:bg-[#fafafa]'
                          }`}
                        >
                          <td className="py-3.5 px-5 font-semibold text-[#000000] tabular-nums whitespace-nowrap">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-3.5 px-4 text-[#555555] tabular-nums whitespace-nowrap">
                            {inv.dateFormatted} · {inv.timeFormatted}
                          </td>
                          <td className="py-3.5 px-4 text-[#000000] whitespace-nowrap">
                            Mesa {inv.tableNumber}
                          </td>
                          <td className="py-3.5 px-4 text-[#555555] whitespace-nowrap">
                            {inv.customerName}
                          </td>
                          <td className="py-3.5 px-4 text-[#555555] whitespace-nowrap">
                            {inv.paymentMethod}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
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
                                <IconCheck className="w-3.5 h-3.5 text-[#000000]" />
                              )}
                              <span>{getStatusText(inv.status)}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right font-semibold text-[#000000] tabular-nums whitespace-nowrap">
                            {formatMoney(inv.total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Dark Panel: Receipt Inspector (#000000) */}
      <aside className="w-[335px] xl:w-[368px] shrink-0 bg-[#000000] text-[#ffffff] flex flex-col border-l border-[#1a1a1a]">
        <div className="px-6 py-4 flex items-center justify-between border-b border-[#1c1c1c] shrink-0">
          <h2 className="text-[18px] font-semibold text-[#ffffff] tracking-tight">
            Detalle de Factura
          </h2>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!selectedInvoice}
            title="Imprimir recibo"
            aria-label="Imprimir recibo"
            className="w-10 h-10 rounded-full bg-[#2d2d2d] text-[#ffffff] hover:bg-[#3a3a3a] flex items-center justify-center transition-colors disabled:opacity-40"
          >
            <IconPrint className="w-4 h-4" />
          </button>
        </div>

        {selectedInvoice ? (
          <>
            <div className="px-6 pt-4 pb-3 border-b border-[#1c1c1c] shrink-0">
              <div className="flex items-baseline justify-between">
                <span className="text-[17px] font-semibold text-[#ffffff] tabular-nums">
                  {selectedInvoice.invoiceNumber}
                </span>
                <span className="text-[12.5px] text-[#9e9e9e] tabular-nums">
                  {selectedInvoice.dateFormatted} · {selectedInvoice.timeFormatted}
                </span>
              </div>
              <p className="text-[13px] text-[#a3a3a3] mt-1">
                Mesa {selectedInvoice.tableNumber} · {selectedInvoice.customerName} ·{' '}
                {selectedInvoice.paymentMethod}
              </p>
              <p className="text-[12px] text-[#777777] mt-1">
                {settings.businessName} · NIF {settings.taxId}
              </p>
            </div>

            {printMessage && (
              <div className="mx-6 mt-3 px-3.5 py-2.5 rounded-xl bg-[#121212] border border-[#2d2d2d] text-[12.5px] text-[#ffffff]">
                {printMessage}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2.5 pos-scroll-dark">
              {selectedInvoice.items.map((item) => (
                <div
                  key={`${selectedInvoice.id}-${item.menuItemId}`}
                  className="bg-[#121212] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#ffffff] truncate">
                      {item.name}
                    </p>
                    <p className="text-[12px] text-[#8f8f8f] tabular-nums mt-0.5">
                      {item.quantity} × {formatMoney(item.price)}
                    </p>
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#ffffff] tabular-nums shrink-0">
                    {formatMoney(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="px-6 pt-3 pb-6 border-t border-[#1c1c1c] shrink-0">
              <div className="space-y-2 text-[13px] mb-4">
                <div className="flex items-center justify-between text-[#a3a3a3]">
                  <span>Subtotal</span>
                  <span className="text-[#ffffff] tabular-nums">
                    {formatMoney(selectedInvoice.subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#a3a3a3]">
                  <span>Impuesto ({selectedInvoice.taxRate}%)</span>
                  <span className="text-[#ffffff] tabular-nums">
                    {formatMoney(selectedInvoice.tax)}
                  </span>
                </div>
                <div className="border-t border-[#2d2d2d] pt-2.5 mt-2.5 flex items-center justify-between">
                  <span className="text-[15px] font-medium text-[#ffffff]">Total</span>
                  <span className="text-[16px] font-semibold text-[#ffffff] tabular-nums">
                    {formatMoney(selectedInvoice.total)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {selectedInvoice.status === 'pendiente' && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateInvoiceStatus(selectedInvoice.id, 'pagada')
                    }
                    className="w-full py-3.5 rounded-2xl bg-[#ffffff] text-[#000000] font-semibold text-[14px] hover:bg-[#e9e9e9] transition-colors"
                  >
                    Marcar como Pagada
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
                      Anular Factura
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
                    Restaurar Factura
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-center text-[#777777] text-[13.5px]">
            Selecciona una factura del listado para ver el desglose completo.
          </div>
        )}
      </aside>
    </div>
  );
};
