import React, { useMemo, useState } from 'react';
import {
  DocumentType,
  OrderItem,
  PaymentMethod,
  RestaurantSettings,
  TableInfo,
} from '../types/pos';
import { IconCheck, IconPay } from './icons/PosIcons';

interface CobrarMesaModalProps {
  table: TableInfo;
  childTables: TableInfo[];
  extraItems?: OrderItem[];
  settings: RestaurantSettings;
  isCashOpen: boolean;
  onClose: () => void;
  onConfirmPayment: (payload: {
    tableNumber: number;
    documentType: DocumentType;
    customerName: string;
    customerDocument?: string;
    paymentMethod: PaymentMethod;
    cashReceived?: number;
    changeAmount?: number;
    items: OrderItem[];
    subtotal: number;
    tax: number;
    total: number;
  }) => void;
}

export const CobrarMesaModal: React.FC<CobrarMesaModalProps> = ({
  table,
  childTables,
  extraItems = [],
  settings,
  isCashOpen,
  onClose,
  onConfirmPayment,
}) => {
  const combinedItems = useMemo(() => {
    const map = new Map<string, OrderItem>();
    [...table.openItems, ...extraItems].forEach((item) => {
      const existing = map.get(item.menuItemId);
      if (existing) {
        map.set(item.menuItemId, {
          ...existing,
          quantity: existing.quantity + item.quantity,
        });
      } else {
        map.set(item.menuItemId, { ...item });
      }
    });
    return Array.from(map.values());
  }, [table.openItems, extraItems]);

  const subtotal = useMemo(() => {
    if (combinedItems.length > 0) {
      return combinedItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
    }
    return table.totalCurrent / (1 + settings.taxRate / 100);
  }, [combinedItems, table.totalCurrent, settings.taxRate]);

  const tax = useMemo(
    () => subtotal * (settings.taxRate / 100),
    [subtotal, settings.taxRate]
  );
  const total = subtotal + tax;

  const [documentType, setDocumentType] = useState<DocumentType>('Boleta');
  const [customerName, setCustomerName] = useState('Cliente General');
  const [customerDocument, setCustomerDocument] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [cashReceivedInput, setCashReceivedInput] = useState(
    Math.ceil(total).toFixed(2)
  );

  const cashReceived = parseFloat(cashReceivedInput) || 0;
  const changeAmount = Math.max(0, cashReceived - total);

  const formatMoney = (val: number) =>
    `${settings.currencySymbol} ${val.toFixed(2)}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmPayment({
      tableNumber: table.number,
      documentType,
      customerName: customerName.trim() || 'Cliente General',
      customerDocument: customerDocument.trim() || undefined,
      paymentMethod,
      cashReceived: paymentMethod === 'Efectivo' ? cashReceived : undefined,
      changeAmount: paymentMethod === 'Efectivo' ? changeAmount : undefined,
      items: combinedItems,
      subtotal,
      tax,
      total,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#ffffff] text-[#000000] rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#000000] text-[#ffffff] px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <IconPay className="w-5 h-5 text-[#ffffff] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[16px] sm:text-[17px] font-semibold truncate">
                Cobrar {table.name}
                {childTables.length > 0 &&
                  ` (+ ${childTables.map((c) => c.name).join(', ')})`}
              </h2>
              <p className="text-[12px] text-[#a3a3a3]">
                El cobro y comprobante se guardarán automáticamente en Caja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[13px] text-[#a3a3a3] hover:text-[#ffffff] shrink-0"
          >
            Cerrar
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5 pos-scroll-y"
        >
          {!isCashOpen && (
            <div className="rounded-xl bg-[#f6f6f6] border border-[#000000] px-4 py-3 text-[12.5px] text-[#000000]">
              Aviso: La caja se encuentra cerrada. El comprobante se guardará en Caja (Cobros); abre un turno si deseas asociarlo a una apertura.
            </div>
          )}

          {/* Consumption Summary */}
          <div className="bg-[#f6f6f6] rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-[12.5px] font-semibold text-[#555555] pb-2 border-b border-[#e5e5e5]">
              <span>Detalle de Consumo</span>
              <span className="tabular-nums">{combinedItems.length} ítems</span>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1 pos-scroll-y">
              {combinedItems.map((item) => (
                <div
                  key={item.menuItemId}
                  className="flex items-center justify-between text-[13px]"
                >
                  <span className="text-[#000000]">
                    <span className="font-semibold tabular-nums mr-1.5">
                      {item.quantity}×
                    </span>
                    {item.name}
                  </span>
                  <span className="font-medium text-[#000000] tabular-nums">
                    {formatMoney(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2.5 border-t border-[#e5e5e5] space-y-1 text-[13px]">
              <div className="flex justify-between text-[#666666]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#666666]">
                <span>IGV / Impuesto ({settings.taxRate}%)</span>
                <span className="tabular-nums">{formatMoney(tax)}</span>
              </div>
              <div className="flex justify-between text-[16px] font-bold text-[#000000] pt-1">
                <span>Total a Cobrar</span>
                <span className="tabular-nums">{formatMoney(total)}</span>
              </div>
            </div>
          </div>

          {/* Document Type & Customer Data */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                Tipo de Comprobante
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Boleta', 'Factura', 'Ticket'] as DocumentType[]).map(
                  (doc) => (
                    <button
                      key={doc}
                      type="button"
                      onClick={() => setDocumentType(doc)}
                      className={`py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                        documentType === doc
                          ? 'bg-[#000000] text-[#ffffff]'
                          : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ebebeb]'
                      }`}
                    >
                      {doc}
                    </button>
                  )
                )}
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                {documentType === 'Factura'
                  ? 'Razón Social'
                  : 'Nombre del Cliente'}
              </label>
              <input
                type="text"
                required={documentType === 'Factura'}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={
                  documentType === 'Factura'
                    ? 'Ej. Empresa SAC'
                    : 'Cliente General'
                }
                className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                {documentType === 'Factura' ? 'RUC (11 dígitos)' : 'DNI / RUC (opcional)'}
              </label>
              <input
                type="text"
                required={documentType === 'Factura'}
                value={customerDocument}
                onChange={(e) => setCustomerDocument(e.target.value)}
                placeholder={
                  documentType === 'Factura' ? '20601234567' : 'Opcional'
                }
                className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#000000]"
              />
            </div>
          </div>

          {/* Payment Method & Cash Change */}
          <div className="space-y-3">
            <label className="block text-[12px] font-medium text-[#555555]">
              Método de Pago
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(['Efectivo', 'Tarjeta', 'Billetera'] as PaymentMethod[]).map(
                (method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-2.5 rounded-xl text-[13.5px] font-medium transition-colors ${
                      paymentMethod === method
                        ? 'bg-[#000000] text-[#ffffff]'
                        : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ebebeb]'
                    }`}
                  >
                    {method}
                  </button>
                )
              )}
            </div>

            {paymentMethod === 'Efectivo' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[12px] font-medium text-[#555555] mb-1">
                    Efectivo recibido ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={cashReceivedInput}
                    onChange={(e) => setCashReceivedInput(e.target.value)}
                    className="w-full bg-[#f6f6f6] rounded-xl px-3.5 py-2.5 text-[14.5px] font-semibold text-[#000000] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>
                <div className="bg-[#f6f6f6] rounded-xl px-4 py-2 flex flex-col justify-center">
                  <span className="text-[11.5px] text-[#666666]">Vuelto</span>
                  <span className="text-[16px] font-bold text-[#000000] tabular-nums">
                    {formatMoney(changeAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13.5px] font-medium hover:bg-[#e5e5e5] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={paymentMethod === 'Efectivo' && cashReceived < total}
              className="flex-1 py-3.5 rounded-2xl bg-[#000000] text-[#ffffff] text-[14px] font-semibold hover:bg-[#2d2d2d] transition-colors flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <IconCheck className="w-4 h-4" />
              <span>Confirmar Cobro · {formatMoney(total)}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
