import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  LayoutGrid,
  List,
  UtensilsCrossed,
  AlertCircle,
  X,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  KeyRound,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import type {
  AvailabilityFilter,
  CurrencyCode,
  MenuItem,
  ViewMode,
} from '../types/menu';
import {
  CURRENCY_OPTIONS,
  DEFAULT_CURRENCY,
  formatPrice,
  getCategoryLabel,
} from '../lib/categories';
import {
  ACTIVE_PROJECT_REF,
  MENU_SCHEMA,
  MENU_TABLE,
  clearRuntimeAnonKeyOverride,
  extractSupabaseErrorDetails,
  getSupabaseClient,
  hasRuntimeAnonKeyOverride,
  isSupabaseConfigured,
  removeMenuImageBestEffort,
  setRuntimeAnonKeyOverride,
  testMenuItemsConnection,
  translateSupabaseError,
  type SupabaseErrorDetails,
} from '../lib/supabase';
import { SUPABASE_SETUP_SQL } from '../lib/sqlSetup';
import { BrandMark } from './BrandMark';
import { MenuImage } from './MenuImage';
import { AvailabilityToggle } from './AvailabilityToggle';
import { MenuItemDrawer } from './MenuItemDrawer';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';

interface DashboardProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const CURRENCY_STORAGE_KEY = 'hat_menu_currency_pref_sdg';

function loadStoredCurrency(): CurrencyCode {
  try {
    const raw = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (CURRENCY_OPTIONS.some((c) => c.code === raw)) {
      return raw as CurrencyCode;
    }
  } catch {
    // Ignore storage read failures
  }
  return DEFAULT_CURRENCY;
}

