import { Loader2 } from 'lucide-react';

interface AvailabilityToggleProps {
  checked: boolean;
  disabled?: boolean;
  flashing?: boolean;
  itemName: string;
  onToggle: () => void;
  showLabel?: boolean;
}

export function AvailabilityToggle({
  checked,
  disabled = false,
  flashing = false,
  itemName,
  onToggle,
  showLabel = true,
}: AvailabilityToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`تبديل حالة توفر ${itemName}`}
      disabled={disabled}
      onClick={onToggle}
      className={`group inline-flex items-center gap-2.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
        flashing ? 'animate-gold-flash' : ''
      }`}
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ${
          checked
            ? 'border-emerald-400/40 bg-emerald-500/25'
            : 'border-red-400/25 bg-red-500/10'
        }`}
      >
        <span
          className={`flex h-4 w-4 items-center justify-center rounded-full shadow-sm transition-transform duration-200 ${
            checked
              ? '-translate-x-[3px] bg-emerald-400'
              : '-translate-x-[23px] bg-[#A3A3A3]'
          }`}
        >
          {disabled && <Loader2 className="h-2.5 w-2.5 animate-spin text-[#0D0D0D]" aria-hidden="true" />}
        </span>
      </span>
      {showLabel && (
        <span
          className={`text-xs font-semibold transition-colors ${
            checked ? 'text-emerald-300' : 'text-red-300/80'
          }`}
        >
          {checked ? 'متوفر' : 'غير متوفر'}
        </span>
      )}
    </button>
  );
}
