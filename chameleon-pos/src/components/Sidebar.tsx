import React from 'react';
import { ModuleId } from '../types/pos';
import {
  ChameleonLogo,
  IconAjustes,
  IconCaja,
  IconClose,
  IconCocina,
  IconComandar,
  IconDashboard,
  IconSalon,
} from './icons/PosIcons';

interface SidebarProps {
  activeModule: ModuleId;
  onSelectModule: (module: ModuleId) => void;
  activeKitchenCount: number;
  occupiedTablesCount: number;
  isCashRegisterOpen: boolean;
  onOpenInfoModal: (topic: 'ayuda' | 'soporte' | 'legal') => void;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  activeKitchenCount,
  occupiedTablesCount,
  isCashRegisterOpen,
  onOpenInfoModal,
  onCloseMobile,
}) => {
  const mainItems: {
    id: ModuleId;
    label: string;
    icon: React.ReactNode;
    rightText?: string;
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
      rightText: occupiedTablesCount > 0 ? String(occupiedTablesCount) : undefined,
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
      rightText: activeKitchenCount > 0 ? String(activeKitchenCount) : undefined,
    },
    {
      id: 'caja',
      label: 'Caja',
      icon: <IconCaja className="w-4 h-4 shrink-0" />,
      rightText: isCashRegisterOpen ? 'Abierta' : 'Cerrada',
    },
  ];

  const handleSelect = (mod: ModuleId) => {
    onSelectModule(mod);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <aside className="no-print w-[240px] lg:w-[224px] shrink-0 bg-[#000000] text-[#ffffff] flex flex-col justify-between border-r border-[#1a1a1a] select-none h-full overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Brand header */}
        <div className="px-5 py-3.5 flex items-center justify-between lg:justify-center border-b border-[#1c1c1c] shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('comandar')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg px-1 py-0.5 flex items-center justify-center"
            aria-label="Chameleon POS Inicio"
          >
            <span className="inline-flex items-center justify-center select-none">
              <img
                src="/assets/aistudio/logo_816c81f8.jpg"
                alt="Chameleon"
                referrerPolicy="no-referrer"
                className="w-[140px] lg:w-[146px] h-auto object-contain block mix-blend-screen"
                style={{ filter: 'brightness(1.05) contrast(1.5) invert(1)' }}
              />
            </span>
          </button>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Cerrar menú"
              className="lg:hidden w-10 h-10 rounded-xl bg-[#121212] text-[#ffffff] flex items-center justify-center hover:bg-[#2d2d2d] transition-colors"
            >
              <IconClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable Navigation */}
        <div className="flex-1 overflow-y-auto pos-scroll-dark pb-2">
          <nav className="px-3.5 pt-4 space-y-1.5" aria-label="Navegación principal">
            {mainItems.map((item) => {
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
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
                  {item.rightText && (
                    <span
                      className={`text-[11.5px] tabular-nums ${
                        isActive ? 'text-[#ffffff]' : 'text-[#777777]'
                      }`}
                    >
                      {item.rightText}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Divider */}
          <div className="mx-5 my-3.5 border-t border-[#2d2d2d]" />

          {/* Secondary Navigation: Ajustes */}
          <div className="px-3.5">
            <button
              type="button"
              onClick={() => handleSelect('ajustes')}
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
      </div>

      {/* Bottom Brand & Support Card */}
      <div className="p-3.5 shrink-0">
        <div className="bg-[#121212] rounded-xl p-4 border border-[#1d1d1d]">
          <div className="flex items-center gap-2.5 mb-3">
            <ChameleonLogo size="sm" />
            <span className="h-3.5 w-[1px] bg-[#2d2d2d]" aria-hidden="true" />
            <span className="text-[12px] font-semibold tracking-wide text-[#ffffff]">POS</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#a3a3a3] mb-3">
            <button
              type="button"
              onClick={() => {
                onOpenInfoModal('ayuda');
                if (onCloseMobile) onCloseMobile();
              }}
              className="hover:text-[#ffffff] transition-colors whitespace-nowrap"
            >
              Centro de ayuda
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenInfoModal('soporte');
                if (onCloseMobile) onCloseMobile();
              }}
              className="hover:text-[#ffffff] transition-colors whitespace-nowrap"
            >
              Soporte
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenInfoModal('legal');
                if (onCloseMobile) onCloseMobile();
              }}
              className="hover:text-[#ffffff] transition-colors whitespace-nowrap"
            >
              Legal
            </button>
          </div>

          <p className="text-[10px] leading-relaxed text-[#666666]">
            Chameleon y Chameleon POS son marcas registradas de Chameleon Inc. © 2026
          </p>
        </div>
      </div>
    </aside>
  );
};
