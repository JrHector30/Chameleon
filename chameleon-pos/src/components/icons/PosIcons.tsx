import React from 'react';
import { CategoryIconKey } from '../../types/pos';

interface IconProps {
  className?: string;
}

export const ChameleonLogo: React.FC<{ className?: string; size?: 'md' | 'sm' }> = ({
  className = '',
  size = 'md',
}) => {
  const fontSize = size === 'md' ? 'text-[27px]' : 'text-[17px]';
  return (
    <span
      className={`inline-flex items-baseline select-none text-white leading-none tracking-[-0.025em] ${fontSize} ${className}`}
      style={{
        fontFamily: "'Oleo Script', cursive",
        transform: 'skewX(-6deg)',
      }}
    >
      Chameleon!
    </span>
  );
};

// Sidebar module SVG icons
export const IconDashboard: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="3" y="3" width="7" height="9" rx="1.8" />
    <rect x="14" y="3" width="7" height="5" rx="1.8" />
    <rect x="14" y="12" width="7" height="9" rx="1.8" />
    <rect x="3" y="16" width="7" height="5" rx="1.8" />
  </svg>
);

export const IconSalon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2.2" />
    <path d="M3 11h7" />
    <path d="M14 4v9" />
    <path d="M14 13h7" />
    <circle cx="7.5" cy="15.5" r="1.5" />
    <circle cx="17.5" cy="8.5" r="1.5" />
  </svg>
);

export const IconReservas: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 10h18" />
    <path d="m9.5 15.5 1.8 1.8 3.5-3.8" />
  </svg>
);

export const IconComandar: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M4 11h16" />
    <path d="M5 11a7 7 0 0 1 14 0" />
    <path d="M12 4V2.5" />
    <path d="M3 15.5h18" />
    <path d="M7 19h10" />
  </svg>
);

export const IconCocina: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M6 13.87A4 4 0 0 1 7.41 6a5.11 5.11 0 0 1 1.05-1.54 5 5 0 0 1 7.08 0A5.11 5.11 0 0 1 16.59 6 4 4 0 0 1 18 13.87V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1Z" />
    <path d="M6 17h12" />
  </svg>
);

export const IconCaja: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M4 12h16l1 7H3l1-7Z" />
    <path d="M6 12V6a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
    <path d="M9 8.5h6" />
    <path d="M10 15.5h4" />
  </svg>
);

export const IconFacturas: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M5 3h14v18l-2.3-1.5-2.35 1.5L12 19.5 9.65 21 7.3 19.5 5 21V3Z" />
    <path d="M8.5 8h7" />
    <path d="M8.5 12h7" />
    <path d="M8.5 16h4" />
  </svg>
);

export const IconAjustes: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

// Category solid silhouette icons matching screenshot style
export const IconSoup: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M3 13h18a9 9 0 0 1-18 0Z" />
    <path d="M16.8 6.4 13.6 11h2.1l2.7-3.9a.8.8 0 0 0-1.6-.7Z" />
    <circle cx="8" cy="7.5" r="1" />
    <circle cx="11" cy="6" r="1" />
    <circle cx="11" cy="9" r="0.9" />
  </svg>
);

export const IconSalad: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M3 13h18c0 4.4-3.6 8-8 8h-2c-4.4 0-8-3.6-8-8Z" />
    <path d="M10.2 11.5c-.6-2.5-2.6-4.2-4.8-4.2-.3 2.3 1.2 4.4 3.4 4.9h1.4Z" />
    <path d="M13 11.5c.3-2.9 2.2-5 4.6-5.5.4 2.4-1 4.8-3.2 5.5H13Z" />
    <path d="M11.6 11.5c-.4-2.2.3-4.6 1.8-6.2.8 1.9.7 4.3-.4 6.2h-1.4Z" />
  </svg>
);

