import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ApiCategoria } from '../types/api';
import type { MenuItem } from '../types/pos';
import { AnimatedSelect } from './ui/AnimatedSelect';
import { DishImage } from './DishImage';

interface PlatoEditorModalProps {
  item: MenuItem;
  categorias: ApiCategoria[];
  currencySymbol: string;
  onClose: () => void;
  onSave: (
    id: string,
    payload: {
      nombre: string;
      precio: number;
      categoriaId: string;
      areaDestino: 'COCINA' | 'BAR';
      disponible: boolean;
    },
  ) => Promise<void>;
  onUploadImage: (
    id: string,
    file: File,
  ) => Promise<{
    imagenUrl: string | null;
    modo: string;
    advertencia: string | null;
    bytes: number;
  }>;
  onDeleteImage: (id: string) => Promise<void>;
}

type Fase = 'idle' | 'guardando' | 'comprimiendo' | 'procesando';

export const PlatoEditorModal: React.FC<PlatoEditorModalProps> = ({
  item,
  categorias,
  currencySymbol,
  onClose,
  onSave,
  onUploadImage,
  onDeleteImage,
}) => {
  const [nombre, setNombre] = useState(item.name);
  const [precio, setPrecio] = useState(String(item.price));
  const [categoriaId, setCategoriaId] = useState(
    item.categoriaId ?? categorias[0]?.id ?? '',
  );
  const [area, setArea] = useState<'COCINA' | 'BAR'>(
    item.areaDestino ?? 'COCINA',
  );
  const [disponible, setDisponible] = useState(item.available);
  const [imagenUrl, setImagenUrl] = useState<string | null>(
    item.imagenUrl ?? null,
  );
  const [archivo, setArchivo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fase, setFase] = useState<Fase>('idle');
  const [feedback, setFeedback] = useState<{
    tipo: 'ok' | 'warn' | 'error';
    texto: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!archivo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(archivo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [archivo]);

  const ocupado = fase !== 'idle';
  const categoriaOptions = useMemo(
    () => categorias.map((c) => ({ value: c.id, label: c.nombre })),
    [categorias],
  );

  const handleGuardar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (ocupado) return;

    const price = Number(precio);
    if (nombre.trim().length < 2 || !Number.isFinite(price) || price <= 0) {
      setFeedback({ tipo: 'error', texto: 'Revisa el nombre y el precio.' });
      return;
    }
    if (!categoriaId) {
      setFeedback({ tipo: 'error', texto: 'Selecciona una categoría.' });
      return;
    }

    setFase('guardando');
    setFeedback(null);

    try {
      await onSave(item.id, {
        nombre: nombre.trim(),
        precio: price,
        categoriaId,
        areaDestino: area,
        disponible,
      });

      if (archivo) {
        setFase('comprimiendo');
        // La compresión real ocurre en el handler; reflejamos el paso de IA.
        setFase('procesando');
        try {
          const resultado = await onUploadImage(item.id, archivo);
          setImagenUrl(resultado.imagenUrl);
          setArchivo(null);
          setFeedback({
            tipo: resultado.advertencia ? 'warn' : 'ok',
            texto:
              resultado.advertencia ??
              (resultado.modo === 'CENITAL'
                ? 'Foto procesada y guardada en WebP.'
                : 'Foto optimizada y guardada en WebP.'),
          });
          setFase('idle');
          return;
        } catch (error) {
          setFase('idle');
          setFeedback({
            tipo: 'warn',
            texto:
              'Los datos del plato se guardaron, pero la imagen falló: ' +
              (error instanceof Error ? error.message : 'error desconocido') +
              '. Puedes reintentar con otra foto.',
          });
          return;
        }
      }

      onClose();
    } catch {
      setFase('idle');
      setFeedback({
        tipo: 'error',
        texto: 'No se pudieron guardar los datos del plato.',
      });
    }
  };

  const handleQuitarFoto = async () => {
    if (ocupado || !imagenUrl) return;
    setFase('procesando');
    setFeedback(null);
    try {
      await onDeleteImage(item.id);
      setImagenUrl(null);
      setArchivo(null);
      setFeedback({ tipo: 'ok', texto: 'Foto eliminada.' });
    } catch (error) {
      setFeedback({
        tipo: 'error',
        texto:
          error instanceof Error ? error.message : 'No se pudo quitar la foto.',
      });
    } finally {
      setFase('idle');
    }
  };

  const mensajeFase: Record<Exclude<Fase, 'idle'>, string> = {
    guardando: 'Guardando datos del plato…',
    comprimiendo: 'Comprimiendo la foto en el navegador…',
    procesando: 'Generando vista cenital y optimizando WebP…',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cerrar editor"
        onClick={() => !ocupado && onClose()}
        className="absolute inset-0 bg-[#000000]/45"
      />
      <form
        onSubmit={handleGuardar}
        className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto pos-scroll-y bg-[#ffffff] rounded-2xl shadow-2xl"
      >
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-[#f0f0f0]">
          <div>
            <h2 className="text-[18px] font-semibold text-[#000000]">
              Editar plato
            </h2>
            <p className="text-[12.5px] text-[#777777] mt-0.5">
              Datos de carta + foto procesada automáticamente a vista cenital.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !ocupado && onClose()}
            className="px-3 py-1.5 rounded-lg text-[12.5px] font-medium text-[#666666] hover:bg-[#f3f3f3] transition-colors"
          >
            Cerrar
          </button>
        </div>

        <div className="px-6 py-5 grid grid-cols-1 md:grid-cols-[210px_1fr] gap-6">
          <div className="space-y-3">
            <div className="relative w-full aspect-square rounded-2xl bg-[#f7f6f2] overflow-hidden flex items-center justify-center">
              {preview ? (
                <img
                  src={preview}
                  alt="Vista previa"
                  className="w-full h-full object-cover rounded-full"
                />
              ) : (
                <DishImage
                  imagenUrl={imagenUrl}
                  artworkKey={item.artworkKey}
                  size={190}
                  alt={item.name}
                />
              )}
              {ocupado && (
                <div className="absolute inset-0 bg-[#000000]/55 flex flex-col items-center justify-center text-center px-4">
                  <span className="w-7 h-7 rounded-full border-2 border-[#ffffff]/35 border-t-[#ffffff] animate-spin" />
                  <span className="mt-3 text-[11.5px] font-medium text-[#ffffff] leading-snug">
                    {mensajeFase[fase]}
                  </span>
                </div>
              )}
            </div>

            <input
              ref={inputRef}
              type="file"
              accept="image/*,.heic,.heif"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setArchivo(file);
                setFeedback(null);
              }}
              className="hidden"
            />
            <button
              type="button"
              disabled={ocupado}
              onClick={() => inputRef.current?.click()}
              className="w-full py-2.5 rounded-xl bg-[#000000] text-[#ffffff] text-[12.5px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-50"
            >
              {imagenUrl ? 'Reemplazar foto' : 'Subir foto'}
            </button>
            {imagenUrl && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void handleQuitarFoto()}
                className="w-full py-2.5 rounded-xl bg-[#f3f3f3] text-[#000000] text-[12.5px] font-medium hover:bg-[#e8e8e8] transition-colors disabled:opacity-50"
              >
                Quitar foto
              </button>
            )}
            <p className="text-[11px] leading-relaxed text-[#8a8a8a]">
              JPG, PNG, WebP o HEIC. Se comprime en el navegador y se guarda
              como WebP cuadrado de hasta 800 px.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                Nombre del plato
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#000000]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                  Precio ({currencySymbol})
                </label>
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  required
                  value={precio}
                  onChange={(e) => setPrecio(e.target.value)}
                  className="w-full bg-[#f6f6f6] rounded-xl px-4 py-2.5 text-[14px] text-[#000000] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#000000]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                  Categoría
                </label>
                <AnimatedSelect
                  value={categoriaId}
                  onChange={setCategoriaId}
                  ariaLabel="Categoría del plato"
                  options={categoriaOptions}
                  placeholder="Sin categorías"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                Área de preparación
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['COCINA', 'BAR'] as const).map((opcion) => (
                  <button
                    key={opcion}
                    type="button"
                    onClick={() => setArea(opcion)}
                    className={`py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                      area === opcion
                        ? 'bg-[#000000] text-[#ffffff]'
                        : 'bg-[#f3f3f3] text-[#555555] hover:bg-[#eaeaea]'
                    }`}
                  >
                    {opcion === 'COCINA' ? 'Cocina' : 'Bar'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDisponible((v) => !v)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-[13px] font-medium transition-colors ${
                disponible
                  ? 'bg-[#000000] text-[#ffffff]'
                  : 'bg-[#f3f3f3] text-[#666666]'
              }`}
            >
              <span>{disponible ? 'Disponible en carta' : 'Pausado / agotado'}</span>
              <span
                className={`w-9 h-5 rounded-full relative transition-colors ${
                  disponible ? 'bg-[#ffffff]/30' : 'bg-[#d8d8d8]'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-[#ffffff] transition-all ${
                    disponible ? 'left-[18px]' : 'left-0.5 bg-[#ffffff]'
                  }`}
                />
              </span>
            </button>

            {feedback && (
              <div
                className={`rounded-xl px-4 py-3 text-[12.5px] leading-relaxed ${
                  feedback.tipo === 'ok'
                    ? 'bg-[#f0f7f1] text-[#1d6b32]'
                    : feedback.tipo === 'warn'
                      ? 'bg-[#fdf6e8] text-[#8a5a00]'
                      : 'bg-[#fdeeee] text-[#9b1c1c]'
                }`}
              >
                {feedback.texto}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={ocupado}
                className="flex-1 py-3 rounded-xl bg-[#000000] text-[#ffffff] text-[13.5px] font-semibold hover:bg-[#2d2d2d] transition-colors disabled:opacity-50"
              >
                {ocupado ? 'Procesando…' : 'Guardar cambios'}
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={onClose}
                className="px-4 py-3 rounded-xl bg-[#f3f3f3] text-[#000000] text-[13px] font-medium hover:bg-[#e8e8e8] transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
