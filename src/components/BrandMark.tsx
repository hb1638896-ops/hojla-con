interface BrandMarkProps {
  variant?: 'full' | 'compact' | 'light';
  className?: string;
}

export function BrandMark({ variant = 'compact', className = '' }: BrandMarkProps) {
  const isLightOnDark = variant === 'light';
  const inkColor = isLightOnDark ? '#F4F4F5' : '#18181B';
  const goldColor = '#F2B200';
  const goldStroke = isLightOnDark ? '#F5C22E' : '#B58100';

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
          className="h-auto w-40"
        >
          {/* Golden top arch handle */}
          <path
            d="M72 34C72 18.536 81.85 10 92 10C102.15 10 110 18.536 110 34V42H101V34C101 23.8 96.8 18.5 92 18.5C87.2 18.5 81 23.8 81 34V37H72V34Z"
            fill={goldColor}
            stroke={goldStroke}
            strokeWidth="1.5"
          />
          {/* Pitched house roof */}
          <path
            d="M36 53L68 29L129 58L124.5 64.5L68 38.5L46 54.5V71H36V53Z"
            fill={inkColor}
          />
          {/* Four-pane window */}
          <rect x="61" y="48" width="10.5" height="10.5" rx="1.5" fill={inkColor} />
          <rect x="75" y="48" width="10.5" height="10.5" rx="1.5" fill={inkColor} />
          <rect x="61" y="61.5" width="10.5" height="10.5" rx="1.5" fill={inkColor} />
          <rect x="75" y="61.5" width="10.5" height="10.5" rx="1.5" fill={inkColor} />

          {/* Bold HAT lettering */}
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
            <tspan fill={goldColor} stroke={goldStroke} strokeWidth="1.2">
              HA
            </tspan>
            <tspan fill={inkColor}>T</tspan>
          </text>
        </svg>
        <div className="mt-1 font-display text-lg font-extrabold tracking-tight text-zinc-900">
          مركز <span className="text-[#C78F00]">هجلة عرفة</span> التجاري
        </div>
        <div className="mt-0.5 text-xs font-medium tracking-wide text-zinc-500" dir="ltr">
          <span className="text-[#C78F00]">Hojla Arafa</span>{' '}
          <span className="text-zinc-700">For Trading</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width="40"
        height="36"
        viewBox="0 0 112 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="h-8 w-9 shrink-0"
      >
        <path
          d="M46 24C46 12.5 53.5 6 61.5 6C69.5 6 76 12.5 76 24V30H69V24C69 16.5 65.5 12.5 61.5 12.5C57.5 12.5 53 16.5 53 24V27H46V24Z"
          fill={goldColor}
        />
        <path d="M18 39L43 20L93 43L89.5 48.5L43 27.5L26 40V53H18V39Z" fill={inkColor} />
        <rect x="38" y="36" width="8.5" height="8.5" rx="1.2" fill={inkColor} />
        <rect x="49.5" y="36" width="8.5" height="8.5" rx="1.2" fill={inkColor} />
        <rect x="38" y="47" width="8.5" height="8.5" rx="1.2" fill={inkColor} />
        <rect x="49.5" y="47" width="8.5" height="8.5" rx="1.2" fill={inkColor} />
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
          <tspan fill={inkColor}>T</tspan>
        </text>
      </svg>
      <span
        className={`font-display text-base font-bold whitespace-nowrap shrink-0 ${
          isLightOnDark ? 'text-white' : 'text-zinc-900'
        }`}
      >
        مركز هجلة عرفة
      </span>
    </div>
  );
}
