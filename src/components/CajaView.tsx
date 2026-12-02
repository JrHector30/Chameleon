import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, mensajeError } from '../lib/api';
import type { ApiCajaResumen } from '../types/api';
import type { RestaurantSettings } from '../types/pos';
import { IconCaja, IconCheck, IconPlus } from './icons/PosIcons';

interface CajaViewProps {
  settings: RestaurantSettings;
  onToast: (title: string, subtitle: string) => void;
  onRefresh?: () => void | Promise<void>;
}

const METODO_LABEL: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  YAPE: 'Yape',
  PLIN: 'Plin',
};

const TIPO_LABEL: Record<string, string> = {
  APERTURA: 'Apertura',
  VENTA: 'Venta',
  INGRESO: 'Ingreso',
  EGRESO: 'Egreso',
  AJUSTE: 'Ajuste',
  CIERRE: 'Cierre',
};

function fecha(iso: string): string {
  return new Date(iso).toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CajaView: React.FC<CajaViewProps> = ({
  settings,
  onToast,
  onRefresh,
}) => {
  const [cajas, setCajas] = useState<ApiCajaResumen[]>([]);
  const [actual, setActual] = useState<ApiCajaResumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [apertura, setApertura] = useState('0');
  const [cierre, setCierre] = useState('');
  const [movTipo, setMovTipo] = useState<'INGRESO' | 'EGRESO'>('INGRESO');
  const [movMonto, setMovMonto] = useState('');
  const [movDescripcion, setMovDescripcion] = useState('');
  const [expandida, setExpandida] = useState<string | null>(null);

  const money = useCallback(
    (valor: string | number) =>
      `${settings.currencySymbol}${Number(valor).toFixed(2)}`,
    [settings.currencySymbol],
  );

  const cargar = useCallback(async () => {
    try {
      const [lista, abierta] = await Promise.all([api.cajas(), api.cajaActual()]);
      setCajas(lista.cajas);
      setActual(abierta.caja);
      if (abierta.caja) setCierre(abierta.caja.efectivoEsperado);
    } catch (caught) {
      onToast('No se pudo cargar la caja', mensajeError(caught));
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const historial = useMemo(
    () => cajas.filter((caja) => caja.id !== actual?.id),
    [cajas, actual],
  );

  const diferenciaPrevista = useMemo(() => {
    if (!actual) return 0;
    const declarado = Number(cierre);
    if (Number.isNaN(declarado)) return 0;
    return Math.round((declarado - Number(actual.efectivoEsperado)) * 100) / 100;
  }, [actual, cierre]);

  const handleAbrir = async (e: React.FormEvent) => {
    e.preventDefault();
    const monto = Number(apertura);
    if (Number.isNaN(monto) || monto < 0) {
      onToast('Monto inválido', 'Ingresa un monto de apertura válido.');
      return;
    }
    setBusy(true);
    try {
      await api.abrirCaja({ montoApertura: monto });
      await cargar();
      await onRefresh?.();
      onToast('Caja abierta', `Turno iniciado con ${money(monto)}.`);
    } catch (caught) {
      onToast('No se pudo abrir la caja', mensajeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const handleCerrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actual) return;
    const declarado = Number(cierre);
    if (Number.isNaN(declarado) || declarado < 0) {
      onToast('Monto inválido', 'Ingresa el efectivo contado al cierre.');
      return;
    }
    setBusy(true);
    try {
      await api.cerrarCaja(actual.id, { montoCierre: declarado });
      await cargar();
      await onRefresh?.();
      onToast(
        'Caja cerrada',
        diferenciaPrevista === 0
          ? 'El arqueo cuadra perfectamente.'
          : `Diferencia de ${money(diferenciaPrevista)} registrada.`,
      );
    } catch (caught) {
      onToast('No se pudo cerrar la caja', mensajeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const handleMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actual) return;
    const monto = Number(movMonto);
    if (Number.isNaN(monto) || monto <= 0) {
      onToast('Monto inválido', 'Ingresa un monto mayor a cero.');
      return;
    }
    setBusy(true);
    try {
      await api.registrarMovimientoCaja(actual.id, {
        tipo: movTipo,
        monto,
        descripcion: movDescripcion.trim() || undefined,
      });
      setMovMonto('');
      setMovDescripcion('');
      await cargar();
      onToast(
        movTipo === 'INGRESO' ? 'Ingreso registrado' : 'Egreso registrado',
        `${money(monto)} en caja.`,
      );
    } catch (caught) {
      onToast('No se pudo registrar el movimiento', mensajeError(caught));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#f5f5f5] text-[#7a7a7a] text-[13.5px]">
        Cargando caja…
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-[#f5f5f5] pos-scroll-y">
      <header className="bg-[#ffffff] px-7 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#efefef] shrink-0">
        <div className="flex items-baseline gap-4">
          <h1 className="text-[20px] font-semibold text-[#000000] tracking-tight">
            Caja
          </h1>
          <p className="text-[13px] text-[#7a7a7a] tabular-nums hidden md:block">
            {actual
              ? `Turno abierto · ${actual.usuario.nombre} · desde ${fecha(actual.abiertaEn)}`
              : 'Sin turno abierto'}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-medium ${
            actual ? 'bg-[#e8f7ec] text-[#15803d]' : 'bg-[#f3f3f3] text-[#666666]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${actual ? 'bg-[#22c55e]' : 'bg-[#bdbdbd]'}`}
          />
          {actual ? 'Abierta' : 'Cerrada'}
        </span>
      </header>

      <div className="px-6 py-5 space-y-5">
        {!actual ? (
          <form
            onSubmit={handleAbrir}
            className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 max-w-xl space-y-4"
          >
            <div>
              <h2 className="text-[16.5px] font-semibold">Apertura de Caja</h2>
              <p className="text-[12.5px] text-[#a3a3a3] mt-1 leading-relaxed">
                Registra el efectivo inicial del turno. A partir de aquí se acumulan
                ventas, ingresos y egresos hasta el cierre.
              </p>
            </div>
            <div>
              <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                Monto de apertura ({settings.currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={apertura}
                onChange={(e) => setApertura(e.target.value)}
                className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[14px] text-[#ffffff] tabular-nums focus:outline-none focus:border-[#ffffff]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#ffffff] text-[#000000] text-[13.5px] font-semibold hover:bg-[#eaeaea] transition-colors disabled:opacity-50"
            >
              {busy ? 'Abriendo…' : 'Abrir Caja'}
            </button>
          </form>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#ffffff] rounded-2xl p-5">
                <p className="text-[12px] text-[#7a7a7a]">Apertura</p>
                <p className="text-[20px] font-semibold text-[#000000] tabular-nums mt-1">
                  {money(actual.montoApertura)}
                </p>
              </div>
              <div className="bg-[#ffffff] rounded-2xl p-5">
                <p className="text-[12px] text-[#7a7a7a]">Ventas del turno</p>
                <p className="text-[20px] font-semibold text-[#000000] tabular-nums mt-1">
                  {money(actual.totalVentas)}
                </p>
                <p className="text-[11.5px] text-[#8a8a8a] mt-0.5">
                  {actual.tickets} ticket{actual.tickets === 1 ? '' : 's'}
                </p>
              </div>
              <div className="bg-[#ffffff] rounded-2xl p-5">
                <p className="text-[12px] text-[#7a7a7a]">Efectivo esperado</p>
                <p className="text-[20px] font-semibold text-[#000000] tabular-nums mt-1">
                  {money(actual.efectivoEsperado)}
                </p>
              </div>
              <div className="bg-[#ffffff] rounded-2xl p-5">
                <p className="text-[12px] text-[#7a7a7a]">Ingresos / Egresos</p>
                <p className="text-[20px] font-semibold text-[#000000] tabular-nums mt-1">
                  {money(actual.ingresos)}
                  <span className="text-[#8a8a8a] font-normal">
                    {' '}
                    / {money(actual.egresos)}
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#ffffff] rounded-2xl p-6">
                <h2 className="text-[15px] font-semibold text-[#000000] mb-3">
                  Desglose por método
                </h2>
                {actual.porMetodo.length === 0 ? (
                  <p className="text-[13px] text-[#8a8a8a]">
                    Todavía no hay ventas en este turno.
                  </p>
                ) : (
                  <div className="divide-y divide-[#f2f2f2]">
                    {actual.porMetodo.map((metodo) => (
                      <div
                        key={metodo.metodoPago}
                        className="py-2.5 flex items-center justify-between"
                      >
                        <span className="text-[13.5px] text-[#333333]">
                          {METODO_LABEL[metodo.metodoPago] ?? metodo.metodoPago}
                          <span className="text-[11.5px] text-[#9a9a9a] ml-2">
                            {metodo.tickets} ticket{metodo.tickets === 1 ? '' : 's'}
                          </span>
                        </span>
                        <span className="text-[13.5px] font-semibold text-[#000000] tabular-nums">
                          {money(metodo.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleMovimiento}
                className="bg-[#ffffff] rounded-2xl p-6 space-y-3"
              >
                <h2 className="text-[15px] font-semibold text-[#000000]">
                  Movimiento de efectivo
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {(['INGRESO', 'EGRESO'] as const).map((tipo) => (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => setMovTipo(tipo)}
                      className={`py-2 rounded-xl text-[12.5px] font-medium transition-colors ${
                        movTipo === tipo
                          ? 'bg-[#000000] text-[#ffffff]'
                          : 'bg-[#f5f5f5] text-[#666666]'
                      }`}
                    >
                      {TIPO_LABEL[tipo]}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={movMonto}
                    onChange={(e) => setMovMonto(e.target.value)}
                    placeholder="Monto"
                    className="bg-[#f7f7f7] border border-[#e9e9e9] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] tabular-nums focus:outline-none focus:border-[#000000]"
                  />
                  <input
                    type="text"
                    value={movDescripcion}
                    onChange={(e) => setMovDescripcion(e.target.value)}
                    placeholder="Motivo (opcional)"
                    className="bg-[#f7f7f7] border border-[#e9e9e9] rounded-xl px-3.5 py-2.5 text-[13.5px] text-[#000000] focus:outline-none focus:border-[#000000]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[13px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <IconPlus className="w-3.5 h-3.5" />
                  Registrar {TIPO_LABEL[movTipo].toLowerCase()}
                </button>
              </form>
            </div>

            <form
              onSubmit={handleCerrar}
              className="bg-[#000000] text-[#ffffff] rounded-2xl p-6 space-y-4"
            >
              <div>
                <h2 className="text-[16.5px] font-semibold">Cierre y Arqueo</h2>
                <p className="text-[12.5px] text-[#a3a3a3] mt-1 leading-relaxed">
                  Cuenta el efectivo físico e ingrésalo. La diferencia se calcula
                  contra el efectivo esperado de {money(actual.efectivoEsperado)}.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] text-[#a3a3a3] mb-1.5">
                    Efectivo contado ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={cierre}
                    onChange={(e) => setCierre(e.target.value)}
                    className="w-full bg-[#121212] border border-[#2d2d2d] rounded-xl px-3.5 py-2.5 text-[14px] text-[#ffffff] tabular-nums focus:outline-none focus:border-[#ffffff]"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <p className="text-[12px] text-[#a3a3a3] mb-1.5">Diferencia</p>
                  <p
                    className={`text-[20px] font-semibold tabular-nums ${
                      diferenciaPrevista === 0
                        ? 'text-[#22c55e]'
                        : 'text-[#f59e0b]'
                    }`}
                  >
                    {diferenciaPrevista > 0 ? '+' : ''}
                    {money(diferenciaPrevista)}
                  </p>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-[#ffffff] text-[#000000] text-[13.5px] font-semibold hover:bg-[#eaeaea] transition-colors disabled:opacity-50"
              >
                {busy ? 'Cerrando…' : 'Cerrar Caja'}
              </button>
            </form>
          </>
        )}

        <div className="bg-[#ffffff] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 flex items-center justify-between border-b border-[#f2f2f2]">
            <h2 className="text-[15px] font-semibold text-[#000000]">
              Arqueos anteriores
            </h2>
            <span className="text-[12px] text-[#7a7a7a]">
              {historial.length} turno{historial.length === 1 ? '' : 's'}
            </span>
          </div>

          {historial.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#f3f3f3] text-[#000000] flex items-center justify-center mx-auto mb-3">
                <IconCaja className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-semibold text-[#000000]">
                Aún no hay turnos cerrados
              </p>
              <p className="text-[12.5px] text-[#7a7a7a] mt-1">
                Al cerrar la caja aparecerá aquí el historial completo.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#f2f2f2]">
              {historial.map((caja) => {
                const abierta = expandida === caja.id;
                return (
                  <div key={caja.id}>
                    <button
                      type="button"
                      onClick={() => setExpandida(abierta ? null : caja.id)}
                      className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#fafafa] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[#000000]">
                          {fecha(caja.abiertaEn)} · {caja.usuario.nombre}
                        </p>
                        <p className="text-[12px] text-[#7a7a7a] mt-0.5">
                          {caja.tickets} tickets · cierre {money(caja.montoCierre ?? 0)}
                        </p>
                      </div>
                      <div className="flex items-center gap-5 shrink-0">
                        <div className="text-right">
                          <p className="text-[11.5px] text-[#8a8a8a]">Ventas</p>
                          <p className="text-[13.5px] font-semibold text-[#000000] tabular-nums">
                            {money(caja.totalVentas)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-[#8a8a8a]">Diferencia</p>
                          <p
                            className={`text-[13.5px] font-semibold tabular-nums ${
                              Number(caja.diferencia) === 0
                                ? 'text-[#15803d]'
                                : 'text-[#b45309]'
                            }`}
                          >
                            {Number(caja.diferencia) > 0 ? '+' : ''}
                            {money(caja.diferencia ?? 0)}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[12px] text-[#555555]">
                          {abierta ? 'Ocultar' : 'Ver detalle'}
                        </span>
                      </div>
                    </button>

                    {abierta && (
                      <div className="px-6 pb-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <div className="rounded-2xl bg-[#f7f7f7] p-4 space-y-1.5">
                          <p className="text-[12px] font-semibold text-[#000000] mb-1">
                            Resumen
                          </p>
                          {[
                            ['Apertura', money(caja.montoApertura)],
                            ['Efectivo ventas', money(caja.efectivoVentas)],
                            ['Otros pagos', money(caja.otrosPagos)],
                            ['Ingresos', money(caja.ingresos)],
                            ['Egresos', money(caja.egresos)],
                            ['Efectivo esperado', money(caja.efectivoEsperado)],
                            ['Cierre declarado', money(caja.montoCierre ?? 0)],
                          ].map(([label, valor]) => (
                            <div
                              key={label}
                              className="flex items-center justify-between text-[12.5px]"
                            >
                              <span className="text-[#7a7a7a]">{label}</span>
                              <span className="text-[#000000] font-medium tabular-nums">
                                {valor}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="rounded-2xl bg-[#f7f7f7] p-4">
                          <p className="text-[12px] font-semibold text-[#000000] mb-2">
                            Ventas por método
                          </p>
                          {caja.porMetodo.length === 0 ? (
                            <p className="text-[12.5px] text-[#8a8a8a]">Sin ventas.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {caja.porMetodo.map((metodo) => (
                                <div
                                  key={metodo.metodoPago}
                                  className="flex items-center justify-between text-[12.5px]"
                                >
                                  <span className="text-[#7a7a7a]">
                                    {METODO_LABEL[metodo.metodoPago] ?? metodo.metodoPago}
                                  </span>
                                  <span className="text-[#000000] font-medium tabular-nums">
                                    {money(metodo.total)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl bg-[#f7f7f7] p-4">
                          <p className="text-[12px] font-semibold text-[#000000] mb-2">
                            Movimientos
                          </p>
                          {caja.movimientos.length === 0 ? (
                            <p className="text-[12.5px] text-[#8a8a8a]">Sin movimientos.</p>
                          ) : (
                            <div className="space-y-1.5 max-h-48 overflow-y-auto pos-scroll-y">
                              {caja.movimientos.map((mov) => (
                                <div
                                  key={mov.id}
                                  className="flex items-center justify-between gap-2 text-[12.5px]"
                                >
                                  <span className="text-[#7a7a7a] truncate">
                                    {TIPO_LABEL[mov.tipo] ?? mov.tipo}
                                    {mov.descripcion ? ` · ${mov.descripcion}` : ''}
                                  </span>
                                  <span className="text-[#000000] font-medium tabular-nums shrink-0">
                                    {money(mov.monto)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {actual && actual.ventas.length > 0 && (
          <div className="bg-[#ffffff] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#f2f2f2]">
              <h2 className="text-[15px] font-semibold text-[#000000]">
                Ventas del turno
              </h2>
            </div>
            <div className="divide-y divide-[#f2f2f2]">
              {actual.ventas.map((venta) => (
                <div
                  key={venta.id}
                  className="px-6 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#e8f7ec] text-[#15803d] shrink-0">
                      <IconCheck className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#000000]">
                        {venta.correlativo ?? venta.id.slice(0, 8)}
                        {venta.mesaNumero ? ` · Mesa ${venta.mesaNumero}` : ''}
                      </p>
                      <p className="text-[11.5px] text-[#7a7a7a]">
                        {fecha(venta.vendidaEn)} ·{' '}
                        {METODO_LABEL[venta.metodoPago] ?? venta.metodoPago}
                      </p>
                    </div>
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#000000] tabular-nums">
                    {money(venta.total)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
