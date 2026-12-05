import React, { useEffect, useState } from 'react';
import { DishArtwork } from './DishArtwork';

interface DishImageProps {
  imagenUrl?: string | null;
  artworkKey: string;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Foto WebP del plato con fallback al arte SVG. Si la URL falla (storage
 * caído, archivo borrado), la carta nunca queda con una imagen rota.
 */
export const DishImage: React.FC<DishImageProps> = ({
  imagenUrl,
  artworkKey,
  size = 92,
  className = '',
  alt = 'Plato',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imagenUrl]);

  if (imagenUrl && !failed) {
    return (
      <img
        src={imagenUrl}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        style={{ width: size, height: size, background: 'transparent' }}
        className={`rounded-full object-cover ${className}`}
      />
    );
  }

  return <DishArtwork artworkKey={artworkKey} size={size} className={className} />;
};
