/**
 * حفظ محلي اختياري لشارة "الأكثر مبيعاً" لتجنب إرسال عمود غير موجود حالياً
 * في جدول public.menu_items حتى لا تنكسر عمليات الحفظ أو الجلب.
 */
const BESTSELLERS_STORAGE_KEY = 'hat_menu_bestsellers_v1';

export function loadBestSellerIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(BESTSELLERS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map((id) => String(id)));
    }
  } catch {
    // Ignore storage read failures
  }
  return new Set();
}

export function saveBestSellerIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BESTSELLERS_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage write failures
  }
}

export function setBestSellerFlag(itemId: string | number, isBestSeller: boolean): Set<string> {
  const next = loadBestSellerIds();
  const key = String(itemId);
  if (isBestSeller) {
    next.add(key);
  } else {
    next.delete(key);
  }
  saveBestSellerIds(next);
  return next;
}
