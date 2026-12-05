import React, { useEffect, useMemo, useState } from 'react';
import { useOperacion } from '../context/OperacionContext';
import type { ApiComanda, AreaDestinoApi } from '../types/api';
import {
  minutosDesde,
  semaforoTiempo,
} from '../lib/pos-mapping';
import type { KitchenStatus } from '../types/pos';
import { IconCheck, IconClock, IconCocina } from './icons/PosIcons';

interface CocinaViewProps {
  onToast: (title: string, subtitle: string) => void;
  onOpenCaja?: () => void;
}

type Vista = 'comandas' | 'lotes';
type Filtro = 'activas' | KitchenStatus;

const SEMAFORO_CLASES = {
  verde: {
    dot: 'bg-[#22c55e]',
    text: 'text-[#15803d]',
    border: 'border-l-[#22c55e]',
    chip: 'bg-[#e8f7ec] text-[#15803d]',
  },
  ambar: {
    dot: 'bg-[#f59e0b]',
    text: 'text-[#b45309]',
    border: 'border-l-[#f59e0b]',
    chip: 'bg-[#fef3c7] text-[#b45309]',
  },
  rojo: {
    dot: 'bg-[#ef4444]',
    text: 'text-[#b91c1c]',
    border: 'border-l-[#ef4444]',
    chip: 'bg-[#fee2e2] text-[#b91c1c]',
  },
} as const;

const ESTADO_A_KITCHEN: Record<ApiComanda['estado'], KitchenStatus> = {
  PENDIENTE: 'pendiente',
  PREPARANDO: 'preparando',
  LISTO: 'lista',
  ENTREGADO: 'entregada',
};

const KITCHEN_A_ESTADO = {
  pendiente: 'PENDIENTE',
  preparando: 'PREPARANDO',
  lista: 'LISTO',
  entregada: 'ENTREGADO',
} as const;