export function Dashboard({ onNotify }: DashboardProps) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchErrorDetails, setFetchErrorDetails] = useState<SupabaseErrorDetails | null>(null);
  const [showKeyOverride, setShowKeyOverride] = useState(false);
  const [overrideKeyInput, setOverrideKeyInput] = useState('');
  const [isTestingOverride, setIsTestingOverride] = useState(false);
  const [overrideFeedback, setOverrideFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showSqlGuide, setShowSqlGuide] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [currency, setCurrency] = useState<CurrencyCode>(() => loadStoredCurrency());

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit'>('create');
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  const [togglingIds, setTogglingIds] = useState<Set<string | number>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchItems = useCallback(async (isManualRefresh = false) => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setFetchError(null);
    setFetchErrorDetails(null);

    try {
      const client = getSupabaseClient();
      const { data, error, status } = await client
        .schema(MENU_SCHEMA)
        .from(MENU_TABLE)
        .select('id, name, price, category, image_url, is_available')
        .order('id', { ascending: false });

      if (error) {
        const details = extractSupabaseErrorDetails(
          { ...error, status },
          'تعذر تحميل أصناف القائمة.',
        );
        setFetchErrorDetails(details);
        setFetchError(details.message);
        return;
      }

      setItems((data ?? []) as MenuItem[]);
      setShowKeyOverride(false);
      setOverrideFeedback(null);
    } catch (err) {
      const details = extractSupabaseErrorDetails(err, 'تعذر الاتصال بقاعدة البيانات.');
      setFetchErrorDetails(details);
      setFetchError(details.message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchItems(false);
  }, [fetchItems]);

  async function handleTestAndSaveOverride() {
    const candidate = overrideKeyInput.trim();
    if (!candidate) {
      setOverrideFeedback({ ok: false, text: 'يرجى لصق مفتاح Anon أولاً.' });
      return;
    }
    setIsTestingOverride(true);
    setOverrideFeedback(null);

    const result = await testMenuItemsConnection(candidate);
    if (!result.ok) {
      setIsTestingOverride(false);
      setOverrideFeedback({
        ok: false,
        text: `HTTP ${result.status || 'ERR'} (${result.projectRef}): ${result.message}`,
      });
      return;
    }

    try {
      setRuntimeAnonKeyOverride(candidate);
      setOverrideKeyInput('');
      setOverrideFeedback({ ok: true, text: 'تم التحقق وحفظ المفتاح بنجاح. جاري إعادة تحميل القائمة...' });
      onNotify('success', 'تم تحديث مفتاح الاتصال بنجاح.');
      await fetchItems(true);
    } catch (err) {
      setOverrideFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر حفظ المفتاح.',
      });
    } finally {
      setIsTestingOverride(false);
    }
  }

  async function handleResetOverrideKey() {
    clearRuntimeAnonKeyOverride();
    setOverrideKeyInput('');
    setOverrideFeedback(null);
    onNotify('info', 'تمت استعادة مفتاح Anon الافتراضي.');
    await fetchItems(true);
  }

  async function handleCopySql() {
    try {
      await navigator.clipboard.writeText(SUPABASE_SETUP_SQL);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      setCopiedSql(false);
    }
  }

  function handleCurrencyChange(next: CurrencyCode) {
    setCurrency(next);
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    } catch {
      // Ignore storage write failures
    }
  }

  const allCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      const trimmed = item.category?.trim();
      if (trimmed) {
        const key = trimmed.toLowerCase();
        if (!map.has(key)) {
          map.set(key, trimmed);
        }
      }
    }
    return Array.from(map.values());
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'all') {
        if ((item.category ?? '').trim().toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
      }
      if (availabilityFilter === 'available' && !item.is_available) return false;
      if (availabilityFilter === 'unavailable' && item.is_available) return false;
      if (query) {
        const matchesName = item.name.toLowerCase().includes(query);
        const matchesCat = getCategoryLabel(item.category).toLowerCase().includes(query);
        if (!matchesName && !matchesCat) return false;
      }
      return true;
    });
  }, [items, searchQuery, selectedCategory, availabilityFilter]);

  const stats = useMemo(() => {
    const total = items.length;
    const available = items.filter((i) => i.is_available).length;
    const unavailable = total - available;
    return {
      total,
      available,
      unavailable,
      categories: allCategories.length,
    };
  }, [items, allCategories]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'all' ||
    availabilityFilter !== 'all';

  function resetFilters() {
    setSearchQuery('');
    setSelectedCategory('all');
    setAvailabilityFilter('all');
  }

  function openCreateDrawer() {
    setDrawerMode('create');
    setEditingItem(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(item: MenuItem) {
    setDrawerMode('edit');
    setEditingItem(item);
    setDrawerOpen(true);
  }

  function handleSavedItem(saved: MenuItem, mode: 'create' | 'edit') {
    if (mode === 'create') {
      setItems((prev) => [saved, ...prev]);
      onNotify('success', `تمت إضافة «${saved.name}» إلى القائمة بنجاح.`);
    } else {
      setItems((prev) => prev.map((item) => (item.id === saved.id ? saved : item)));
      onNotify('success', `تم تحديث بيانات «${saved.name}» بنجاح.`);
    }
    setDrawerOpen(false);
    setEditingItem(null);
  }

  async function handleToggleAvailability(item: MenuItem) {
    if (togglingIds.has(item.id)) return;

    const nextValue = !item.is_available;

    // Optimistic update
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, is_available: nextValue } : row)),
    );
    setTogglingIds((prev) => new Set(prev).add(item.id));

    try {
      const { error, status } = await getSupabaseClient()
        .schema(MENU_SCHEMA)
        .from(MENU_TABLE)
        .update({ is_available: nextValue })
        .eq('id', item.id);

      if (error) {
        throw new Error(translateSupabaseError({ ...error, status }, 'تعذر تحديث حالة التوفر.'));
      }

      onNotify(
        'success',
        nextValue
          ? `أصبح «${item.name}» متاحاً الآن في القائمة.`
          : `تم إيقاف «${item.name}» مؤقتاً (غير متاح).`,
      );
    } catch (err) {
      // Revert on failure
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, is_available: item.is_available } : row,
        ),
      );
      onNotify(
        'error',
        err instanceof Error ? err.message : 'تعذر تحديث حالة التوفر.',
      );
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setIsDeleting(true);

    try {
      const { error, status } = await getSupabaseClient()
        .schema(MENU_SCHEMA)
        .from(MENU_TABLE)
        .delete()
        .eq('id', target.id);

      if (error) {
        throw new Error(
          translateSupabaseError({ ...error, status }, 'تعذر حذف الصنف من قاعدة البيانات.'),
        );
      }

      // Clean up bucket image best-effort after successful row deletion
      if (target.image_url) {
        void removeMenuImageBestEffort(target.image_url);
      }

      setItems((prev) => prev.filter((row) => row.id !== target.id));
      setDeleteTarget(null);
      onNotify('success', `تم حذف «${target.name}» من القائمة.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'حدث خطأ أثناء حذف الصنف.',
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F6F4] flex flex-col">
      {/* Slim sticky header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <BrandMark variant="compact" />
            <span className="hidden h-5 w-px bg-zinc-200 md:block" aria-hidden="true" />
            <span className="text-xs font-medium text-zinc-500 whitespace-nowrap sm:text-sm sm:text-zinc-600">
              إدارة قائمة الطعام
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {!isSupabaseConfigured && (
          <div
            role="status"
            className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-sm text-amber-950 sm:p-5"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-semibold text-amber-950">
                  مطلوب استكمال إعداد الاتصال بـ Supabase
                </p>
                <p className="text-xs leading-relaxed text-amber-900/90">
                  أضف متغيري البيئة{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]" dir="ltr">
                    VITE_SUPABASE_URL
                  </code>{' '}
                  و{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]" dir="ltr">
                    VITE_SUPABASE_ANON_KEY
                  </code>{' '}
                  أو استبدل القيم الافتراضية داخل{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]" dir="ltr">
                    src/lib/supabase.ts
                  </code>
                  .
                </p>
                <button
                  type="button"
                  onClick={() => setShowSqlGuide((prev) => !prev)}
                  className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-900 underline decoration-amber-400 underline-offset-4 hover:text-zinc-950 cursor-pointer"
                >
                  <span>عرض كود SQL لإنشاء الجدول ومساحة الصور</span>
                  {showSqlGuide ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {showSqlGuide && (
              <div className="mt-3 overflow-hidden rounded-xl border border-amber-200 bg-zinc-950 text-zinc-100">
                <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2 text-xs">
                  <span className="text-zinc-300">Supabase SQL Editor</span>
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="inline-flex items-center gap-1.5 rounded-md bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-700 cursor-pointer"
                  >
                    {copiedSql ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>نسخ الكود</span>
                      </>
                    )}
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="max-h-56 overflow-auto p-3 text-left font-mono text-[11px] leading-relaxed text-zinc-200"
                >
                  <code>{SUPABASE_SETUP_SQL}</code>
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Page title & primary CTA */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              قائمة الطعام
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              أضف الأصناف الجديدة وعدّل الأسعار والصور وحالة التوفر مباشرة.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchItems(true)}
              disabled={isLoading || isRefreshing || !isSupabaseConfigured}
              aria-label="تحديث القائمة"
              title="تحديث القائمة"
              className="inline-flex min-h-[44px] w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-50 sm:min-h-[42px] cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={openCreateDrawer}
              disabled={!isSupabaseConfigured}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#F2B200] px-5 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#DFA200] disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-[42px] sm:flex-none cursor-pointer"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              <span>إضافة صنف جديد</span>
            </button>
          </div>
        </div>

        {/* Clean single-level summary strip */}
        <section
          aria-label="ملخص القائمة"
          className="mt-6 grid grid-cols-2 divide-x divide-x-reverse divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:grid-cols-4"
        >
          <div className="p-4 sm:p-5 border-b border-zinc-200 lg:border-b-0">
            <p className="text-xs font-medium text-zinc-500">إجمالي الأصناف</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-zinc-900">
              {isLoading ? '—' : stats.total}
            </p>
          </div>
          <div className="p-4 sm:p-5 border-b border-zinc-200 lg:border-b-0">
            <p className="text-xs font-medium text-zinc-500">المتاحة الآن</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
              {isLoading ? '—' : stats.available}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-zinc-500">غير المتاحة</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-zinc-600">
              {isLoading ? '—' : stats.unavailable}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-zinc-500">التصنيفات النشطة</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-zinc-900">
              {isLoading ? '—' : stats.categories}
            </p>
          </div>
        </section>

        {/* Search & filter toolbar */}
        <section
          aria-label="البحث والتصفية"
          className="mt-6 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            {/* Search input */}
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الصنف أو التصنيف..."
                aria-label="بحث في أصناف القائمة"
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-[#FAFAF8] pr-10 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F2B200]/35 sm:min-h-[42px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Category select */}
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="تصفية حسب التصنيف"
                className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 bg-[#FAFAF8] px-3 text-sm text-zinc-800 transition-colors focus:border-zinc-900 focus:bg-white focus:outline-none sm:min-h-[42px] sm:flex-none sm:min-w-[155px]"
              >
                <option value="all">كل التصنيفات</option>
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {getCategoryLabel(cat)}
                  </option>
                ))}
              </select>

              {/* Currency display selector */}
              <select
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                aria-label="عملة عرض الأسعار"
                className="min-h-[44px] rounded-xl border border-zinc-200 bg-[#FAFAF8] px-3 text-sm text-zinc-800 transition-colors focus:border-zinc-900 focus:bg-white focus:outline-none sm:min-h-[42px]"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {/* View mode toggle (desktop) */}
              <div
                className="hidden items-center gap-1 rounded-xl border border-zinc-200 bg-[#F4F4F2] p-1 md:flex"
                role="group"
                aria-label="طريقة العرض"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-pressed={viewMode === 'table'}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>جدول</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  aria-pressed={viewMode === 'cards'}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>بطاقات</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive availability filter bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#F4F4F2] p-1">
              {(
                [
                  { value: 'all', label: 'الكل' },
                  { value: 'available', label: 'متاح' },
                  { value: 'unavailable', label: 'غير متاح' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setAvailabilityFilter(tab.value)}
                  className={`min-h-[32px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    availabilityFilter === tab.value
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs text-zinc-500">
              <span className="tabular-nums">
                عرض {filteredItems.length} من أصل {items.length} صنف
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-semibold text-zinc-800 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950 cursor-pointer"
                >
                  مسح الفلاتر
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Data area */}
        <section className="mt-5" aria-label="قائمة الأصناف">
          {fetchError ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-white px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600 border border-red-100">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-zinc-900">
                تعذر تحميل قائمة الطعام
              </h2>
              <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-zinc-600">
                {fetchError}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-zinc-500">
                {fetchErrorDetails?.httpStatus !== null &&
                  fetchErrorDetails?.httpStatus !== undefined && (
                    <span className="font-mono tabular-nums" dir="ltr">
                      HTTP {fetchErrorDetails.httpStatus}
                    </span>
                  )}
                {fetchErrorDetails?.code && (
                  <>
                    <span aria-hidden="true" className="text-zinc-300">·</span>
                    <span className="font-mono" dir="ltr">
                      {fetchErrorDetails.code}
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="text-zinc-300">·</span>
                <span className="font-mono" dir="ltr">
                  project: {fetchErrorDetails?.projectRef ?? ACTIVE_PROJECT_REF}
                </span>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void fetchItems(false)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>إعادة المحاولة</span>
                </button>

                {fetchErrorDetails?.isInvalidApiKey && (
                  <button
                    type="button"
                    onClick={() => setShowKeyOverride((prev) => !prev)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>اختبار مفتاح Anon جديد</span>
                  </button>
                )}

                {hasRuntimeAnonKeyOverride() && (
                  <button
                    type="button"
                    onClick={() => void handleResetOverrideKey()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>استعادة المفتاح الافتراضي</span>
                  </button>
                )}
              </div>

              {fetchErrorDetails?.isInvalidApiKey && showKeyOverride && (
                <div className="mt-5 w-full max-w-lg rounded-xl border border-zinc-200 bg-[#FAFAF8] p-4 text-right">
                  <label
                    htmlFor="runtime-anon-key"
                    className="block text-xs font-semibold text-zinc-800"
                  >
                    تجربة مفتاح Anon مؤقتاً في المتصفح (localStorage) للمشروع{' '}
                    <span className="font-mono" dir="ltr">
                      {ACTIVE_PROJECT_REF}
                    </span>
                  </label>
                  <textarea
                    id="runtime-anon-key"
                    dir="ltr"
                    rows={3}
                    value={overrideKeyInput}
                    onChange={(e) => setOverrideKeyInput(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="mt-2 w-full resize-none rounded-lg border border-zinc-300 bg-white px-3 py-2 text-left font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#F2B200]/35"
                  />
                  {overrideFeedback && (
                    <p
                      role={overrideFeedback.ok ? 'status' : 'alert'}
                      className={`mt-2 text-xs leading-relaxed ${
                        overrideFeedback.ok ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {overrideFeedback.text}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowKeyOverride(false);
                        setOverrideFeedback(null);
                      }}
                      className="min-h-[38px] rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={isTestingOverride}
                      onClick={() => void handleTestAndSaveOverride()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F2B200] px-4 py-1.5 text-xs font-bold text-zinc-950 hover:bg-[#DFA200] disabled:opacity-60 cursor-pointer"
                    >
                      {isTestingOverride && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>{isTestingOverride ? 'جاري الاختبار...' : 'اختبار وحفظ المفتاح'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : isLoading ? (
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white divide-y divide-zinc-100">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                  <div className="h-12 w-12 shrink-0 rounded-lg bg-zinc-200/80" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-40 rounded bg-zinc-200/80" />
                    <div className="h-3 w-64 max-w-full rounded bg-zinc-100" />
                  </div>
                  <div className="hidden h-4 w-20 rounded bg-zinc-100 sm:block" />
                  <div className="hidden h-6 w-16 rounded-full bg-zinc-100 sm:block" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white px-6 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-[#FAFAF8] text-zinc-500">
                <UtensilsCrossed className="h-7 w-7" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-zinc-900">
                {isSupabaseConfigured ? 'قائمة الطعام فارغة حالياً' : 'بانتظار ربط قاعدة البيانات'}
              </h2>
              <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-zinc-600">
                {isSupabaseConfigured
                  ? 'ابدأ بإضافة أول صنف مع اسمه وسعره وتصنيفه وصورته ليظهر مباشرة في القائمة.'
                  : 'بعد إضافة رابط مشروع Supabase والمفتاح العام ستظهر هنا جميع أصناف القائمة مباشرة.'}
              </p>
              {isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={openCreateDrawer}
                  className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F2B200] px-6 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#DFA200] cursor-pointer"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                  <span>إضافة أول صنف</span>
                </button>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white px-6 py-14 text-center">
              <h2 className="font-display text-lg font-bold text-zinc-900">
                لا توجد أصناف مطابقة للبحث
              </h2>
              <p className="mt-1.5 text-sm text-zinc-600">
                جرّب تعديل كلمات البحث أو إعادة ضبط التصنيف وحالة التوفر.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 inline-flex min-h-[42px] items-center rounded-xl border border-zinc-300 bg-white px-5 py-2 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 cursor-pointer"
              >
                مسح الفلاتر
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table view */}
              {viewMode === 'table' && (
                <div className="hidden overflow-hidden rounded-2xl border border-zinc-200 bg-white md:block">
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-sm">
                      <thead className="border-b border-zinc-200 bg-[#FAFAF8] text-xs font-semibold text-zinc-600">
                        <tr>
                          <th scope="col" className="px-5 py-3.5">
                            الصنف
                          </th>
                          <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                            التصنيف
                          </th>
                          <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                            السعر
                          </th>
                          <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                            حالة التوفر
                          </th>
                          <th scope="col" className="px-5 py-3.5 text-left whitespace-nowrap">
                            إجراءات
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {filteredItems.map((item) => {
                          const isToggling = togglingIds.has(item.id);
                          return (
                            <tr
                              key={item.id}
                              className="transition-colors hover:bg-zinc-50/80"
                            >
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3.5 min-w-[200px]">
                                  <MenuImage
                                    src={item.image_url}
                                    alt={item.name}
                                    className="h-12 w-12 rounded-lg"
                                  />
                                  <p className="truncate font-semibold text-zinc-900">
                                    {item.name}
                                  </p>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-xs font-medium text-zinc-700 whitespace-nowrap">
                                {getCategoryLabel(item.category)}
                              </td>
                              <td className="px-4 py-3.5 font-mono text-sm font-semibold tabular-nums text-zinc-900 whitespace-nowrap">
                                {formatPrice(item.price, currency)}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <AvailabilityToggle
                                  checked={item.is_available}
                                  disabled={isToggling}
                                  itemName={item.name}
                                  onToggle={() => void handleToggleAvailability(item)}
                                />
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditDrawer(item)}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>تعديل</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(item)}
                                    aria-label={`حذف ${item.name}`}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Cards view (always shown on mobile, optional on desktop) */}
              <div
                className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 ${
                  viewMode === 'table' ? 'md:hidden' : 'md:grid'
                }`}
              >
                {filteredItems.map((item) => {
                  const isToggling = togglingIds.has(item.id);
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white transition-colors hover:border-zinc-300"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100">
                        <MenuImage
                          src={item.image_url}
                          alt={item.name}
                          className="h-full w-full rounded-none border-0"
                          iconClassName="h-9 w-9"
                        />
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-display text-base font-bold leading-snug text-zinc-900">
                            {item.name}
                          </h3>
                          <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-zinc-900">
                            {formatPrice(item.price, currency)}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-zinc-500">
                          {getCategoryLabel(item.category)}
                        </p>

                        <div className="mt-auto pt-4">
                          <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
                            <AvailabilityToggle
                              checked={item.is_available}
                              disabled={isToggling}
                              itemName={item.name}
                              onToggle={() => void handleToggleAvailability(item)}
                            />

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditDrawer(item)}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>تعديل</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                aria-label={`حذف ${item.name}`}
                                className="inline-flex min-h-[40px] w-10 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </main>

      {/* Quiet footer */}
      <footer className="mt-auto border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-zinc-500 sm:flex-row sm:px-6 lg:px-8">
          <span>مركز هجلة عرفة التجاري — لوحة إدارة القائمة</span>
          <span dir="ltr" className="text-zinc-400">
            Hojla Arafa For Trading
          </span>
        </div>
      </footer>

      {/* Add / Edit Drawer */}
      <MenuItemDrawer
        open={drawerOpen}
        mode={drawerMode}
        initialItem={editingItem}
        existingCategories={allCategories}
        currency={currency}
        onClose={() => {
          setDrawerOpen(false);
          setEditingItem(null);
        }}
        onSaved={handleSavedItem}
      />

      {/* Delete confirmation dialog */}
      <ConfirmDeleteDialog
        item={deleteTarget}
        isDeleting={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
