export interface MenuItem {
  id: string | number;
  name: string;
  description: string | null;
  price: number;
  category: string;
  image_url: string | null;
  is_available: boolean;
}

export interface MenuItemPayload {
  name: string;
  description: string | null;
  price: number;
  category: string;
  image_url: string | null;
  is_available: boolean;
}

export interface CategoryPreset {
  value: string;
  label: string;
}

export type CurrencyCode = 'SAR' | 'SDG' | 'AED' | 'USD' | 'EGP';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  label: string;
}

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  text: string;
}

export type AvailabilityFilter = 'all' | 'available' | 'unavailable';
export type ViewMode = 'table' | 'cards';
export type DashboardSection = 'overview' | 'items' | 'categories' | 'bestsellers';
