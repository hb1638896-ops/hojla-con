interface BrandMarkProps {
  variant?: 'full' | 'compact';
  className?: string;
}

export function BrandMark({ variant = 'compact', className = '' }: BrandMarkProps) {
  const goldColor = '#D4AF37';
  const goldLight = '#E8C96A';
  const ivoryColor = '#F5F5F0';

  if (variant === 'full') {
    return (
      <div className={`flex flex-col items-center text-center select-none ${className}`}>
        <svg
          width="176"
          height="136"
          viewBox="0 0 176 136"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="شعار HAT — مركز هجلة عرفة التجاري"
          className="h-auto w-36"
        >
          <path
            d="M72 34C72 18.536 81.85 10 92 10C102.15 10 110 18.536 110 34V42H101V34C101 23.8 96.8 18.5 92 18.5C87.2 18.5 81 23.8 81 34V37H72V34Z"
            fill={goldColor}
            stroke={goldLight}
            strokeWidth="1"
          />
          <path
            d="M36 53L68 29L129 58L124.5 64.5L68 38.5L46 54.5V71H36V53Z"
            fill={ivoryColor}
          />
          <rect x="61" y="48" width="10.5" height="10.5" rx="1.5" fill={ivoryColor} />
          <rect x="75" y="48" width="10.5" height="10.5" rx="1.5" fill={ivoryColor} />
          <rect x="61" y="61.5" width="10.5" height="10.5" rx="1.5" fill={ivoryColor} />
          <rect x="75" y="61.5" width="10.5" height="10.5" rx="1.5" fill={ivoryColor} />

          <text
            x="88"
            y="124"
            textAnchor="middle"
            fontFamily="Cairo, Arial Black, sans-serif"
            fontWeight="800"
            fontSize="56"
            letterSpacing="2"
            direction="ltr"
          >
            <tspan fill={goldColor}>HA</tspan>
            <tspan fill={ivoryColor}>T</tspan>
          </text>
        </svg>
        <div className="mt-1 font-display text-base font-bold tracking-tight text-[#F5F5F0]">
          مركز <span className="text-[#D4AF37]">هجلة عرفة</span> التجاري
        </div>
        <div className="mt-0.5 text-[11px] font-medium tracking-wider text-[#A3A3A3]" dir="ltr">
          <span className="text-[#D4AF37]">Hojla Arafa</span> For Trading
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#0D0D0D] shadow-[0_0_16px_rgba(212,175,55,0.08)]">
        <svg
          width="32"
          height="28"
          viewBox="0 0 112 96"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="h-6 w-7"
        >
          <path
            d="M46 24C46 12.5 53.5 6 61.5 6C69.5 6 76 12.5 76 24V30H69V24C69 16.5 65.5 12.5 61.5 12.5C57.5 12.5 53 16.5 53 24V27H46V24Z"
            fill={goldColor}
          />
          <path d="M18 39L43 20L93 43L89.5 48.5L43 27.5L26 40V53H18V39Z" fill={ivoryColor} />
          <rect x="38" y="36" width="8.5" height="8.5" rx="1.2" fill={ivoryColor} />
          <rect x="49.5" y="36" width="8.5" height="8.5" rx="1.2" fill={ivoryColor} />
          <rect x="38" y="47" width="8.5" height="8.5" rx="1.2" fill={ivoryColor} />
          <rect x="49.5" y="47" width="8.5" height="8.5" rx="1.2" fill={ivoryColor} />
          <text
            x="56"
            y="91"
            textAnchor="middle"
            fontFamily="Cairo, Arial Black, sans-serif"
            fontWeight="800"
            fontSize="38"
            letterSpacing="1"
            direction="ltr"
          >
            <tspan fill={goldColor}>HA</tspan>
            <tspan fill={ivoryColor}>T</tspan>
          </text>
        </svg>
      </div>
      <div className="min-w-0 leading-tight">
        <span className="block truncate font-display text-sm font-bold text-[#F5F5F0]">
          مركز هجلة عرفة
        </span>
        <span className="block truncate text-[11px] font-medium text-[#A3A3A3]">
          إدارة قائمة الطعام
        </span>
      </div>
    </div>
  );
}
