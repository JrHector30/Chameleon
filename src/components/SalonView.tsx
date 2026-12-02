import React, { useEffect, useMemo, useState } from 'react';
import { useOperacion } from '../context/OperacionContext';
import type { ApiMesa, MetodoPagoApi } from '../types/api';
import type { RestaurantSettings } from '../types/pos';
import { totalDeComandas } from '../lib/pos-mapping';
import {
  IconCheck,
  IconClock,
  IconPlus,
  IconSalon,
  IconTable,
} from './icons/PosIcons';

interface SalonViewProps {
  settings: RestaurantSettings;
  onOpenComandar: (mesaId: string) => void;
  onToast: (title: string, subtitle: string) => void;
}

const METODOS: Array<{ id: MetodoPagoApi; label: string }> = [
  { id: 'EFECTIVO', label: 'Efectivo' },
  { id: 'TARJETA', label: 'Tarjeta' },
  { id: 'YAPE', label: 'Yape' },
  { id: 'PLIN', label: 'Plin' },
];

const ESTADO_LABEL: Record<string, string> = {
  LIBRE: 'Libre',
  OCUPADA: 'Ocupada',
  PAGANDO: 'Por cobrar',
};

const ESTADO_COMANDA: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PREPARANDO: 'En cocina',
  LISTO: 'Lista',
  ENTREGADO: 'Entregada',
};

function iniciales(nombre: string): string {
  return nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('');
}

