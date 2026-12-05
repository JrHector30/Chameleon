import { useEffect, useState } from 'react';

/**
 * Los ambientes del salón se guardan en la terminal.
 *
 * El backend todavía no modela ambientes, así que esta capa mantiene la
 * configuración local de zonas y la asignación de mesas por número. Al ser
 * datos de operación de la terminal, sobreviven a recargas y se comparten
 * entre pestañas mediante storage/eventos.
 */
export interface AmbienteLocal {
  id: string;
  nombre: string;
  descripcion: string;
}

export interface AmbientesState {
  ambientes: AmbienteLocal[];
  /** Número de mesa -> id de ambiente. */
  asignaciones: Record<string, string>;
  /** Número de mesa -> nombre visible personalizado. */
  nombres: Record<string, string>;
  /** Número de mesa -> capacidad ajustada localmente. */
  capacidades: Record<string, number>;
}

const AMBIENTES_KEY = 'chameleon.ambientes.v1';
const EVENTO_AMBIENTES = 'chameleon:ambientes';

const AMBIENTES_BASE: AmbienteLocal[] = [
  {
    id: 'ambiente-salon-principal',
    nombre: 'Salón Principal',
    descripcion: 'Mesas junto a las ventanas y el acceso principal.',
  },
  {
    id: 'ambiente-terraza',
    nombre: 'Terraza',
    descripcion: 'Zona al aire libre para servicio de tarde y noche.',
  },
  {
    id: 'ambiente-barra',
    nombre: 'Barra',
    descripcion: 'Mesas altas frente a la barra y zona de espera.',
  },
];

function estadoInicial(): AmbientesState {
  const asignaciones: Record<string, string> = {};
  for (let numero = 1; numero <= 12; numero += 1) {
    asignaciones[String(numero)] =
      numero <= 4
        ? AMBIENTES_BASE[0].id
        : numero <= 8
        ? AMBIENTES_BASE[1].id
        : AMBIENTES_BASE[2].id;
  }
  return {
    ambientes: AMBIENTES_BASE,
    asignaciones,
    nombres: {},
    capacidades: {},
  };
}

function normalizar(raw: unknown): AmbientesState {
  const base = estadoInicial();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<AmbientesState>;
  const ambientes = Array.isArray(data.ambientes)
    ? data.ambientes.filter(
        (ambiente): ambiente is AmbienteLocal =>
          Boolean(
            ambiente &&
              typeof ambiente.id === 'string' &&
              typeof ambiente.nombre === 'string' &&
              typeof ambiente.descripcion === 'string',
          ),
      )
    : [];

  return {
    ambientes: ambientes.length > 0 ? ambientes : base.ambientes,
    asignaciones:
      data.asignaciones && typeof data.asignaciones === 'object'
        ? { ...base.asignaciones, ...data.asignaciones }
        : base.asignaciones,
    nombres:
      data.nombres && typeof data.nombres === 'object'
        ? { ...data.nombres }
        : {},
    capacidades:
      data.capacidades && typeof data.capacidades === 'object'
        ? { ...data.capacidades }
        : {},
  };
}

export function cargarAmbientes(): AmbientesState {
  if (typeof window === 'undefined') return estadoInicial();
  try {
    const raw = window.localStorage.getItem(AMBIENTES_KEY);
    if (!raw) return estadoInicial();
    return normalizar(JSON.parse(raw));
  } catch {
    return estadoInicial();
  }
}

export function guardarAmbientes(state: AmbientesState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AMBIENTES_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(EVENTO_AMBIENTES));
  } catch {
    // La terminal puede estar en modo privado: mantenemos los datos en memoria.
  }
}

export function mutarAmbientes(
  actualizar: (previo: AmbientesState) => AmbientesState,
): AmbientesState {
  const siguiente = actualizar(cargarAmbientes());
  guardarAmbientes(siguiente);
  return siguiente;
}

export function ambienteIdDeMesa(state: AmbientesState, numero: number): string {
  return (
    state.asignaciones[String(numero)] ?? state.ambientes[0]?.id ?? ''
  );
}

export function ambienteDeMesa(
  state: AmbientesState,
  numero: number,
): AmbienteLocal | null {
  const id = ambienteIdDeMesa(state, numero);
  return state.ambientes.find((ambiente) => ambiente.id === id) ?? null;
}

export function nombreDeMesa(state: AmbientesState, numero: number): string {
  return state.nombres[String(numero)]?.trim() || `Mesa ${numero}`;
}

export function capacidadDeMesa(
  state: AmbientesState,
  numero: number,
  porDefecto: number,
): number {
  return state.capacidades[String(numero)] ?? porDefecto;
}

export function useAmbientes(): AmbientesState {
  const [state, setState] = useState<AmbientesState>(cargarAmbientes);

  useEffect(() => {
    const actualizar = () => setState(cargarAmbientes());
    window.addEventListener(EVENTO_AMBIENTES, actualizar);
    window.addEventListener('storage', actualizar);
    return () => {
      window.removeEventListener(EVENTO_AMBIENTES, actualizar);
      window.removeEventListener('storage', actualizar);
    };
  }, []);

  return state;
}
