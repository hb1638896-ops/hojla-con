import { useState, useEffect } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { isSafeImageUrl } from '../lib/supabase';

interface MenuImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  iconClassName?: string;
}

export function MenuImage({
  src,
  alt,
  className = 'h-12 w-12 rounded-xl',
  iconClassName = 'h-5 w-5',
}: MenuImageProps) {
  const [hasError, setHasError] = useState(false);
  const validSrc = isSafeImageUrl(src) ? src!.trim() : null;

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!validSrc || hasError) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center border border-[#D4AF37]/15 bg-gradient-to-br from-[#1F1F1D] to-[#121210] text-[#D4AF37]/50 ${className}`}
        role="img"
        aria-label={alt ? `بدون صورة: ${alt}` : 'بدون صورة'}
      >
        <UtensilsCrossed className={iconClassName} strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setHasError(true)}
      className={`shrink-0 object-cover bg-[#121210] border border-[#D4AF37]/18 ${className}`}
    />
  );
}