export const CocinaView: React.FC<CocinaViewProps> = ({ onToast, onOpenCaja }) => {
  const {
    bootstrap,
    comandas,
    socketConnected,
    actualizarEstadoComanda,
    actualizarEstadoDetalle,
  } = useOperacion();
  const cajaAbierta = Boolean(bootstrap?.caja);

  const [area, setArea] = useState<AreaDestinoApi>('COCINA');
  const [vista, setVista] = useState<Vista>('comandas');
  const [filtro, setFiltro] = useState<Filtro>('activas');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const delArea = useMemo(
    () =>
      comandas
        .filter((comanda) => comanda.detalles.some((detalle) => detalle.plato.areaDestino === area))
        .sort((a, b) => new Date(a.creadaEn).getTime() - new Date(b.creadaEn).getTime()),
    [comandas, area],
  );

  const counts = useMemo(() => {
    const contar = (estado: ApiComanda['estado']) =>
      delArea.filter((comanda) => comanda.estado === estado).length;
    return {
      pendiente: contar('PENDIENTE'),
      preparando: contar('PREPARANDO'),
      lista: contar('LISTO'),
      entregada: contar('ENTREGADO'),
    };
  }, [delArea]);

  const filtradas = useMemo(() => {
    if (filtro === 'activas') {
      return delArea.filter((comanda) => comanda.estado !== 'ENTREGADO');
    }
    return delArea.filter((comanda) => ESTADO_A_KITCHEN[comanda.estado] === filtro);
  }, [delArea, filtro]);

  /** Regla 3: agregación de lotes por plato dentro del área. */
  const lotes = useMemo(() => {
    const mapa = new Map<
      string,
      { platoId: string; nombre: string; cantidad: number; comandas: number; masVieja: number }
    >();

    filtradas
      .filter((comanda) => comanda.estado !== 'ENTREGADO')
      .forEach((comanda) => {
        const minutos = minutosDesde(comanda.creadaEn, nowMs);
        comanda.detalles
          .filter(
            (detalle) =>
              detalle.plato.areaDestino === area &&
              detalle.estado !== 'ENTREGADO' &&
              detalle.estado !== 'LISTO',
          )
          .forEach((detalle) => {
            const actual = mapa.get(detalle.plato.id);
            if (actual) {
              actual.cantidad += detalle.cantidad;
              actual.comandas += 1;
              actual.masVieja = Math.max(actual.masVieja, minutos);
            } else {
              mapa.set(detalle.plato.id, {
                platoId: detalle.plato.id,
                nombre: detalle.plato.nombre,
                cantidad: detalle.cantidad,
                comandas: 1,
                masVieja: minutos,
              });
            }
          });
      });

    return [...mapa.values()].sort((a, b) => b.cantidad - a.cantidad);
  }, [filtradas, area, nowMs]);

  const ejecutar = async (id: string, accion: () => Promise<unknown>, mensaje: string) => {
    setBusyId(id);
    try {
      await accion();
      onToast('KDS actualizado', mensaje);
    } catch (error) {
      onToast('No se pudo actualizar', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusyId(null);
    }
  };

  const cambiarEstado = (comanda: ApiComanda, estado: keyof typeof KITCHEN_A_ESTADO) =>
    ejecutar(
      comanda.id,
      () => actualizarEstadoComanda(comanda.id, KITCHEN_A_ESTADO[estado]),
      `Comanda #${comanda.id.slice(0, 6).toUpperCase()} → ${estado}.`,
    );

  const toggleDetalle = (comanda: ApiComanda, detalleId: string, estadoActual: string) => {
    const siguiente = estadoActual === 'LISTO' ? 'PREPARANDO' : 'LISTO';
    ejecutar(
      comanda.id,
      () => actualizarEstadoDetalle(comanda.id, detalleId, siguiente),
      `Ítem marcado como ${siguiente.toLowerCase()}.`,
    );
  };

  const totales = counts.pendiente + counts.preparando + counts.lista;

  if (!cajaAbierta) {
    return (
      <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5] h-full overflow-hidden">
        <header className="bg-[#ffffff] px-7 py-4 border-b border-[#efefef] shrink-0">
          <h1 className="text-[20px] font-semibold text-[#000000] tracking-tight">
            Cocina (KDS)
          </h1>
        </header>

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-[#ffffff] rounded-2xl p-8 max-w-md w-full text-center shadow-sm">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f3f3f3] text-[11.5px] font-semibold text-[#555555]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />
              Caja cerrada
            </span>
            <h2 className="text-[19px] font-semibold text-[#000000] mt-4">
              Cocina bloqueada
            </h2>
            <p className="text-[13px] text-[#666666] mt-2 leading-relaxed">
              No hay una caja abierta. Abre un turno para habilitar las mesas,
              recibir comandas y operar el KDS.
            </p>
            {onOpenCaja && (
              <button
                type="button"
                onClick={onOpenCaja}
                className="mt-5 w-full py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors"
              >
                Ir a Caja y abrir turno
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#f5f5f5] h-full overflow-hidden">
      <header className="bg-[#ffffff] px-7 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#efefef] shrink-0">
        <div className="flex items-baseline gap-4">
          <h1 className="text-[20px] font-semibold text-[#000000] tracking-tight">
            Cocina (KDS)
          </h1>
          <p className="text-[13px] text-[#7a7a7a] tabular-nums hidden sm:block">
            {counts.pendiente} pendientes · {counts.preparando} en preparación · {counts.lista} listas
          </p>
          <span
            className={`inline-flex items-center gap-1.5 text-[11.5px] px-2.5 py-1 rounded-full ${
              socketConnected ? 'bg-[#efefef] text-[#2d2d2d]' : 'bg-[#f7f7f7] text-[#8a8a8a]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                socketConnected ? 'bg-[#000000] animate-pulse' : 'bg-[#b0b0b0]'
              }`}
            />
            {socketConnected ? 'Tiempo real' : 'Sin conexión'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#f3f3f3] p-1 rounded-xl">
            {(['COCINA', 'BAR'] as AreaDestinoApi[]).map((opcion) => (
              <button
                key={opcion}
                type="button"
                onClick={() => setArea(opcion)}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                  area === opcion
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                {opcion === 'COCINA' ? 'Cocina' : 'Bar'}
              </button>
            ))}
          </div>

          <div className="flex items-center bg-[#f3f3f3] p-1 rounded-xl">
            {(
              [
                { id: 'comandas', label: 'Comandas' },
                { id: 'lotes', label: `Lotes (${lotes.length})` },
              ] as { id: Vista; label: string }[]
            ).map((opcion) => (
              <button
                key={opcion.id}
                type="button"
                onClick={() => setVista(opcion.id)}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                  vista === opcion.id
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:text-[#000000]'
                }`}
              >
                {opcion.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {vista === 'comandas' && (
        <div className="bg-[#ffffff] px-7 py-2.5 border-b border-[#f0f0f0] shrink-0 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'activas', label: `Activas (${totales})` },
                { id: 'pendiente', label: `Pendientes (${counts.pendiente})` },
                { id: 'preparando', label: `En fuego (${counts.preparando})` },
                { id: 'lista', label: `Listas (${counts.lista})` },
                { id: 'entregada', label: `Entregadas (${counts.entregada})` },
              ] as { id: Filtro; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFiltro(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                  filtro === tab.id
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#666666] hover:bg-[#f5f5f5] hover:text-[#000000]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#777777]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#22c55e]" /> &lt;10 min
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#f59e0b]" /> 10–20
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#ef4444]" /> &gt;20
            </span>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-5 pos-scroll-y">
        {vista === 'lotes' ? (
          lotes.length === 0 ? (
            <EmptyState
              title="Sin lotes pendientes"
              subtitle={`No hay platos de ${area.toLowerCase()} pendientes de preparar.`}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {lotes.map((lote) => {
                const semaforo = semaforoTiempo(lote.masVieja);
                const clases = SEMAFORO_CLASES[semaforo.nivel];
                return (
                  <article
                    key={lote.platoId}
                    className={`bg-[#ffffff] rounded-2xl p-5 border-l-4 ${clases.border}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#000000] truncate">
                          {lote.nombre}
                        </p>
                        <p className="text-[12px] text-[#7a7a7a] mt-0.5">
                          Presente en {lote.comandas} comanda{lote.comandas === 1 ? '' : 's'}
                        </p>
                      </div>
                      <span className="text-[34px] font-bold leading-none tabular-nums">
                        {lote.cantidad}
                      </span>
                    </div>

                    <div className="flex items-center justify-between mt-4">
                      <span className={`text-[11.5px] px-2.5 py-1 rounded-full ${clases.chip}`}>
                        {semaforo.label}
                      </span>
                      <span className="flex items-center gap-1.5 text-[12px] text-[#666666] tabular-nums">
                        <IconClock className="w-3.5 h-3.5" />
                        {lote.masVieja} min
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : filtradas.length === 0 ? (
          <EmptyState
            title="Sin comandas en esta vista"
            subtitle="Las nuevas órdenes enviadas desde el Salón aparecerán aquí al instante."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filtradas.map((comanda) => {
              const minutos = minutosDesde(comanda.creadaEn, nowMs);
              const semaforo = semaforoTiempo(minutos);
              const clases = SEMAFORO_CLASES[semaforo.nivel];
              const detallesArea = comanda.detalles.filter(
                (detalle) => detalle.plato.areaDestino === area,
              );
              const listos = detallesArea.filter(
                (detalle) => detalle.estado === 'LISTO' || detalle.estado === 'ENTREGADO',
              ).length;
              const estadoUi = ESTADO_A_KITCHEN[comanda.estado];

              const headerStyle =
                estadoUi === 'pendiente'
                  ? 'bg-[#000000] text-[#ffffff]'
                  : estadoUi === 'preparando'
                  ? 'bg-[#2d2d2d] text-[#ffffff]'
                  : estadoUi === 'lista'
                  ? 'bg-[#ececec] text-[#000000]'
                  : 'bg-[#f6f6f6] text-[#7a7a7a]';

              return (
                <article
                  key={comanda.id}
                  className={`bg-[#ffffff] rounded-2xl overflow-hidden flex flex-col justify-between border border-[#ebebeb] border-l-4 ${clases.border}`}
                >
                  <div>
                    <div className={`px-5 py-4 flex items-center justify-between ${headerStyle}`}>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[16px] font-bold tabular-nums">
                            #{comanda.id.slice(0, 6).toUpperCase()}
                          </span>
                          <span className="text-[13.5px] font-medium truncate">
                            Mesa {comanda.mesa?.numero ?? '—'}
                          </span>
                        </div>
                        <p
                          className={`text-[12px] mt-0.5 truncate ${
                            estadoUi === 'pendiente' || estadoUi === 'preparando'
                              ? 'text-[#b5b5b5]'
                              : 'text-[#666666]'
                          }`}
                        >
                          {comanda.mozo.nombre} · {comanda.detalles.length} ítems
                        </p>
                      </div>

                      <div className={`flex items-center gap-1.5 text-[13px] font-semibold tabular-nums ${clases.text}`}>
                        <IconClock className="w-4 h-4" />
                        <span>{minutos} min</span>
                      </div>
                    </div>

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between text-[12px] text-[#7a7a7a] mb-1">
                        <span className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${clases.dot}`} />
                          {semaforo.label}
                        </span>
                        <span className="tabular-nums">
                          {listos}/{detallesArea.length} listos
                        </span>
                      </div>

                      {detallesArea.map((detalle) => {
                        const completado =
                          detalle.estado === 'LISTO' || detalle.estado === 'ENTREGADO';
                        return (
                          <button
                            key={detalle.id}
                            type="button"
                            onClick={() => toggleDetalle(comanda, detalle.id, detalle.estado)}
                            disabled={busyId === comanda.id}
                            className={`w-full text-left p-3 rounded-xl flex items-start justify-between gap-3 transition-colors ${
                              completado
                                ? 'bg-[#f8f8f8] text-[#8a8a8a]'
                                : 'bg-[#f4f4f4] text-[#000000] hover:bg-[#ebebeb]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-[13.5px] font-medium ${
                                  completado ? 'line-through' : ''
                                }`}
                              >
                                <span className="font-bold tabular-nums mr-2">
                                  {detalle.cantidad}×
                                </span>
                                {detalle.plato.nombre}
                              </p>
                              {detalle.notas && (
                                <p className="text-[12px] text-[#555555] mt-1 bg-[#ffffff] rounded-md px-2 py-1 inline-block">
                                  Nota: {detalle.notas}
                                </p>
                              )}
                            </div>

                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 border transition-colors ${
                                completado
                                  ? 'bg-[#000000] border-[#000000] text-[#ffffff]'
                                  : 'bg-[#ffffff] border-[#cccccc] text-transparent'
                              }`}
                            >
                              <IconCheck className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-1 flex items-center gap-2.5">
                    {estadoUi === 'pendiente' && (
                      <button
                        type="button"
                        onClick={() => cambiarEstado(comanda, 'preparando')}
                        disabled={busyId === comanda.id}
                        className="w-full py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-40"
                      >
                        Iniciar preparación
                      </button>
                    )}

                    {estadoUi === 'preparando' && (
                      <>
                        <button
                          type="button"
                          onClick={() => cambiarEstado(comanda, 'pendiente')}
                          disabled={busyId === comanda.id}
                          className="px-4 py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-medium hover:bg-[#e5e5e5] transition-colors disabled:opacity-40"
                        >
                          Pausar
                        </button>
                        <button
                          type="button"
                          onClick={() => cambiarEstado(comanda, 'lista')}
                          disabled={busyId === comanda.id}
                          className="flex-1 py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-40"
                        >
                          Marcar lista
                        </button>
                      </>
                    )}

                    {estadoUi === 'lista' && (
                      <button
                        type="button"
                        onClick={() => cambiarEstado(comanda, 'entregada')}
                        disabled={busyId === comanda.id}
                        className="w-full py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-40"
                      >
                        Entregar a mesa
                      </button>
                    )}

                    {estadoUi === 'entregada' && (
                      <button
                        type="button"
                        onClick={() => cambiarEstado(comanda, 'preparando')}
                        disabled={busyId === comanda.id}
                        className="w-full py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-medium hover:bg-[#e5e5e5] transition-colors disabled:opacity-40"
                      >
                        Reabrir comanda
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

const EmptyState: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <div className="bg-[#ffffff] rounded-2xl px-6 py-16 text-center max-w-lg mx-auto mt-10">
    <div className="w-12 h-12 rounded-2xl bg-[#f3f3f3] text-[#000000] flex items-center justify-center mx-auto mb-3">
      <IconCocina className="w-5 h-5" />
    </div>
    <h2 className="text-[16px] font-semibold text-[#000000]">{title}</h2>
    <p className="text-[13.5px] text-[#7a7a7a] mt-1">{subtitle}</p>
  </div>
);
