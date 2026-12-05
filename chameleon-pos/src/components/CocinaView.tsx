import React, { useEffect, useMemo, useState } from 'react';
import { KitchenOrder, KitchenStatus } from '../types/pos';
import { IconCheck, IconClock, IconCocina } from './icons/PosIcons';

interface CocinaViewProps {
  kitchenOrders: KitchenOrder[];
  onUpdateStatus: (orderId: string, nextStatus: KitchenStatus) => void;
  onToggleItemCompleted: (orderId: string, menuItemId: string) => void;
}

type KitchenFilter = 'todas' | KitchenStatus;

export const CocinaView: React.FC<CocinaViewProps> = ({
  kitchenOrders,
  onUpdateStatus,
  onToggleItemCompleted,
}) => {
  const [filter, setFilter] = useState<KitchenFilter>('todas');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const counts = useMemo(() => {
    return {
      pendiente: kitchenOrders.filter((o) => o.status === 'pendiente').length,
      preparando: kitchenOrders.filter((o) => o.status === 'preparando').length,
      lista: kitchenOrders.filter((o) => o.status === 'lista').length,
      entregada: kitchenOrders.filter((o) => o.status === 'entregada').length,
    };
  }, [kitchenOrders]);

  const filteredOrders = useMemo(() => {
    const list =
      filter === 'todas'
        ? kitchenOrders.filter((o) => o.status !== 'entregada')
        : kitchenOrders.filter((o) => o.status === filter);
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [kitchenOrders, filter]);

  const getElapsedMinutes = (iso: string) => {
    const diff = Math.max(1, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
    return diff;
  };

  const getStatusLabel = (status: KitchenStatus) => {
    switch (status) {
      case 'pendiente':
        return 'Pendiente';
      case 'preparando':
        return 'En preparación';
      case 'lista':
        return 'Lista para servir';
      case 'entregada':
        return 'Entregada';
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5] h-full overflow-hidden">
      {/* Top White Header */}
      <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#efefef] shrink-0">
        <div className="flex items-baseline gap-3 sm:gap-4">
          <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight">
            Cocina
          </h1>
          <p className="text-[12.5px] sm:text-[13px] text-[#7a7a7a] tabular-nums">
            {counts.pendiente} pend. · {counts.preparando} en fuego · {counts.lista} listas
          </p>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex items-center gap-1.5 bg-[#f3f3f3] p-1 rounded-xl overflow-x-auto pos-scroll-x max-w-full">
          {(
            [
              { id: 'todas', label: 'Activas' },
              { id: 'pendiente', label: `Pendientes (${counts.pendiente})` },
              { id: 'preparando', label: `En Fuego (${counts.preparando})` },
              { id: 'lista', label: `Listas (${counts.lista})` },
              { id: 'entregada', label: `Entregadas (${counts.entregada})` },
            ] as { id: KitchenFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap transition-colors ${
                filter === tab.id
                  ? 'bg-[#000000] text-[#ffffff]'
                  : 'text-[#666666] hover:text-[#000000]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Kitchen Tickets Board */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 pos-scroll-y">
        {filteredOrders.length === 0 ? (
          <div className="bg-[#ffffff] rounded-2xl px-6 py-14 text-center max-w-lg mx-auto mt-6 sm:mt-10">
            <div className="w-12 h-12 rounded-2xl bg-[#f3f3f3] text-[#000000] flex items-center justify-center mx-auto mb-3">
              <IconCocina className="w-5 h-5" />
            </div>
            <h2 className="text-[16px] font-semibold text-[#000000]">
              Sin comandas en esta vista
            </h2>
            <p className="text-[13.5px] text-[#7a7a7a] mt-1">
              Las nuevas órdenes enviadas desde Comandar aparecerán aquí automáticamente.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {filteredOrders.map((order) => {
              const elapsed = getElapsedMinutes(order.createdAt);
              const headerStyle =
                order.status === 'pendiente'
                  ? 'bg-[#000000] text-[#ffffff]'
                  : order.status === 'preparando'
                  ? 'bg-[#2d2d2d] text-[#ffffff]'
                  : order.status === 'lista'
                  ? 'bg-[#ececec] text-[#000000]'
                  : 'bg-[#f6f6f6] text-[#7a7a7a]';

              const completedItemsCount = order.items.filter((i) => i.completed).length;

              return (
                <article
                  key={order.id}
                  className="bg-[#ffffff] rounded-2xl overflow-hidden flex flex-col justify-between border border-[#ebebeb]"
                >
                  <div>
                    {/* Ticket Header */}
                    <div className={`px-5 py-4 flex items-center justify-between ${headerStyle}`}>
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-[16px] font-bold tabular-nums">
                            #{order.orderNumber}
                          </span>
                          <span className="text-[13.5px] font-medium">
                            Mesa {order.tableNumber}
                          </span>
                        </div>
                        <p
                          className={`text-[12px] mt-0.5 ${
                            order.status === 'pendiente' || order.status === 'preparando'
                              ? 'text-[#b5b5b5]'
                              : 'text-[#666666]'
                          }`}
                        >
                          {order.waiterName} · {getStatusLabel(order.status)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 text-[13px] font-semibold tabular-nums">
                        <IconClock className="w-4 h-4" />
                        <span>{elapsed} min</span>
                      </div>
                    </div>

                    {/* Dish Checklist */}
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between text-[12px] text-[#7a7a7a] mb-1">
                        <span>Platos de la comanda</span>
                        <span className="tabular-nums">
                          {completedItemsCount}/{order.items.length} listos
                        </span>
                      </div>

                      {order.items.map((item) => (
                        <button
                          key={`${order.id}-${item.menuItemId}`}
                          type="button"
                          onClick={() => onToggleItemCompleted(order.id, item.menuItemId)}
                          className={`w-full text-left p-3 rounded-xl flex items-start justify-between gap-3 transition-colors ${
                            item.completed
                              ? 'bg-[#f8f8f8] text-[#8a8a8a]'
                              : 'bg-[#f4f4f4] text-[#000000] hover:bg-[#ebebeb]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-[13.5px] font-medium ${
                                item.completed ? 'line-through' : ''
                              }`}
                            >
                              <span className="font-bold tabular-nums mr-2">
                                {item.quantity}×
                              </span>
                              {item.name}
                            </p>
                            {item.note && (
                              <p className="text-[12px] text-[#555555] mt-1 bg-[#ffffff] rounded-md px-2 py-1 inline-block">
                                Nota: {item.note}
                              </p>
                            )}
                          </div>

                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 border transition-colors ${
                              item.completed
                                ? 'bg-[#000000] border-[#000000] text-[#ffffff]'
                                : 'bg-[#ffffff] border-[#cccccc] text-transparent'
                            }`}
                          >
                            <IconCheck className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Ticket Footer Actions */}
                  <div className="px-5 pb-5 pt-1 flex items-center gap-2.5">
                    {order.status === 'pendiente' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(order.id, 'preparando')}
                        className="w-full py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors"
                      >
                        Iniciar Preparación
                      </button>
                    )}

                    {order.status === 'preparando' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(order.id, 'pendiente')}
                          className="px-4 py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-medium hover:bg-[#e5e5e5] transition-colors"
                        >
                          Pausar
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(order.id, 'lista')}
                          className="flex-1 py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors"
                        >
                          Marcar Lista
                        </button>
                      </>
                    )}

                    {order.status === 'lista' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(order.id, 'entregada')}
                        className="w-full py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors"
                      >
                        Entregar a Mesa
                      </button>
                    )}

                    {order.status === 'entregada' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(order.id, 'preparando')}
                        className="w-full py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-medium hover:bg-[#e5e5e5] transition-colors"
                      >
                        Reabrir Comanda
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
