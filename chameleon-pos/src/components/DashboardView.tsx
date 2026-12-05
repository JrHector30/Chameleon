import React, { useMemo, useState } from 'react';
import { HOURLY_SALES_BASELINE } from '../data/initialData';
import {
  Invoice,
  KitchenOrder,
  MenuItem,
  RestaurantSettings,
  TableInfo,
} from '../types/pos';
import { DishArtwork } from './DishArtwork';
import { IconComandar, IconTable } from './icons/PosIcons';

interface DashboardViewProps {
  invoices: Invoice[];
  kitchenOrders: KitchenOrder[];
  tables: TableInfo[];
  menuItems: MenuItem[];
  settings: RestaurantSettings;
  onGoToComandar: (tableNum?: number) => void;
}

type Period = 'hoy' | 'semana' | 'mes';

export const DashboardView: React.FC<DashboardViewProps> = ({
  invoices,
  kitchenOrders,
  tables,
  menuItems,
  settings,
  onGoToComandar,
}) => {
  const [period, setPeriod] = useState<Period>('hoy');
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);

  const periodMultiplier = period === 'hoy' ? 1 : period === 'semana' ? 6.4 : 26.8;

  const metrics = useMemo(() => {
    const validInvoices = invoices.filter((inv) => inv.status !== 'anulada');
    const baseSales = validInvoices.reduce((sum, inv) => sum + inv.total, 0);
    // Combine baseline shift sales + live session invoices for realistic totals
    const totalSales = (baseSales + 1850) * periodMultiplier;
    const totalOrders = Math.round((validInvoices.length + 74) * periodMultiplier);
    const avgTicket = totalOrders > 0 ? totalSales / totalOrders : 0;
    const occupiedTables = tables.filter((t) => t.status !== 'libre').length;

    return {
      totalSales,
      totalOrders,
      avgTicket,
      occupiedTables,
      totalTables: tables.length,
    };
  }, [invoices, tables, periodMultiplier]);

  const hourlyData = useMemo(() => {
    const liveExtra = invoices
      .filter((inv) => inv.status !== 'anulada')
      .reduce((s, inv) => s + inv.total, 0);

    return HOURLY_SALES_BASELINE.map((entry, idx) => {
      const bonus = idx === HOURLY_SALES_BASELINE.length - 1 ? liveExtra : 0;
      const amount = Math.round((entry.amount + bonus) * (period === 'hoy' ? 1 : periodMultiplier));
      const orders = Math.round(entry.orders * (period === 'hoy' ? 1 : periodMultiplier));
      return {
        ...entry,
        amount,
        orders,
      };
    });
  }, [invoices, period, periodMultiplier]);

  const maxHourlyAmount = useMemo(
    () => Math.max(...hourlyData.map((d) => d.amount), 1),
    [hourlyData]
  );

  const topDishes = useMemo(() => {
    const counts: Record<string, number> = {
      'borsch-ucraniano': 24,
      'poke-de-salmon': 21,
      'tagliatelle-carbonara': 18,
      'sopa-finlandesa-salmon': 16,
    };

    invoices.forEach((inv) => {
      if (inv.status === 'anulada') return;
      inv.items.forEach((item) => {
        counts[item.menuItemId] = (counts[item.menuItemId] || 0) + item.quantity;
      });
    });

    return Object.entries(counts)
      .map(([id, qty]) => {
        const menu = menuItems.find((m) => m.id === id);
        if (!menu) return null;
        return {
          menu,
          qty: Math.round(qty * (period === 'hoy' ? 1 : periodMultiplier * 0.45)),
        };
      })
      .filter((entry): entry is { menu: MenuItem; qty: number } => entry !== null)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 4);
  }, [invoices, menuItems, period, periodMultiplier]);

  const formatMoney = (val: number) =>
    `${settings.currencySymbol} ${val.toLocaleString('es-PE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const activeKitchenCount = kitchenOrders.filter(
    (k) => k.status === 'pendiente' || k.status === 'preparando'
  ).length;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5] h-full overflow-hidden">
      {/* Top White Header */}
      <header className="bg-[#ffffff] px-4 sm:px-7 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#efefef] shrink-0">
        <div>
          <h1 className="text-[19px] sm:text-[20px] font-semibold text-[#000000] tracking-tight">
            Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* Period Segmented Switch */}
          <div className="flex items-center bg-[#f3f3f3] p-1 rounded-xl">
            {(
              [
                { id: 'hoy', label: 'Hoy' },
                { id: 'semana', label: 'Semana' },
                { id: 'mes', label: 'Mes' },
              ] as { id: Period; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                  period === opt.id
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onGoToComandar()}
            className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] sm:text-[13px] font-medium hover:bg-[#2d2d2d] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <IconComandar className="w-4 h-4" />
            <span>Nueva Comanda</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 pos-scroll-y">
        {/* 4 KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-[#000000] text-[#ffffff] rounded-2xl p-5 flex flex-col justify-between">
            <span className="text-[13px] text-[#a3a3a3] font-medium">
              Ventas Totales
            </span>
            <p className="text-[26px] font-bold tracking-tight tabular-nums mt-2">
              {formatMoney(metrics.totalSales)}
            </p>
            <p className="text-[12px] text-[#a3a3a3] mt-2">
              +12.4% respecto al periodo anterior
            </p>
          </div>

          <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5 flex flex-col justify-between">
            <span className="text-[13px] text-[#666666] font-medium">
              Órdenes Completadas
            </span>
            <p className="text-[26px] font-bold tracking-tight tabular-nums mt-2">
              {metrics.totalOrders}
            </p>
            <p className="text-[12px] text-[#666666] mt-2 tabular-nums">
              {activeKitchenCount} comandas activas en cocina
            </p>
          </div>

          <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5 flex flex-col justify-between">
            <span className="text-[13px] text-[#666666] font-medium">
              Ticket Promedio
            </span>
            <p className="text-[26px] font-bold tracking-tight tabular-nums mt-2">
              {formatMoney(metrics.avgTicket)}
            </p>
            <p className="text-[12px] text-[#666666] mt-2">
              Incluye impuesto del {settings.taxRate}%
            </p>
          </div>

          <div className="bg-[#ffffff] text-[#000000] rounded-2xl p-5 flex flex-col justify-between">
            <span className="text-[13px] text-[#666666] font-medium">
              Ocupación de Sala
            </span>
            <p className="text-[26px] font-bold tracking-tight tabular-nums mt-2">
              {metrics.occupiedTables} / {metrics.totalTables}
            </p>
            <p className="text-[12px] text-[#666666] mt-2">
              Mesas activas en servicio
            </p>
          </div>
        </section>

        {/* Chart + Top Dishes */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Hourly Sales Chart */}
          <div className="lg:col-span-2 bg-[#ffffff] rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-5 sm:mb-6">
              <div>
                <h2 className="text-[16px] sm:text-[16.5px] font-semibold text-[#000000]">
                  Rendimiento por Hora
                </h2>
                <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                  Facturación acumulada por franja horaria
                </p>
              </div>
              {hoveredHourIdx !== null && (
                <div className="text-right shrink-0">
                  <p className="text-[14px] font-semibold text-[#000000] tabular-nums">
                    {formatMoney(hourlyData[hoveredHourIdx].amount)}
                  </p>
                  <p className="text-[12px] text-[#666666] tabular-nums">
                    {hourlyData[hoveredHourIdx].hour} · {hourlyData[hoveredHourIdx].orders} órdenes
                  </p>
                </div>
              )}
            </div>

            <div className="overflow-x-auto pos-scroll-x">
              <div className="min-w-[420px]">
                <div className="h-[200px] sm:h-[220px] flex items-end gap-3 sm:gap-5 pt-4 border-b border-[#efefef] pb-3">
                  {hourlyData.map((bar, idx) => {
                    const heightPct = Math.max(
                      12,
                      Math.round((bar.amount / maxHourlyAmount) * 100)
                    );
                    const isPeak = bar.amount === maxHourlyAmount;
                    const isHovered = hoveredHourIdx === idx;
                    return (
                      <div
                        key={bar.hour}
                        onMouseEnter={() => setHoveredHourIdx(idx)}
                        onMouseLeave={() => setHoveredHourIdx(null)}
                        onClick={() => setHoveredHourIdx(idx)}
                        className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                      >
                        <span
                          className={`text-[11px] font-medium tabular-nums mb-1.5 transition-opacity whitespace-nowrap ${
                            isHovered || isPeak
                              ? 'opacity-100 text-[#000000]'
                              : 'opacity-0 group-hover:opacity-100 text-[#666666]'
                          }`}
                        >
                          {settings.currencySymbol} {bar.amount}
                        </span>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[44px] rounded-t-xl transition-colors ${
                            isPeak || isHovered
                              ? 'bg-[#000000]'
                              : 'bg-[#e5e5e5] group-hover:bg-[#2d2d2d]'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3 sm:gap-5 pt-2.5">
                  {hourlyData.map((bar) => (
                    <span
                      key={bar.hour}
                      className="flex-1 text-center text-[12px] text-[#7a7a7a] tabular-nums"
                    >
                      {bar.hour}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Top Selling Dishes */}
          <div className="bg-[#ffffff] rounded-2xl p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[16.5px] font-semibold text-[#000000]">
                Platos Más Pedidos
              </h2>
              <button
                type="button"
                onClick={() => onGoToComandar()}
                className="text-[12.5px] font-medium text-[#7a7a7a] hover:text-[#000000] transition-colors"
              >
                Ver carta
              </button>
            </div>

            <div className="space-y-3">
              {topDishes.map(({ menu, qty }) => (
                <div
                  key={menu.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-[#f7f7f7]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <DishArtwork artworkKey={menu.artworkKey} size={46} />
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[#000000] truncate">
                        {menu.name}
                      </p>
                      <p className="text-[12px] text-[#666666] tabular-nums">
                        {qty} unidades
                      </p>
                    </div>
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#000000] tabular-nums shrink-0 pr-1">
                    {formatMoney(menu.price * qty)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Live Floor Tables Grid */}
        <section className="bg-[#ffffff] rounded-2xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[16px] sm:text-[16.5px] font-semibold text-[#000000]">
                Mesas en Sala
              </h2>
              <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                Selecciona una mesa para abrir su comanda directamente
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-[12px] text-[#555555]">
              <span>Disponible</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#000000]">Reservada</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#000000]">Ocupada</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#2d2d2d]">Por cobrar</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
            {tables.map((table) => {
              const isOccupied = table.status === 'ocupada';
              const isBilling = table.status === 'por_cobrar';
              const isReserved = table.status === 'reservada';
              const cardStyle = isOccupied
                ? 'bg-[#000000] text-[#ffffff] hover:bg-[#121212]'
                : isBilling
                ? 'bg-[#2d2d2d] text-[#ffffff] hover:bg-[#3a3a3a]'
                : isReserved
                ? 'bg-[#ffffff] text-[#000000] border border-[#000000] hover:bg-[#f6f6f6]'
                : 'bg-[#f6f6f6] text-[#000000] hover:bg-[#ebebeb]';

              const statusLabel = isOccupied
                ? 'Ocupada'
                : isBilling
                ? 'Por cobrar'
                : isReserved
                ? 'Reservada'
                : 'Disponible';

              return (
                <button
                  key={table.number}
                  type="button"
                  onClick={() => onGoToComandar(table.number)}
                  className={`rounded-2xl p-4 text-left transition-colors flex flex-col justify-between min-h-[104px] ${cardStyle}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[14.5px] font-semibold">{table.name}</span>
                    <IconTable
                      className={`w-4 h-4 ${
                        isOccupied || isBilling ? 'text-[#a3a3a3]' : 'text-[#666666]'
                      }`}
                    />
                  </div>

                  <div className="mt-3">
                    <p
                      className={`text-[12px] ${
                        isOccupied || isBilling ? 'text-[#cccccc]' : 'text-[#666666]'
                      }`}
                    >
                      {statusLabel} · {table.capacity} pax
                    </p>
                    <p className="text-[13px] font-semibold tabular-nums mt-0.5">
                      {table.totalCurrent > 0
                        ? formatMoney(table.totalCurrent)
                        : isReserved
                        ? 'Con reserva'
                        : 'Disponible'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
