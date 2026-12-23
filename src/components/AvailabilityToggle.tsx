import { Loader2 } from 'lucide-react';

interface AvailabilityToggleProps {
  checked: boolean;
  disabled?: boolean;
  itemName: string;
  onToggle: () => void;
  showLabel?: boolean;
}

export function AvailabilityToggle({
  checked,
  disabled = false,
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
      className="group inline-flex items-center gap-2.5 whitespace-nowrap rounded-lg py-1 text-sm transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 ${
          checked
            ? 'border-emerald-700/20 bg-emerald-600'
            : 'border-zinc-300 bg-zinc-200'
        }`}
      >
        <span
          className={`flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? '-translate-x-[3px]' : '-translate-x-[23px]'
          }`}
        >
          {disabled && <Loader2 className="h-2.5 w-2.5 animate-spin text-zinc-500" aria-hidden="true" />}
        </span>
      </span>
      {showLabel && (
        <span
          className={`text-xs font-semibold ${
            checked ? 'text-emerald-700' : 'text-zinc-500'
          }`}
        >
          {checked ? 'متاح' : 'غير متاح'}
        </span>
      )}
    </button>
  );
}
