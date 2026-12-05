import * as React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { IconChevronDown } from '../icons/PosIcons';

/**
 * Dropdown animado y reutilizable del POS.
 *
 * Mantiene la estética blanco/negro del sistema y reproduce el
 * comportamiento de la referencia: apertura/cierre con altura animada,
 * opciones que aparecen de arriba hacia abajo y un resaltado que sigue
 * al cursor (o a la opción seleccionada).
 */
export interface AnimatedSelectOption {
  value: string;
  label: string;
}

interface AnimatedSelectProps {
  value: string;
  options: AnimatedSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  /** Paleta del control. */
  tone?: 'light' | 'dark';
  /** `field` ocupa todo el ancho; `inline` es compacto tipo título. */
  variant?: 'field' | 'inline';
  size?: 'sm' | 'md';
  /** Superficie de los controles claros: sobre fondo blanco o sobre gris. */
  surface?: 'muted' | 'elevated';
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function useClickAway(
  ref: React.RefObject<HTMLElement | null>,
  handler: (event: MouseEvent | TouchEvent) => void,
) {
  React.useEffect(() => {
    const listener = (event: MouseEvent | TouchEvent) => {
      if (!ref.current || ref.current.contains(event.target as Node)) {
        return;
      }
      handler(event);
    };

    document.addEventListener('mousedown', listener);
    document.addEventListener('touchstart', listener);

    return () => {
      document.removeEventListener('mousedown', listener);
      document.removeEventListener('touchstart', listener);
    };
  }, [ref, handler]);
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      when: 'beforeChildren' as const,
      staggerChildren: 0.045,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: -10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.28,
      ease: [0.25, 0.1, 0.25, 1] as [number, number, number, number],
    },
  },
};

const TRIGGER_BASE =
  'inline-flex w-full items-center justify-between gap-2 transition-all duration-200 ease-in-out focus:outline-none disabled:pointer-events-none disabled:opacity-40';

const FIELD_SIZE = {
  sm: 'rounded-lg px-2.5 py-1.5 text-[12px]',
  md: 'rounded-xl px-3.5 py-2.5 text-[13.5px]',
} as const;

const INLINE_SIZE = {
  sm: 'rounded-lg px-2.5 py-1.5 text-[13px]',
  md: 'rounded-xl px-3 py-2 text-[15px]',
} as const;

const ROW_HEIGHT = {
  sm: 34,
  md: 40,
} as const;

