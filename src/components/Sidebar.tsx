import React from 'react';
import { ModuleId } from '../types/pos';
import {
  ChameleonLogo,
  IconAjustes,
  IconCaja,
  IconCocina,
  IconComandar,
  IconDashboard,
  IconFacturas,
  IconSalon,
} from './icons/PosIcons';

interface SidebarProps {
  activeModule: ModuleId;
  onSelectModule: (module: ModuleId) => void;
  activeKitchenCount: number;
  pendingInvoicesCount: number;
  socketConnected?: boolean;
  online?: boolean;
  syncPending?: number;
  syncFailed?: number;
  syncing?: boolean;
  onSyncNow?: () => void;
  onOpenInfoModal: (topic: 'ayuda' | 'soporte' | 'legal') => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  activeKitchenCount,
  pendingInvoicesCount,
  socketConnected = false,
  online = true,
  syncPending = 0,
  syncFailed = 0,
  syncing = false,
  onSyncNow,
  onOpenInfoModal,
}) => {
  const mainItems: {
    id: ModuleId;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <IconDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'salon',
      label: 'Salón',
      icon: <IconSalon className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'comandar',
      label: 'Comandar',
      icon: <IconComandar className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'cocina',
      label: 'Cocina',
      icon: <IconCocina className="w-4 h-4 shrink-0" />,
      count: activeKitchenCount,
    },
    {
      id: 'facturas',
      label: 'Facturas',
      icon: <IconFacturas className="w-4 h-4 shrink-0" />,
      count: pendingInvoicesCount,
    },
    {
      id: 'caja',
      label: 'Caja',
      icon: <IconCaja className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <aside className="no-print w-[224px] shrink-0 bg-[#000000] text-[#ffffff] flex flex-col justify-between border-r border-[#1a1a1a] select-none">
      <div>
        {/* Brand header */}
        <div className="px-6 py-6 flex items-center justify-center border-b border-[#1c1c1c]">
          <button
            type="button"
            onClick={() => onSelectModule('comandar')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg px-2 py-1"
            aria-label="Chameleon POS Inicio"
          >
            <ChameleonLogo size="md" />
          </button>
        </div>

        {/* Main Navigation */}
        <nav className="px-3.5 pt-5 space-y-1.5" aria-label="Navegación principal">
          {mainItems.map((item) => {
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectModule(item.id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  isActive
                    ? 'bg-[#121212] text-[#ffffff]'
                    : 'text-[#8c8c8c] hover:text-[#ffffff] hover:bg-[#0d0d0d]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={isActive ? 'text-[#ffffff]' : 'text-[#777777]'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`text-[12px] tabular-nums ${
                      isActive ? 'text-[#ffffff]' : 'text-[#777777]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Divider */}
        <div className="mx-5 my-4 border-t border-[#2d2d2d]" />

        {/* Secondary Navigation: Ajustes */}
        <div className="px-3.5">
          <button
            type="button"
            onClick={() => onSelectModule('ajustes')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
              activeModule === 'ajustes'
                ? 'bg-[#121212] text-[#ffffff]'
                : 'text-[#8c8c8c] hover:text-[#ffffff] hover:bg-[#0d0d0d]'
            }`}
          >
            <span className={activeModule === 'ajustes' ? 'text-[#ffffff]' : 'text-[#777777]'}>
              <IconAjustes className="w-4 h-4 shrink-0" />
            </span>
            <span>Ajustes</span>
          </button>
        </div>
      </div>

      {/* Bottom Brand & Support Card */}
      <div className="p-3.5">
        <div className="bg-[#121212] rounded-xl p-4 border border-[#1d1d1d]">
          <div className="flex items-center gap-2.5 mb-3">
            <ChameleonLogo size="sm" />
            <span className="h-3.5 w-[1px] bg-[#2d2d2d]" aria-hidden="true" />
            <span className="text-[12px] font-semibold tracking-wide text-[#ffffff]">POS</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#a3a3a3] mb-3">
            <button
              type="button"
              onClick={() => onOpenInfoModal('ayuda')}
              className="hover:text-[#ffffff] transition-colors whitespace-nowrap"
            >
              Centro de ayuda
            </button>
            <button
              type="button"
              onClick={() => onOpenInfoModal('soporte')}
              className="hover:text-[#ffffff] transition-colors whitespace-nowrap"
            >
              Soporte
            </button>
            <button
              type="button"
              onClick={() => onOpenInfoModal('legal')}
              className="hover:text-[#ffffff] transition-colors whitespace-nowrap"
            >
              Legal
            </button>
          </div>

          <div className="flex items-center gap-2 mb-3 text-[10.5px]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                online && socketConnected
                  ? 'bg-[#ffffff]'
                  : online
                  ? 'bg-[#bbbbbb]'
                  : 'bg-[#ff6b6b]'
              }`}
            />
            <span className="text-[#8c8c8c] leading-snug">
              {!online
                ? `Modo offline${syncPending > 0 ? ` · ${syncPending} pendientes` : ''}`
                : syncFailed > 0
                ? `${syncFailed} por sincronizar`
                : syncing
                ? 'Sincronizando…'
                : socketConnected
                ? 'Salón y KDS en vivo'
                : 'Reconectando…'}
            </span>
          </div>

          {(syncFailed > 0 || (!online && syncPending > 0)) && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              className="w-full mb-3 px-3 py-1.5 rounded-lg bg-[#ffffff] text-[#000000] text-[10.5px] font-semibold hover:bg-[#e5e5e5] transition-colors"
            >
              Reintentar sincronización
            </button>
          )}

          <p className="text-[10px] leading-relaxed text-[#666666]">
            Chameleon y Chameleon POS son marcas registradas de Chameleon Inc. © 2026
          </p>
        </div>
      </div>
    </aside>
  );
};
