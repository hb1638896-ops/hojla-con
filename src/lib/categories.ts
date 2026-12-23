import type { CategoryPreset, CurrencyCode, CurrencyOption } from '../types/menu';

export const CATEGORY_PRESETS: CategoryPreset[] = [
  { value: 'grills', label: 'مشويات' },
  { value: 'mains', label: 'أطباق رئيسية' },
  { value: 'appetizers', label: 'مقبلات' },
  { value: 'salads', label: 'سلطات' },
  { value: 'fast_food', label: 'وجبات سريعة' },
  { value: 'drinks', label: 'مشروبات' },
  { value: 'desserts', label: 'حلويات' },
];

export const CUSTOM_CATEGORY_VALUE = '__custom__';

const PRESET_LABELS = new Map<string, string>(
  CATEGORY_PRESETS.map((item) => [item.value.toLowerCase(), item.label]),
);

export function getCategoryLabel(category: string): string {
  const trimmed = category.trim();
  if (!trimmed) return 'غير مصنف';
  return PRESET_LABELS.get(trimmed.toLowerCase()) ?? trimmed;
}

export function isPresetCategory(category: string): boolean {
  return PRESET_LABELS.has(category.trim().toLowerCase());
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'SDG', symbol: 'ج.س', label: 'جنيه سوداني (ج.س)' },
  { code: 'SAR', symbol: 'ر.س', label: 'ريال سعودي (ر.س)' },
  { code: 'AED', symbol: 'د.إ', label: 'درهم إماراتي (د.إ)' },
  { code: 'EGP', symbol: 'ج.م', label: 'جنيه مصري (ج.م)' },
  { code: 'USD', symbol: '$', label: 'دولار أمريكي ($)' },
];

export const DEFAULT_CURRENCY: CurrencyCode = 'SAR';

export function getCurrencySymbol(code: CurrencyCode): string {
  return CURRENCY_OPTIONS.find((item) => item.code === code)?.symbol ?? 'ر.س';
}

export function formatPrice(price: number, currency: CurrencyCode): string {
  const safePrice = Number.isFinite(price) ? price : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safePrice);
  return `${formatted} ${getCurrencySymbol(currency)}`;
}

export function formatArabicDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