export const SalonView: React.FC<SalonViewProps> = ({
  settings,
  onOpenComandar,
  onToast,
}) => {
  const {
    mesas,
    loading,
    socketConnected,
    unirMesas,
    desunirMesas,
    crearMesa,
    checkoutMesa,
    refreshMesas,
  } = useOperacion();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unionMode, setUnionMode] = useState(false);
  const [unionSel, setUnionSel] = useState<string[]>([]);
  const [metodo, setMetodo] = useState<MetodoPagoApi>('EFECTIVO');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (mesas.length === 0) return;
    if (selectedId && mesas.some((mesa) => mesa.id === selectedId)) return;
    const ocupada = mesas.find((mesa) => mesa.estado !== 'LIBRE');
    setSelectedId((ocupada ?? mesas[0]).id);
  }, [mesas, selectedId]);

  const roots = useMemo(
    () => mesas.filter((mesa) => !mesa.mesaPadreId),
    [mesas],
  );

  const mesaPorId = useMemo(
    () => new Map(mesas.map((mesa) => [mesa.id, mesa])),
    [mesas],
  );

  const selected = selectedId ? mesaPorId.get(selectedId) ?? null : null;

  const grupo = useMemo(() => {
    if (!selected) return [] as ApiMesa[];
    const raiz = selected.mesaPadreId
      ? mesaPorId.get(selected.mesaPadreId) ?? selected
      : selected;
    const ids = new Set<string>([raiz.id, ...raiz.mesasHijas.map((hija) => hija.id)]);
    return mesas.filter((mesa) => ids.has(mesa.id));
  }, [selected, mesas, mesaPorId]);

  const grupoTotal = useMemo(
    () => grupo.reduce((acc, mesa) => acc + totalDeComandas(mesa.comandas), 0),
    [grupo],
  );

  const grupoComandas = useMemo(
    () => grupo.flatMap((mesa) => mesa.comandas.map((comanda) => ({ ...comanda, mesa }))),
    [grupo],
  );

  const raiz = selected
    ? selected.mesaPadreId
      ? mesaPorId.get(selected.mesaPadreId) ?? selected
      : selected
    : null;

  const stats = useMemo(() => {
    const libres = mesas.filter((mesa) => mesa.estado === 'LIBRE').length;
    const ocupadas = mesas.filter((mesa) => mesa.estado === 'OCUPADA').length;
    const pagando = mesas.filter((mesa) => mesa.estado === 'PAGANDO').length;
    const consumo = mesas.reduce(
      (acc, mesa) => acc + totalDeComandas(mesa.comandas),
      0,
    );
    return { libres, ocupadas, pagando, consumo };
  }, [mesas]);

  const toggleUnion = (mesaId: string) => {
    setUnionSel((prev) =>
      prev.includes(mesaId)
        ? prev.filter((id) => id !== mesaId)
        : [...prev, mesaId],
    );
  };

  const handleClickMesa = (mesa: ApiMesa) => {
    if (unionMode) {
      toggleUnion(mesa.id);
      return;
    }
    setSelectedId(mesa.id);
  };

  const confirmarUnion = async () => {
    if (unionSel.length < 2) return;
    setBusy(true);
    try {
      const [padre, ...hijas] = unionSel;
      await unirMesas(padre, hijas);
      onToast(
        'Mesas unidas',
        `Mesa ${mesaPorId.get(padre)?.numero ?? ''} ahora agrupa ${unionSel.length} mesas.`,
      );
      setSelectedId(padre);
      setUnionMode(false);
      setUnionSel([]);
    } catch (error) {
      onToast('No se pudo unir', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const handleDesunir = async () => {
    if (!raiz) return;
    setBusy(true);
    try {
      await desunirMesas(raiz.id);
      onToast('Grupo desunido', `La mesa ${raiz.numero} quedó independiente.`);
    } catch (error) {
      onToast('No se pudo desunir', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const venta = await checkoutMesa(selected.id, metodo);
      onToast(
        'Mesa cobrada',
        `Venta ${venta.id.slice(0, 8)} · ${settings.currencySymbol}${Number(
          venta.total,
        ).toFixed(2)} (${metodo})`,
      );
    } catch (error) {
      onToast('Cobro rechazado', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const handleNuevaMesa = async () => {
    setBusy(true);
    try {
      const mesa = await crearMesa(4);
      setSelectedId(mesa.id);
      onToast('Mesa creada', `Mesa ${mesa.numero} disponible en el salón.`);
    } catch (error) {
      onToast('No se pudo crear la mesa', error instanceof Error ? error.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const formato = (valor: number) =>
    `${settings.currencySymbol}${valor.toFixed(2)}`;

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden bg-[#f5f5f5]">
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-[#ffffff] px-7 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#efefef] shrink-0">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[20px] font-semibold text-[#000000] tracking-tight">
              Salón
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 text-[11.5px] px-2.5 py-1 rounded-full ${
                socketConnected
                  ? 'bg-[#efefef] text-[#2d2d2d]'
                  : 'bg-[#ffffff] border border-[#e0e0e0] text-[#8a8a8a]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  socketConnected ? 'bg-[#000000]' : 'bg-[#b0b0b0]'
                }`}
              />
              {socketConnected ? 'En vivo' : 'Sin conexión'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setUnionMode((prev) => !prev);
                setUnionSel([]);
              }}
              className={`px-4 py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                unionMode
                  ? 'bg-[#000000] text-[#ffffff]'
                  : 'bg-[#f3f3f3] text-[#000000] hover:bg-[#e7e7e7]'
              }`}
            >
              {unionMode ? 'Cancelar unión' : 'Unir mesas'}
            </button>
            <button
              type="button"
              onClick={handleNuevaMesa}
              disabled={busy}
              className="px-4 py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-medium hover:bg-[#2d2d2d] transition-colors flex items-center gap-2 disabled:opacity-40"
            >
              <IconPlus className="w-3.5 h-3.5" />
              Nueva mesa
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5 pos-scroll-y">
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            {[
              { label: 'Libres', value: stats.libres },
              { label: 'Ocupadas', value: stats.ocupadas },
              { label: 'Por cobrar', value: stats.pagando },
              { label: 'Consumo en sala', value: formato(stats.consumo) },
            ].map((item, index) => (
              <div
                key={item.label}
                className={`rounded-2xl px-5 py-4 ${
                  index === 3
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'bg-[#ffffff] text-[#000000]'
                }`}
              >
                <p
                  className={`text-[12px] font-medium ${
                    index === 3 ? 'text-[#a3a3a3]' : 'text-[#7a7a7a]'
                  }`}
                >
                  {item.label}
                </p>
                <p className="text-[22px] font-bold tracking-tight tabular-nums mt-1">
                  {item.value}
                </p>
              </div>
            ))}
          </section>

          {unionMode && (
            <div className="mb-4 bg-[#000000] text-[#ffffff] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px]">
                Selecciona 2 o más mesas. La primera será la mesa principal del grupo.
              </p>
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#a3a3a3] tabular-nums">
                  {unionSel.length} seleccionadas
                </span>
                <button
                  type="button"
                  onClick={confirmarUnion}
                  disabled={unionSel.length < 2 || busy}
                  className="px-4 py-2 rounded-lg bg-[#ffffff] text-[#000000] text-[12.5px] font-semibold disabled:opacity-40"
                >
                  Confirmar unión
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="bg-[#ffffff] rounded-2xl px-6 py-16 text-center text-[13.5px] text-[#7a7a7a]">
              Cargando salón…
            </div>
          ) : mesas.length === 0 ? (
            <div className="bg-[#ffffff] rounded-2xl px-6 py-16 text-center">
              <IconSalon className="w-8 h-8 mx-auto text-[#b0b0b0]" />
              <p className="text-[15px] font-semibold text-[#000000] mt-3">
                Aún no hay mesas configuradas
              </p>
              <p className="text-[13px] text-[#7a7a7a] mt-1">
                Crea la primera mesa para empezar a tomar pedidos.
              </p>
            </div>
          ) : (
            <section className="bg-[#ffffff] rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-[16.5px] font-semibold text-[#000000]">
                    Plano del salón
                  </h2>
                  <p className="text-[12.5px] text-[#7a7a7a] mt-0.5">
                    Pulsa una mesa para ver su consumo; activa “Unir mesas” para agrupar.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11.5px] text-[#666666]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#d9d9d9]" /> Libre
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#000000]" /> Ocupada
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#7a7a7a]" /> Por cobrar
                  </span>
                </div>
              </div>

              <div
                className="rounded-2xl p-5 bg-[#fafafa] border border-[#efefef] grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 1px 1px, #e4e4e4 1px, transparent 0)',
                  backgroundSize: '22px 22px',
                }}
              >
                {roots.map((root) => {
                  const hijas = root.mesasHijas
                    .map((hija) => mesaPorId.get(hija.id))
                    .filter((mesa): mesa is ApiMesa => Boolean(mesa));
                  const enGrupo = hijas.length > 0;

                  return (
                    <div
                      key={root.id}
                      className={`rounded-3xl p-2.5 ${
                        enGrupo ? 'border border-dashed border-[#bdbdbd] bg-[#ffffff]/70' : ''
                      }`}
                    >
                      {enGrupo && (
                        <p className="text-[10.5px] uppercase tracking-wide text-[#8a8a8a] px-2 pb-2">
                          Grupo Mesa {root.numero} + {hijas.map((h) => h.numero).join(' + ')}
                        </p>
                      )}

                      <div className={enGrupo ? 'flex flex-wrap gap-2.5' : ''}>
                        {[root, ...hijas].map((mesa) => {
                          const total = totalDeComandas(mesa.comandas);
                          const isSelected = selectedId === mesa.id;
                          const isUnionSel = unionSel.includes(mesa.id);
                          const ocupada = mesa.estado !== 'LIBRE';
                          const comanda = mesa.comandas[0];

                          const cardStyle =
                            mesa.estado === 'OCUPADA'
                              ? 'bg-[#000000] text-[#ffffff]'
                              : mesa.estado === 'PAGANDO'
                              ? 'bg-[#3a3a3a] text-[#ffffff]'
                              : 'bg-[#ffffff] text-[#000000] border border-[#e5e5e5]';

                          const ancho = enGrupo
                            ? 'w-[calc(50%-0.35rem)]'
                            : 'w-full';

                          return (
                            <button
                              key={mesa.id}
                              type="button"
                              onClick={() => handleClickMesa(mesa)}
                              aria-pressed={isSelected}
                              className={`relative text-left rounded-3xl p-4 transition-all flex flex-col justify-between min-h-[132px] aspect-[4/3] ${ancho} ${cardStyle} ${
                                isSelected ? 'ring-2 ring-offset-2 ring-[#000000]' : ''
                              } ${isUnionSel ? 'ring-2 ring-[#000000] ring-dashed' : ''}`}
                            >
                              <div className="flex items-start justify-between w-full">
                                <div>
                                  <p className="text-[11px] uppercase tracking-wide opacity-60">
                                    Mesa
                                  </p>
                                  <p className="text-[28px] font-bold leading-none tabular-nums mt-1">
                                    {mesa.numero}
                                  </p>
                                </div>
                                <div
                                  className={`flex items-center gap-1 text-[10.5px] px-2 py-1 rounded-full ${
                                    ocupada
                                      ? 'bg-[#ffffff]/15 text-[#ffffff]'
                                      : 'bg-[#f3f3f3] text-[#666666]'
                                  }`}
                                >
                                  <IconTable className="w-3 h-3" />
                                  {mesa.capacidad}
                                </div>
                              </div>

                              <div className="w-full mt-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-[11.5px] ${
                                      ocupada ? 'text-[#c7c7c7]' : 'text-[#7a7a7a]'
                                    }`}
                                  >
                                    {ESTADO_LABEL[mesa.estado]}
                                  </span>
                                  {comanda && (
                                    <span
                                      className={`flex items-center gap-1 text-[10.5px] ${
                                        ocupada ? 'text-[#c7c7c7]' : 'text-[#7a7a7a]'
                                      }`}
                                    >
                                      <IconClock className="w-3 h-3" />
                                      {Math.max(
                                        0,
                                        Math.floor(
                                          (now - new Date(comanda.creadaEn).getTime()) / 60000,
                                        ),
                                      )}{' '}
                                      min
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-end justify-between gap-2 mt-1">
                                  <span className="text-[15px] font-semibold tabular-nums">
                                    {total > 0 ? formato(total) : 'Disponible'}
                                  </span>
                                  {comanda && (
                                    <span
                                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                                        ocupada
                                          ? 'bg-[#ffffff]/15 text-[#ffffff]'
                                          : 'bg-[#f3f3f3] text-[#555555]'
                                      }`}
                                    >
                                      {ESTADO_COMANDA[comanda.estado] ?? comanda.estado}
                                    </span>
                                  )}
                                </div>

                                {comanda && (
                                  <p
                                    className={`text-[11px] mt-1 truncate ${
                                      ocupada ? 'text-[#a3a3a3]' : 'text-[#8a8a8a]'
                                    }`}
                                  >
                                    {comanda.mozo.nombre} · {comanda.detalles.length} ítems
                                  </p>
                                )}
                              </div>

                              {isUnionSel && (
                                <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#ffffff] text-[#000000] border-2 border-[#000000] flex items-center justify-center">
                                  <IconCheck className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Detalle lateral */}
      <aside className="w-[340px] shrink-0 bg-[#ffffff] border-l border-[#efefef] flex flex-col h-full">
        <div className="px-6 py-5 border-b border-[#efefef] shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[#000000]">Detalle de mesa</h2>
            <button
              type="button"
              onClick={() => void refreshMesas()}
              className="text-[12px] text-[#7a7a7a] hover:text-[#000000]"
            >
              Actualizar
            </button>
          </div>

          {selected ? (
            <div className="mt-4">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-[#8a8a8a]">
                    {raiz && raiz.mesasHijas.length > 0
                      ? `Grupo Mesa ${raiz.numero}`
                      : `Mesa ${selected.numero}`}
                  </p>
                  <p className="text-[30px] font-bold leading-none tabular-nums mt-1">
                    {selected.numero}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#8a8a8a]">{ESTADO_LABEL[selected.estado]}</p>
                  <p className="text-[20px] font-semibold tabular-nums mt-0.5">
                    {formato(grupoTotal)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-3 text-[11.5px] text-[#666666]">
                <span className="px-2 py-1 rounded-full bg-[#f4f4f4]">
                  {selected.capacidad} pax
                </span>
                {grupo.length > 1 && (
                  <span className="px-2 py-1 rounded-full bg-[#000000] text-[#ffffff]">
                    {grupo.length} mesas unidas
                  </span>
                )}
                {grupoComandas[0] && (
                  <span className="px-2 py-1 rounded-full bg-[#f4f4f4]">
                    {iniciales(grupoComandas[0].mozo.nombre)}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-[#8a8a8a] mt-4">Selecciona una mesa del plano.</p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 pos-scroll-y">
          {selected && grupoComandas.length === 0 && (
            <div className="rounded-2xl bg-[#f7f7f7] px-4 py-6 text-center">
              <p className="text-[13px] font-medium text-[#000000]">Mesa sin consumo</p>
              <p className="text-[12px] text-[#8a8a8a] mt-1">
                Abre una comanda para empezar a cargar platos.
              </p>
            </div>
          )}

          {grupoComandas.map((comanda) => {
            const total = totalDeComandas([comanda]);
            return (
              <div key={comanda.id} className="rounded-2xl border border-[#efefef] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[#000000] truncate">
                      #{comanda.id.slice(0, 6).toUpperCase()} · Mesa {comanda.mesa.numero}
                    </p>
                    <p className="text-[11px] text-[#8a8a8a] mt-0.5">
                      {comanda.mozo.nombre}
                    </p>
                  </div>
                  <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-[#f3f3f3] text-[#555555] shrink-0">
                    {ESTADO_COMANDA[comanda.estado] ?? comanda.estado}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5">
                  {comanda.detalles.map((detalle) => (
                    <div
                      key={detalle.id}
                      className="flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <span className="text-[#333333] truncate">
                        {detalle.cantidad}× {detalle.plato.nombre}
                      </span>
                      <span className="text-[#000000] tabular-nums shrink-0">
                        {formato(Number(detalle.precioUnitario) * detalle.cantidad)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-[#f0f0f0] mt-3 pt-2.5">
                  <span className="text-[11.5px] text-[#8a8a8a]">
                    {comanda.detalles.reduce((acc, item) => acc + item.cantidad, 0)} ítems
                  </span>
                  <span className="text-[13.5px] font-semibold tabular-nums">
                    {formato(total)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {selected && (
          <div className="px-6 py-5 border-t border-[#efefef] shrink-0 space-y-3">
            <button
              type="button"
              onClick={() => onOpenComandar(selected.id)}
              className="w-full py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13.5px] font-semibold hover:bg-[#e7e7e7] transition-colors"
            >
              Abrir comanda
            </button>

            {raiz && raiz.mesasHijas.length > 0 && (
              <button
                type="button"
                onClick={handleDesunir}
                disabled={busy}
                className="w-full py-2.5 rounded-xl border border-[#e0e0e0] text-[#333333] text-[12.5px] font-medium hover:bg-[#f7f7f7] transition-colors disabled:opacity-40"
              >
                Desunir grupo
              </button>
            )}

            {grupoTotal > 0 && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {METODOS.map((opcion) => (
                    <button
                      key={opcion.id}
                      type="button"
                      onClick={() => setMetodo(opcion.id)}
                      className={`py-2 rounded-lg text-[12px] font-medium transition-colors ${
                        metodo === opcion.id
                          ? 'bg-[#000000] text-[#ffffff]'
                          : 'bg-[#f4f4f4] text-[#333333] hover:bg-[#e9e9e9]'
                      }`}
                    >
                      {opcion.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={busy}
                  className="w-full py-3.5 rounded-xl bg-[#000000] text-[#ffffff] text-[14px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-40"
                >
                  {busy ? 'Procesando…' : `Cobrar ${formato(grupoTotal)}`}
                </button>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
