import React from 'react';

interface DishArtworkProps {
  artworkKey: string;
  size?: number;
  className?: string;
}

/**
 * Overhead ceramic plate / bowl SVG artwork matching the circular dish presentation
 * of the POS reference layout, ensuring zero broken external image dependencies.
 */
export const DishArtwork: React.FC<DishArtworkProps> = ({
  artworkKey,
  size = 92,
  className = '',
}) => {
  const renderFoodContent = () => {
    switch (artworkKey) {
      case 'borsch':
        return (
          <>
            <circle cx="50" cy="50" r="36" fill="#8B0E1A" />
            <circle cx="50" cy="50" r="33" fill="#A51422" />
            {/* Beetroot shreds & veggies */}
            <ellipse cx="42" cy="36" rx="5" ry="2.2" transform="rotate(24 42 36)" fill="#6D0A14" />
            <ellipse cx="64" cy="48" rx="4.5" ry="2" transform="rotate(-35 64 48)" fill="#C92A2A" />
            <ellipse cx="36" cy="59" rx="5.5" ry="2.4" transform="rotate(15 36 59)" fill="#6D0A14" />
            <circle cx="57" cy="66" r="2.8" fill="#E67E22" />
            <circle cx="35" cy="45" r="2.5" fill="#F1C40F" opacity="0.55" />
            {/* Sour cream dollop */}
            <path d="M45 34c7-2 15 3 14 10-1 6-8 10-14 8-5-2-7-8-4-13 1-2 2-4 4-5Z" fill="#FFFDF9" />
            <path d="M48 39c3-1 7 2 6 5-1 3-4 4-7 3" stroke="#EFEAE1" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            {/* Fresh dill sprigs */}
            <path d="M49 43l3-4M51 44l4-1M46 47l-3 2" stroke="#2D7A31" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="55" cy="36" r="1.4" fill="#2D7A31" />
            <circle cx="39" cy="52" r="1.3" fill="#2D7A31" />
          </>
        );

      case 'fish-soup':
        return (
          <>
            <circle cx="50" cy="50" r="36" fill="#E8DCC3" />
            <circle cx="50" cy="50" r="33" fill="#F2E6CE" />
            {/* Salmon cubes */}
            <rect x="33" y="34" width="10" height="8" rx="2.5" transform="rotate(18 33 34)" fill="#EA6D4B" />
            <rect x="55" y="42" width="11" height="8.5" rx="2.5" transform="rotate(-14 55 42)" fill="#F07B5B" />
            <rect x="42" y="57" width="9.5" height="8" rx="2.5" transform="rotate(8 42 57)" fill="#E26341" />
            {/* Potato cubes */}
            <rect x="47" y="35" width="7.5" height="7" rx="2" fill="#F7E4A6" />
            <rect x="32" y="50" width="7" height="6.5" rx="2" fill="#F5DF99" />
            <rect x="58" y="57" width="7" height="6.5" rx="2" fill="#F7E4A6" />
            {/* Dill & leek flecks */}
            <circle cx="49" cy="49" r="1.7" fill="#3B873E" />
            <circle cx="62" cy="36" r="1.6" fill="#3B873E" />
            <circle cx="38" cy="64" r="1.5" fill="#3B873E" />
            <circle cx="44" cy="45" r="2.2" fill="#FFF9E6" opacity="0.7" />
          </>
        );

      case 'herb-broth':
        return (
          <>
            <circle cx="50" cy="50" r="36" fill="#C98A2C" />
            <circle cx="50" cy="50" r="33" fill="#DDA03A" />
            <circle cx="48" cy="48" r="13" fill="#E8BA67" opacity="0.65" />
            <circle cx="49" cy="49" r="10" fill="#B57A45" />
            <circle cx="46" cy="46" r="4" fill="#C98D56" opacity="0.5" />
            <circle cx="36" cy="37" r="3" fill="#E57E25" />
            <circle cx="64" cy="44" r="2.8" fill="#E57E25" />
            <path d="M52 44c2-2 5-1 6 1-2 2-5 1-6-1Z" fill="#2E7D32" />
            <path d="M38 58c2-2 5-1 5 1-2 2-4 1-5-1Z" fill="#388E3C" />
          </>
        );

      case 'tomato-cream':
        return (
          <>
            <circle cx="50" cy="50" r="36" fill="#C83E2B" />
            <circle cx="50" cy="50" r="33" fill="#DF4B35" />
            <path d="M36 46c6-10 20-10 26 0" stroke="#FFF4E6" strokeWidth="2.8" fill="none" strokeLinecap="round" opacity="0.9" />
            <rect x="44" y="47" width="6" height="6" rx="1.2" transform="rotate(14 44 47)" fill="#D9A05B" />
            <rect x="52" y="51" width="5.5" height="5.5" rx="1.2" transform="rotate(-12 52 51)" fill="#C68942" />
            <path d="M48 41c2-3 5-3 6 0-2 2-4 2-6 0Z" fill="#2E7D32" />
          </>
        );

      case 'caesar':
        return (
          <>
            <circle cx="50" cy="50" r="36" fill="#F9F9F6" />
            {/* Romaine leaves */}
            <circle cx="42" cy="46" r="14" fill="#77B043" />
            <circle cx="57" cy="53" r="14" fill="#8BC34A" />
            <circle cx="48" cy="58" r="12" fill="#689F38" />
            <circle cx="55" cy="40" r="11" fill="#9CCC65" />
            {/* Grilled chicken strips */}
            <rect x="33" y="34" width="14" height="6" rx="3" transform="rotate(-22 33 34)" fill="#D49A5A" />
            <rect x="37" y="42" width="15" height="6" rx="3" transform="rotate(-15 37 42)" fill="#C48848" />
            {/* Boiled egg halves */}
            <ellipse cx="62" cy="42" rx="6.5" ry="5" transform="rotate(20 62 42)" fill="#FFFFFF" />
            <circle cx="62" cy="42" r="3" fill="#F5B041" />
            <ellipse cx="59" cy="56" rx="6.5" ry="5" transform="rotate(-10 59 56)" fill="#FFFFFF" />
            <circle cx="59" cy="56" r="3" fill="#F5B041" />
            {/* Croutons & cherry tomatoes */}
            <rect x="44" y="61" width="6" height="6" rx="1.2" fill="#C98A4B" />
            <circle cx="38" cy="57" r="3.5" fill="#E74C3C" />
            <circle cx="49" cy="34" r="3.2" fill="#E74C3C" />
          </>
        );

      case 'poke-salmon':
        return (
          <>
            <circle cx="50" cy="50" r="36" fill="#F4F1EA" />
            {/* Rice base */}
            <circle cx="50" cy="50" r="32" fill="#FAF8F2" />
            {/* Salmon chunks */}
            <rect x="30" y="34" width="11" height="9" rx="2.5" fill="#F27252" />
            <rect x="42" y="30" width="10" height="9" rx="2.5" fill="#E86242" />
            <rect x="33" y="45" width="10" height="8" rx="2.5" fill="#F58062" />
            {/* Edamame & cucumber */}
            <circle cx="60" cy="36" r="3.2" fill="#6BBF4E" />
            <circle cx="66" cy="41" r="3" fill="#77CC58" />
            <circle cx="61" cy="45" r="3" fill="#5AAE3F" />
            {/* Avocado slices */}
            <path d="M55 56c4-6 12-5 14 2-4 5-10 4-14-2Z" fill="#9FD356" />
            <path d="M53 62c4-5 11-4 13 2-4 4-9 3-13-2Z" fill="#7CB342" />
            {/* Soy sauce cup */}
            <circle cx="48" cy="52" r="7.5" fill="#1E1E1E" />
            <circle cx="48" cy="52" r="5.5" fill="#3D2212" />
            {/* Carrot & sesame */}
            <rect x="31" y="57" width="11" height="4" rx="2" transform="rotate(20 31 57)" fill="#F39C12" />
            <circle cx="50" cy="38" r="1" fill="#1F1F1F" />
            <circle cx="54" cy="40" r="1" fill="#1F1F1F" />
          </>
        );

      case 'mediterranean':
        return (
          <>
            <circle cx="50" cy="50" r="35" fill="#7FB842" />
            <circle cx="44" cy="44" r="14" fill="#94C954" />
            <circle cx="57" cy="57" r="13" fill="#6AA134" />
            <circle cx="38" cy="38" r="4.5" fill="#E53935" />
            <circle cx="62" cy="42" r="4.5" fill="#E53935" />
            <circle cx="43" cy="62" r="4" fill="#E53935" />
            {/* Feta cubes */}
            <rect x="48" y="41" width="8" height="8" rx="1.2" transform="rotate(14 48 41)" fill="#FFFFFF" />
            <rect x="37" y="49" width="7" height="7" rx="1.2" transform="rotate(-12 37 49)" fill="#FAF9F5" />
            {/* Black olives */}
            <circle cx="58" cy="54" r="3.4" fill="#1F1F1F" />
            <circle cx="49" cy="56" r="3.2" fill="#1F1F1F" />
            <circle cx="53" cy="34" r="3" fill="#1F1F1F" />
          </>
        );

      case 'burrata':
        return (
          <>
            <circle cx="50" cy="50" r="34" fill="#4D7E32" />
            <circle cx="42" cy="44" r="14" fill="#5D923E" />
            <circle cx="58" cy="55" r="13" fill="#3E6E26" />
            <circle cx="50" cy="50" r="14" fill="#FFFDF8" />
            <circle cx="49" cy="49" r="10.5" fill="#F5F0E6" />
            <path d="M44 45c4 2 8 6 11 10" stroke="#2D1B18" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
            <circle cx="36" cy="58" r="3.5" fill="#D93829" />
            <circle cx="64" cy="38" r="3.5" fill="#D93829" />
          </>
        );

      case 'carbonara':
      case 'bolognese':
      case 'pesto':
      case 'gnocchi': {
        const pastaColor =
          artworkKey === 'pesto'
            ? '#6AA33D'
            : artworkKey === 'bolognese'
            ? '#D64C2F'
            : '#F2C56D';
        const pastaStroke =
          artworkKey === 'pesto'
            ? '#4A7A25'
            : artworkKey === 'bolognese'
            ? '#B5381E'
            : '#D9A543';
        return (
          <>
            <circle cx="50" cy="50" r="34" fill="#FAF6EE" />
            <circle cx="50" cy="50" r="24" fill={pastaColor} />
            <path
              d="M34 48c4-11 24-12 30-1 4 8-4 17-14 17-9 0-16-6-16-16Z"
              fill="none"
              stroke={pastaStroke}
              strokeWidth="2.8"
            />
            <path
              d="M39 50c3-7 16-7 20 0 2 5-3 10-10 10-6 0-10-4-10-10Z"
              fill="none"
              stroke={pastaStroke}
              strokeWidth="2.5"
            />
            {artworkKey === 'bolognese' && (
              <>
                <circle cx="48" cy="47" r="4" fill="#7B2C1D" />
                <circle cx="55" cy="53" r="3.5" fill="#8C3322" />
                <circle cx="43" cy="53" r="3" fill="#7B2C1D" />
              </>
            )}
            {artworkKey === 'carbonara' && (
              <>
                <rect x="44" y="42" width="5" height="3.5" rx="1" fill="#A64B38" />
                <rect x="53" y="52" width="5.5" height="3.5" rx="1" fill="#923B29" />
                <circle cx="50" cy="49" r="3.5" fill="#F5B041" />
              </>
            )}
            {artworkKey === 'gnocchi' && (
              <>
                <ellipse cx="44" cy="45" rx="5.5" ry="4" fill="#F6D88C" />
                <ellipse cx="56" cy="47" rx="5.5" ry="4" fill="#F2CE79" />
                <ellipse cx="49" cy="56" rx="5.5" ry="4" fill="#F6D88C" />
                <circle cx="50" cy="49" r="1.4" fill="#24201D" />
                <circle cx="45" cy="52" r="1.3" fill="#24201D" />
              </>
            )}
            <path d="M48 39c3-2 6-1 6 1-2 2-5 1-6-1Z" fill="#2E7D32" />
          </>
        );
      }

      case 'croissant':
        return (
          <>
            <circle cx="50" cy="50" r="33" fill="#FAF7F0" />
            <path
              d="M27 54c4-14 16-22 28-20 9 1 16 8 18 19-4 3-9 2-13-1-5-4-13-4-19 0-5 3-10 4-14 2Z"
              fill="#D48834"
            />
            <path
              d="M36 47c5-6 18-7 25 0"
              stroke="#B56A1E"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M42 40c5-4 12-4 16 0"
              stroke="#E6A34E"
              strokeWidth="2.2"
              fill="none"
              strokeLinecap="round"
            />
          </>
        );

      case 'sourdough':
      case 'focaccia':
        return (
          <>
            <circle cx="50" cy="50" r="33" fill="#FAF7F0" />
            <ellipse cx="50" cy="50" rx="23" ry="18" fill="#C78A47" />
            <ellipse cx="50" cy="50" rx="19" ry="14" fill="#E8C68D" />
            <path d="M40 46l18 6M42 54l16-4" stroke="#B67735" strokeWidth="1.6" strokeLinecap="round" />
            {artworkKey === 'focaccia' && (
              <>
                <path d="M42 44l4 2M54 46l3-2M49 54l4 1" stroke="#3B7A3E" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="47" cy="49" r="1.4" fill="#FFFFFF" />
                <circle cx="55" cy="52" r="1.4" fill="#FFFFFF" />
              </>
            )}
          </>
        );

      case 'lemonade':
        return (
          <>
            <circle cx="50" cy="50" r="32" fill="#F2F7EA" />
            <circle cx="50" cy="50" r="24" fill="#FCE86D" />
            <circle cx="50" cy="50" r="20" fill="#FDF29D" />
            {/* Lemon wheel */}
            <circle cx="43" cy="45" r="8" fill="#F4D03F" stroke="#FFFFFF" strokeWidth="1.4" />
            {/* Ice cubes */}
            <rect x="51" y="39" width="9" height="9" rx="2" transform="rotate(14 51 39)" fill="#FFFFFF" opacity="0.65" />
            <rect x="46" y="53" width="8" height="8" rx="2" transform="rotate(-12 46 53)" fill="#FFFFFF" opacity="0.65" />
            {/* Mint leaf */}
            <path d="M54 50c4-4 9-3 10 1-3 3-8 2-10-1Z" fill="#2E7D32" />
          </>
        );

      case 'espresso':
        return (
          <>
            <circle cx="50" cy="50" r="32" fill="#EFECE6" />
            <circle cx="50" cy="50" r="22" fill="#1F1A17" />
            <circle cx="50" cy="50" r="18" fill="#4A2C18" />
            <circle cx="50" cy="50" r="14" fill="#8C5828" />
            <path d="M41 47c4-4 12-4 16 0" stroke="#C98F4D" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            {/* Cup handle */}
            <rect x="70" y="47" width="8" height="6" rx="3" fill="#EFECE6" />
          </>
        );

      case 'matcha':
        return (
          <>
            <circle cx="50" cy="50" r="32" fill="#F4F6F0" />
            <circle cx="50" cy="50" r="23" fill="#7CB342" />
            <circle cx="50" cy="50" r="19" fill="#8BC34A" />
            <rect x="41" y="41" width="9" height="9" rx="2" transform="rotate(10 41 41)" fill="#FFFFFF" opacity="0.55" />
            <rect x="52" y="50" width="8" height="8" rx="2" transform="rotate(-18 52 50)" fill="#FFFFFF" opacity="0.55" />
            <circle cx="48" cy="48" r="6" fill="#DCECCB" opacity="0.6" />
          </>
        );

      case 'cheesecake':
      case 'tiramisu':
        return (
          <>
            <circle cx="50" cy="50" r="33" fill="#FAF7F2" />
            {artworkKey === 'cheesecake' ? (
              <>
                <path d="M32 60 52 32l18 28H32Z" fill="#F5DF9D" />
                <path d="M44 36c6-3 12 1 15 8" stroke="#6E3B1E" strokeWidth="4" strokeLinecap="round" fill="none" />
                <circle cx="45" cy="54" r="3" fill="#C0392B" />
              </>
            ) : (
              <>
                <rect x="34" y="36" width="32" height="28" rx="4" fill="#F2E4CC" />
                <rect x="34" y="36" width="32" height="28" rx="4" fill="#5D3A24" opacity="0.82" />
                <circle cx="42" cy="44" r="1.3" fill="#3D2212" />
                <circle cx="58" cy="56" r="1.3" fill="#3D2212" />
                <circle cx="50" cy="49" r="4.5" fill="#F5EDE0" />
              </>
            )}
          </>
        );

      default:
        return <circle cx="50" cy="50" r="34" fill="#EAEAEA" />;
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <filter id={`plateShadow-${artworkKey}`} x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.14" />
        </filter>
      </defs>
      {/* White porcelain plate */}
      <circle
        cx="50"
        cy="50"
        r="44"
        fill="#FFFFFF"
        filter={`url(#plateShadow-${artworkKey})`}
      />
      <circle cx="50" cy="50" r="39" fill="none" stroke="#EFEFEF" strokeWidth="1.2" />
      {renderFoodContent()}
    </svg>
  );
};
