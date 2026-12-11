import { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface DishMediaProps {
  imageUrl: string;
  name: string;
  className?: string;
}

function SvgDishArtwork({ variant, name }: { variant: string; name: string }) {
  const palette: Record<string, { bg: string; plate: string; accent: string }> = {
    greens: { bg: '#E7EFE9', plate: '#FAF8F3', accent: '#286549' },
    grill: { bg: '#F4EDE4', plate: '#FFFFFF', accent: '#9B4D25' },
    bowl: { bg: '#F2EFE7', plate: '#FAF8F3', accent: '#C87D24' },
    tart: { bg: '#FDF6EC', plate: '#FFFFFF', accent: '#D97706' },
    beverage: { bg: '#EAF2EE', plate: '#FFFFFF', accent: '#163C2B' },
  };
  const colors = palette[variant] || { bg: '#F2EFE7', plate: '#FFFFFF', accent: '#163C2B' };

  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center p-6 select-none"
      style={{ backgroundColor: colors.bg }}
      aria-label={name}
    >
      <svg
        viewBox="0 0 160 120"
        className="w-36 h-28 drop-shadow-sm"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="80" cy="60" r="46" fill={colors.plate} stroke="#D5D0C3" strokeWidth="1.5" />
        <circle cx="80" cy="60" r="35" stroke="#E4E0D4" strokeWidth="1" strokeDasharray="3 3" />
        <path
          d="M58 64C64 46 86 41 102 52C95 72 74 79 58 64Z"
          fill={colors.accent}
          fillOpacity="0.88"
        />
        <circle cx="72" cy="57" r="4" fill="#FAF8F3" fillOpacity="0.7" />
        <circle cx="88" cy="65" r="3" fill="#C87D24" />
        <path d="M62 76C72 72 88 72 98 76" stroke="#163C2B" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="mt-2 text-xs font-medium text-[#5A635D] text-center line-clamp-1">
        Chef’s Seasonal Preparation
      </span>
    </div>
  );
}

export function DishMedia({ imageUrl, name, className = '' }: DishMediaProps) {
  const [failed, setFailed] = useState(false);

  if (!imageUrl || failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center bg-[#F2EFE7] text-[#163C2B] p-4 ${className}`}
      >
        <UtensilsCrossed className="w-8 h-8 opacity-60 mb-2" />
        <span className="text-xs font-medium text-[#5A635D] text-center line-clamp-2">{name}</span>
      </div>
    );
  }

  if (imageUrl.startsWith('svg://')) {
    const variant = imageUrl.slice('svg://'.length);
    return (
      <div className={`w-full h-full overflow-hidden ${className}`}>
        <SvgDishArtwork variant={variant} name={name} />
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