export const AnimatedSelect: React.FC<AnimatedSelectProps> = ({
  value,
  options,
  onChange,
  ariaLabel,
  tone = 'light',
  variant = 'field',
  size = 'md',
  surface = 'muted',
  placeholder = 'Seleccionar',
  disabled = false,
  className,
}) => {
  const [open, setOpen] = React.useState(false);
  const [hovered, setHovered] = React.useState<string | null>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const layoutId = React.useId();

  useClickAway(rootRef, () => setOpen(false));

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;
  const highlightIndex =
    hovered !== null
      ? options.findIndex((option) => option.value === hovered)
      : selectedIndex;

  const rowHeight = ROW_HEIGHT[size];
  const dark = tone === 'dark';

  const triggerTone = dark
    ? open
      ? 'border-[#3f3f3f] bg-[#1a1a1a] text-[#ffffff]'
      : 'border-[#2d2d2d] bg-[#121212] text-[#ffffff] hover:border-[#3f3f3f]'
    : open
      ? 'border-[#000000]/20 bg-[#ffffff] text-[#000000] shadow-sm'
      : surface === 'elevated'
        ? 'border-[#e5e5e5] bg-[#ffffff] text-[#000000] hover:bg-[#fafafa]'
        : 'border-transparent bg-[#f6f6f6] text-[#000000] hover:bg-[#ededed]';

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (!open && (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = Math.min(selectedIndex + 1, options.length - 1);
      if (options[next]) onChange(options[next].value);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = Math.max(selectedIndex - 1, 0);
      if (options[prev]) onChange(options[prev].value);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} className={cn('relative', className)} onKeyDown={handleKeyDown}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-haspopup="listbox"
          title={selected?.label ?? placeholder}
          className={cn(
            TRIGGER_BASE,
            'border',
            variant === 'field' ? FIELD_SIZE[size] : INLINE_SIZE[size],
            variant === 'inline' && 'font-semibold',
            triggerTone,
          )}
        >
          <span className="min-w-0 truncate">{selected?.label ?? placeholder}</span>
          <motion.span
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="flex h-5 w-5 shrink-0 items-center justify-center"
          >
            <IconChevronDown className="h-4 w-4" />
          </motion.span>
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 1, y: 0, height: 0 }}
              animate={{
                opacity: 1,
                y: 0,
                height: 'auto',
                transition: {
                  type: 'spring',
                  stiffness: 500,
                  damping: 30,
                  mass: 1,
                },
              }}
              exit={{
                opacity: 0,
                y: 0,
                height: 0,
                transition: {
                  type: 'spring',
                  stiffness: 500,
                  damping: 30,
                  mass: 1,
                },
              }}
              className={cn(
                'absolute left-0 top-full z-[90] mt-2 overflow-hidden',
                variant === 'inline'
                  ? 'w-max min-w-full max-w-[260px]'
                  : size === 'sm'
                    ? 'w-max min-w-[190px] max-w-[250px]'
                    : 'w-full',
              )}
            >
              <motion.div
                initial={{ borderRadius: 8 }}
                animate={{ borderRadius: 12, transition: { duration: 0.2 } }}
                className={cn(
                  'w-full border p-1',
                  dark
                    ? 'border-[#2d2d2d] bg-[#121212]'
                    : 'border-[#e5e5e5] bg-[#ffffff] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.35)]',
                )}
                style={{ transformOrigin: 'top' }}
              >
                <div
                  role="listbox"
                  aria-label={ariaLabel}
                  className="relative max-h-[272px] overflow-y-auto py-1 pos-scroll-y"
                >
                  {options.length === 0 ? (
                    <p
                      className={cn(
                        'px-3.5 py-2 text-[12.5px]',
                        dark ? 'text-[#8a8a8a]' : 'text-[#8a8a8a]',
                      )}
                    >
                      Sin opciones disponibles
                    </p>
                  ) : (
                    <motion.div
                      className="relative"
                      variants={containerVariants}
                      initial="hidden"
                      animate="visible"
                    >
                      {highlightIndex >= 0 && (
                        <motion.div
                          layoutId={`${layoutId}-highlight`}
                          className={cn(
                            'pointer-events-none absolute inset-x-1 top-0 rounded-md',
                            dark ? 'bg-[#2a2a2a]' : 'bg-[#f1f1f1]',
                          )}
                          animate={{
                            y: highlightIndex * rowHeight,
                            height: rowHeight,
                          }}
                          transition={{
                            type: 'spring',
                            bounce: 0.15,
                            duration: 0.45,
                          }}
                        />
                      )}

                      {options.map((option) => {
                        const active = option.value === value;
                        const isHovered = hovered === option.value;
                        return (
                          <motion.button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={active}
                            variants={itemVariants}
                            whileTap={{ scale: 0.98 }}
                            onMouseEnter={() => setHovered(option.value)}
                            onMouseLeave={() => setHovered(null)}
                            onClick={() => {
                              onChange(option.value);
                              setOpen(false);
                            }}
                            style={{ height: rowHeight }}
                            className={cn(
                              'relative z-10 flex w-full items-center rounded-md px-3.5 text-left transition-colors duration-150 focus:outline-none',
                              size === 'sm' ? 'text-[12.5px]' : 'text-[13.5px]',
                              active || isHovered
                                ? dark
                                  ? 'text-[#ffffff]'
                                  : 'text-[#000000]'
                                : dark
                                  ? 'text-[#9e9e9e]'
                                  : 'text-[#666666]',
                            )}
                          >
                            <span className="truncate">{option.label}</span>
                            {active && (
                              <span
                                className={cn(
                                  'ml-auto h-1.5 w-1.5 shrink-0 rounded-full',
                                  dark ? 'bg-[#ffffff]' : 'bg-[#000000]',
                                )}
                              />
                            )}
                          </motion.button>
                        );
                      })}
                    </motion.div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
