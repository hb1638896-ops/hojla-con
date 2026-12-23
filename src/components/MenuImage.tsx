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
  className = 'h-12 w-12 rounded-lg',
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
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200/80 text-zinc-400 border border-zinc-200/80 ${className}`}
        role="img"
        aria-label={alt ? `بدون صورة: ${alt}` : 'بدون صورة'}
      >
        <UtensilsCrossed className={iconClassName} strokeWidth={1.6} aria-hidden="true" />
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
      className={`shrink-0 object-cover bg-zinc-100 border border-zinc-200/80 ${className}`}
    />
  );
}