export const IconPasta: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M3 13.5h18c0 3.9-3.6 7-8 7h-2c-4.4 0-8-3.1-8-7Z" />
    <path d="M5.2 12a6.8 6.8 0 0 1 13.6 0H5.2Zm2.3-1.4h9M7.2 8.7h9.6" stroke="currentColor" strokeWidth="1.2" />
    <path d="M6.5 11.5c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.9" />
    <path d="M8.5 11.5c0-1.9 1.6-3.4 3.5-3.4s3.5 1.5 3.5 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const IconBakery: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M4.5 16.5C3.5 14 4.5 9.5 9 7.8c3.6-1.4 8.5-.3 10.2 3.2 1.1 2.2.4 5.5-2.2 6.5-2.6 1-11.2 1.2-12.5-1Z" />
    <path d="M8.5 9.2 7.2 12.2M12 8.4l-1.3 3.2M15.4 9.1l-1.2 3" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconDrinks: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M6 5h9v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5Z" />
    <path d="M15 8h2.5a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H15" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M9 9v7M12 9v7" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export const IconDessert: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M4 12.5 16.5 6l3.5 6.5H4Z" />
    <path d="M4 13.8h16v4.7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-4.7Z" />
    <circle cx="15" cy="5.5" r="1.6" />
  </svg>
);

export const IconGrill: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M4 10c0-3.5 3.6-6 8-6s8 2.5 8 6c0 4-3.2 8-8 8s-8-4-8-8Z" />
    <path d="M8.5 9.5 15.5 13M8.5 13l7-3.5" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconSeafood: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M3 12c2.5-4 7-5.5 11.5-4.5L19 5l-1.5 5c1.3 1 2 2 2 2s-.7 1-2 2l1.5 5-4.5-2.5C10 17.5 5.5 16 3 12Z" />
    <circle cx="7.5" cy="11.5" r="1.2" fill="#ffffff" />
  </svg>
);

export const IconSpecial: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 3.5 14.7 9l6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.9l6-.9L12 3.5Z" />
  </svg>
);

export const CategoryIcon: React.FC<{ category: CategoryIconKey | string; className?: string }> = ({
  category,
  className,
}) => {
  switch (category) {
    case 'sopas':
      return <IconSoup className={className} />;
    case 'ensaladas':
      return <IconSalad className={className} />;
    case 'pastas':
      return <IconPasta className={className} />;
    case 'panaderia':
      return <IconBakery className={className} />;
    case 'bebidas':
      return <IconDrinks className={className} />;
    case 'postres':
      return <IconDessert className={className} />;
    case 'parrilla':
      return <IconGrill className={className} />;
    case 'mariscos':
      return <IconSeafood className={className} />;
    case 'especial':
      return <IconSpecial className={className} />;
    default:
      return <IconSpecial className={className} />;
  }
};

// Action icons
export const IconSearch: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const IconBroom: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M18.5 3.5 12 10" />
    <path d="M9.5 8.5 15.5 14.5" />
    <path d="M9.5 8.5 4.2 14.5c-.6.7-.5 1.8.2 2.4l2.7 2.4c.7.6 1.8.5 2.4-.2l6-4.6" />
    <path d="M6.2 17.5 8.3 15.2M8.4 19l1.8-2" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconMinus: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M5 12h14" />
  </svg>
);

export const IconPrint: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M6 9V3h12v6" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="7" rx="1" />
  </svg>
);

export const IconDownload: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 20h14" />
  </svg>
);

export const IconClock: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M5 13l4 4L19 7" />
  </svg>
);

export const IconNote: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
  </svg>
);

export const IconTable: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M4 9h16" />
    <path d="M12 9v10" />
    <path d="M8 19h8" />
    <path d="M3 13v6" />
    <path d="M21 13v6" />
  </svg>
);

export const IconMerge: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="3" y="4" width="7" height="7" rx="1.5" />
    <rect x="14" y="4" width="7" height="7" rx="1.5" />
    <path d="M6.5 11v2.5A2.5 2.5 0 0 0 9 16h6a2.5 2.5 0 0 0 2.5-2.5V11" />
    <path d="M12 16v4" />
    <path d="M9.5 18.5 12 21l2.5-2.5" />
  </svg>
);

export const IconPay: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="2.5" y="5.5" width="19" height="13" rx="2.2" />
    <path d="M2.5 10h19" />
    <path d="M6.5 14.5h4" />
  </svg>
);

export const IconMenu: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M4 7h16" />
    <path d="M4 12h16" />
    <path d="M4 17h16" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

export const IconArrowUp: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 19V5" />
    <path d="m5 12 7-7 7 7" />
  </svg>
);

export const IconArrowDown: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 5v14" />
    <path d="m19 12-7 7-7-7" />
  </svg>
);
