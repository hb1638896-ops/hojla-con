import { useState, useEffect, useMemo, useCallback, type ElementType } from 'react';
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
  Menu,
  LayoutDashboard,
  Layers,
  Star,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import type {
  AvailabilityFilter,
  CurrencyCode,
  DashboardSection,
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
import { loadBestSellerIds, setBestSellerFlag } from '../lib/bestsellers';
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

interface NavItemConfig {
  id: DashboardSection;
  label: string;
  icon: ElementType;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'لوحة التحكم', icon: LayoutDashboard },
  { id: 'items', label: 'الأصناف', icon: UtensilsCrossed },
  { id: 'categories', label: 'الأقسام', icon: Layers },
  { id: 'bestsellers', label: 'الأكثر مبيعاً', icon: Star },
];

export function Dashboard({ onNotify }: DashboardProps) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [bestSellerIds, setBestSellerIds] = useState<Set<string>>(() => loadBestSellerIds());
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchErrorDetails, setFetchErrorDetails] = useState<SupabaseErrorDetails | null>(null);
  const [showKeyOverride, setShowKeyOverride] = useState(false);
  const [overrideKeyInput, setOverrideKeyInput] = useState('');
  const [isTestingOverride, setIsTestingOverride] = useState(false);
  const [overrideFeedback, setOverrideFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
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
  const [flashingIds, setFlashingIds] = useState<Set<string | number>>(() => new Set());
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
        .select('id, name, description, price, category, image_url, is_available')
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
      setOverrideFeedback({
        ok: true,
        text: 'تم التحقق وحفظ المفتاح بنجاح. جاري إعادة تحميل القائمة...',
      });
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

  const categorySummaries = useMemo(() => {
    const grouped = new Map<string, { value: string; total: number; available: number }>();
    for (const item of items) {
      const raw = item.category?.trim() || 'غير مصنف';
      const key = raw.toLowerCase();
      const current = grouped.get(key) ?? { value: raw, total: 0, available: 0 };
      current.total += 1;
      if (item.is_available) current.available += 1;
      grouped.set(key, current);
    }
    return Array.from(grouped.values()).sort((a, b) => b.total - a.total);
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeSection === 'bestsellers' && !bestSellerIds.has(String(item.id))) {
        return false;
      }
      if (selectedCategory !== 'all') {
        if ((item.category ?? '').trim().toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
      }
      if (availabilityFilter === 'available' && !item.is_available) return false;
      if (availabilityFilter === 'unavailable' && item.is_available) return false;
      if (query) {
        const matchesName = item.name.toLowerCase().includes(query);
        const matchesDesc = (item.description ?? '').toLowerCase().includes(query);
        const matchesCat = getCategoryLabel(item.category).toLowerCase().includes(query);
        if (!matchesName && !matchesDesc && !matchesCat) return false;
      }
      return true;
    });
  }, [items, activeSection, bestSellerIds, searchQuery, selectedCategory, availabilityFilter]);

  const stats = useMemo(() => {
    const total = items.length;
    const available = items.filter((i) => i.is_available).length;
    const unavailable = total - available;
    const bestsellers = items.filter((i) => bestSellerIds.has(String(i.id))).length;
    return {
      total,
      available,
      unavailable,
      categories: allCategories.length,
      bestsellers,
    };
  }, [items, allCategories, bestSellerIds]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'all' ||
    availabilityFilter !== 'all';

  function resetFilters() {
    setSearchQuery('');
    setSelectedCategory('all');
    setAvailabilityFilter('all');
  }

  function handleSelectSection(section: DashboardSection) {
    setActiveSection(section);
    setSidebarOpen(false);
    if (section === 'overview' || section === 'items') {
      setSelectedCategory('all');
    }
  }

  function openCategoryItems(categoryValue: string) {
    setSelectedCategory(categoryValue);
    setAvailabilityFilter('all');
    setSearchQuery('');
    setActiveSection('items');
  }

  function openCreateDrawer() {
    setDrawerMode('create');
    setEditingItem(null);
    setDrawerOpen(true);
    setSidebarOpen(false);
  }

  function openEditDrawer(item: MenuItem) {
    setDrawerMode('edit');
    setEditingItem(item);
    setDrawerOpen(true);
  }

  function handleSavedItem(saved: MenuItem, mode: 'create' | 'edit', isBestSeller: boolean) {
    const updatedBestSellers = setBestSellerFlag(saved.id, isBestSeller);
    setBestSellerIds(updatedBestSellers);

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

  function triggerGoldFlash(itemId: string | number) {
    setFlashingIds((prev) => new Set(prev).add(itemId));
    window.setTimeout(() => {
      setFlashingIds((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    }, 680);
  }

  async function handleToggleAvailability(item: MenuItem) {
    if (togglingIds.has(item.id)) return;

    const nextValue = !item.is_available;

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

      triggerGoldFlash(item.id);
      onNotify(
        'success',
        nextValue
          ? `أصبح «${item.name}» متوفراً الآن في القائمة.`
          : `تم إيقاف «${item.name}» مؤقتاً (غير متوفر).`,
      );
    } catch (err) {
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, is_available: item.is_available } : row,
        ),
      );
      onNotify('error', err instanceof Error ? err.message : 'تعذر تحديث حالة التوفر.');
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

      if (target.image_url) {
        void removeMenuImageBestEffort(target.image_url);
      }

      if (bestSellerIds.has(String(target.id))) {
        setBestSellerIds(setBestSellerFlag(target.id, false));
      }

      setItems((prev) => prev.filter((row) => row.id !== target.id));
      setDeleteTarget(null);
      onNotify('success', `تم حذف «${target.name}» من القائمة.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'حدث خطأ أثناء حذف الصنف.');
    } finally {
      setIsDeleting(false);
    }
  }

  const sectionMeta: Record<DashboardSection, { title: string; subtitle: string }> = {
    overview: {
      title: 'لوحة التحكم',
      subtitle: 'نظرة عامة شاملة على أصناف القائمة والأقسام وحالة التوفر.',
    },
    items: {
      title: 'إدارة الأصناف',
      subtitle: 'ابحث وصفّي وعدّل الأسعار والأوصاف وحالة التوفر بسرعة.',
    },
    categories: {
      title: 'الأقسام',
      subtitle: 'استعرض جميع الأقسام المشتقة مباشرة من أصناف قائمة الطعام.',
    },
    bestsellers: {
      title: 'الأكثر مبيعاً',
      subtitle: 'الأصناف المميزة بشارة الأكثر مبيعاً داخل لوحة الإدارة.',
    },
  };

  function getNavCount(section: DashboardSection): number | null {
    if (isLoading) return null;
    if (section === 'items') return stats.total;
    if (section === 'categories') return stats.categories;
    if (section === 'bestsellers') return stats.bestsellers;
    return null;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#171717]">
      <div className="flex h-16 items-center justify-between border-b border-[#D4AF37]/18 px-5">
        <BrandMark variant="compact" />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="إغلاق القائمة الجانبية"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A3A3A3] transition-colors hover:bg-white/5 hover:text-[#F5F5F0] lg:hidden cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 space-y-1.5 px-3 py-5" aria-label="التنقل الرئيسي">
        {NAV_ITEMS.map((nav) => {
          const Icon = nav.icon;
          const isActive = activeSection === nav.id;
          const count = getNavCount(nav.id);
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => handleSelectSection(nav.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'border-[#D4AF37]/40 bg-[#D4AF37]/12 text-[#E8C96A] shadow-[0_0_18px_rgba(212,175,55,0.12)]'
                  : 'border-transparent text-[#A3A3A3] hover:border-[#D4AF37]/15 hover:bg-white/[0.03] hover:text-[#F5F5F0]'
              }`}
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#D4AF37]' : 'text-[#A3A3A3]'
                  }`}
                  aria-hidden="true"
                />
                <span>{nav.label}</span>
              </span>
              {count !== null && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-[#E8C96A]' : 'text-[#737373]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[#D4AF37]/18 p-4 space-y-3">
        <button
          type="button"
          onClick={openCreateDrawer}
          disabled={!isSupabaseConfigured}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#0D0D0D] shadow-[0_0_18px_rgba(212,175,55,0.15)] transition-colors hover:bg-[#E8C96A] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          <span>إضافة صنف جديد</span>
        </button>
        <p className="text-center text-[11px] text-[#737373]" dir="ltr">
          Hojla Arafa For Trading
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-[#F5F5F0] flex">
      {/* Desktop fixed RTL sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0 lg:border-l lg:border-[#D4AF37]/18">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="القائمة الجانبية"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="animate-sidebar-slide-in relative z-10 h-full w-72 max-w-[82vw] border-l border-[#D4AF37]/25 shadow-2xl shadow-black/80">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Workspace shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky top bar */}
        <header className="sticky top-0 z-30 border-b border-[#D4AF37]/18 bg-[#0D0D0D]/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="فتح القائمة الجانبية"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/20 bg-[#171717] text-[#F5F5F0] transition-colors hover:border-[#D4AF37]/50 hover:text-[#E8C96A] lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <div className="min-w-0">
                <h1 className="truncate font-display text-lg font-bold text-[#F5F5F0] sm:text-xl">
                  {sectionMeta[activeSection].title}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => void fetchItems(true)}
                disabled={isLoading || isRefreshing || !isSupabaseConfigured}
                aria-label="تحديث القائمة"
                title="تحديث القائمة"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/20 bg-[#171717] text-[#A3A3A3] transition-colors hover:border-[#D4AF37]/45 hover:text-[#E8C96A] disabled:opacity-45 cursor-pointer"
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
                className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-[#D4AF37] px-4 text-xs font-bold text-[#0D0D0D] shadow-[0_0_18px_rgba(212,175,55,0.16)] transition-all hover:bg-[#E8C96A] disabled:cursor-not-allowed disabled:opacity-55 sm:px-5 sm:text-sm cursor-pointer"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                <span>إضافة صنف</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {/* Unconfigured fallback notice */}
          {!isSupabaseConfigured && (
            <div
              role="status"
              className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100 sm:p-5"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="font-semibold text-amber-200">
                    مطلوب استكمال إعداد الاتصال بـ Supabase
                  </p>
                  <p className="text-xs leading-relaxed text-amber-100/80">
                    تحقق من إعداد رابط المشروع ومفتاح Anon داخل{' '}
                    <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px]" dir="ltr">
                      src/lib/supabase.ts
                    </code>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSqlGuide((prev) => !prev)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#E8C96A] underline decoration-[#D4AF37]/40 underline-offset-4 hover:text-[#F5F5F0] cursor-pointer"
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
                <div className="mt-3 overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#0D0D0D]">
                  <div className="flex items-center justify-between border-b border-[#D4AF37]/15 px-3 py-2 text-xs">
                    <span className="text-[#A3A3A3]">Supabase SQL Editor</span>
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/25 bg-[#171717] px-2.5 py-1 text-xs font-medium text-[#F5F5F0] transition-colors hover:border-[#D4AF37]/50 cursor-pointer"
                    >
                      {copiedSql ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                          <span>نسخ الكود</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre
                    dir="ltr"
                    className="max-h-56 overflow-auto p-3 text-left font-mono text-[11px] leading-relaxed text-[#E5E5E0]"
                  >
                    <code>{SUPABASE_SETUP_SQL}</code>
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Contextual description line */}
          <p className="mb-6 text-sm text-[#A3A3A3]">{sectionMeta[activeSection].subtitle}</p>

          {/* KPI Cards (shown on overview) */}
          {activeSection === 'overview' && (
            <section
              aria-label="إحصائيات القائمة"
              className="mb-6 grid grid-cols-2 gap-3.5 sm:gap-4 xl:grid-cols-4"
            >
              <button
                type="button"
                onClick={() => handleSelectSection('items')}
                style={{ animationDelay: '0ms' }}
                className="animate-kpi-rise luxury-card group rounded-2xl p-4 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37]/45 hover:shadow-[0_8px_24px_rgba(0,0,0,0.4),0_0_16px_rgba(212,175,55,0.08)] sm:p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A3A3A3]">إجمالي الأصناف</span>
                  <UtensilsCrossed
                    className="h-4 w-4 text-[#D4AF37]/80 transition-transform duration-200 group-hover:scale-110"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#F5F5F0] sm:text-3xl">
                  {isLoading ? '—' : stats.total}
                </p>
                <p className="mt-1 text-xs text-[#737373]">مسجلة في القائمة</p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectSection('categories')}
                style={{ animationDelay: '55ms' }}
                className="animate-kpi-rise luxury-card group rounded-2xl p-4 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37]/45 hover:shadow-[0_8px_24px_rgba(0,0,0,0.4),0_0_16px_rgba(212,175,55,0.08)] sm:p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A3A3A3]">الأقسام</span>
                  <Layers
                    className="h-4 w-4 text-[#D4AF37]/80 transition-transform duration-200 group-hover:scale-110"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#F5F5F0] sm:text-3xl">
                  {isLoading ? '—' : stats.categories}
                </p>
                <p className="mt-1 text-xs text-[#737373]">أقسام نشطة</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAvailabilityFilter('available');
                  setActiveSection('items');
                }}
                style={{ animationDelay: '110ms' }}
                className="animate-kpi-rise luxury-card group rounded-2xl p-4 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-400/40 hover:shadow-[0_8px_24px_rgba(0,0,0,0.4)] sm:p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A3A3A3]">الأصناف المتاحة</span>
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-400/90 transition-transform duration-200 group-hover:scale-110"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-emerald-300 sm:text-3xl">
                  {isLoading ? '—' : stats.available}
                </p>
                <p className="mt-1 text-xs text-[#737373]">
                  غير متوفر:{' '}
                  <span className="font-mono tabular-nums text-[#A3A3A3]">
                    {isLoading ? '—' : stats.unavailable}
                  </span>
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectSection('bestsellers')}
                style={{ animationDelay: '165ms' }}
                className="animate-kpi-rise luxury-card group rounded-2xl p-4 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37]/50 hover:shadow-[0_8px_24px_rgba(0,0,0,0.4),0_0_18px_rgba(212,175,55,0.12)] sm:p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A3A3A3]">الأكثر مبيعاً</span>
                  <Star
                    className="h-4 w-4 text-[#D4AF37] transition-transform duration-200 group-hover:scale-110"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#E8C96A] sm:text-3xl">
                  {isLoading ? '—' : stats.bestsellers}
                </p>
                <p className="mt-1 text-xs text-[#737373]">أصناف مميزة</p>
              </button>
            </section>
          )}

          {/* Error state */}
          {fetchError ? (
            <section className="flex flex-col items-center justify-center rounded-2xl border border-red-400/30 bg-[#171717] px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-400/25 bg-red-500/10 text-red-400">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-[#F5F5F0]">
                تعذر تحميل قائمة الطعام
              </h2>
              <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-[#A3A3A3]">
                {fetchError}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[#A3A3A3]">
                {fetchErrorDetails?.httpStatus !== null &&
                  fetchErrorDetails?.httpStatus !== undefined && (
                    <span className="font-mono tabular-nums text-amber-300" dir="ltr">
                      HTTP {fetchErrorDetails.httpStatus}
                    </span>
                  )}
                {fetchErrorDetails?.code && (
                  <>
                    <span aria-hidden="true" className="text-white/20">·</span>
                    <span className="font-mono" dir="ltr">
                      {fetchErrorDetails.code}
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="text-white/20">·</span>
                <span className="font-mono" dir="ltr">
                  project: {fetchErrorDetails?.projectRef ?? ACTIVE_PROJECT_REF}
                </span>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void fetchItems(false)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0D0D0D] transition-colors hover:bg-[#E8C96A] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>إعادة المحاولة</span>
                </button>

                {fetchErrorDetails?.isInvalidApiKey && (
                  <button
                    type="button"
                    onClick={() => setShowKeyOverride((prev) => !prev)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#0D0D0D] px-4 py-2.5 text-sm font-semibold text-[#E8C96A] transition-colors hover:border-[#D4AF37] cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>اختبار مفتاح Anon جديد</span>
                  </button>
                )}

                {hasRuntimeAnonKeyOverride() && (
                  <button
                    type="button"
                    onClick={() => void handleResetOverrideKey()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#0D0D0D] px-4 py-2.5 text-xs font-semibold text-[#A3A3A3] transition-colors hover:text-[#F5F5F0] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>استعادة المفتاح الافتراضي</span>
                  </button>
                )}
              </div>

              {fetchErrorDetails?.isInvalidApiKey && showKeyOverride && (
                <div className="mt-5 w-full max-w-lg rounded-xl border border-[#D4AF37]/20 bg-[#0D0D0D] p-4 text-right">
                  <label
                    htmlFor="runtime-anon-key"
                    className="block text-xs font-semibold text-[#F5F5F0]"
                  >
                    تجربة مفتاح Anon مؤقتاً في المتصفح (localStorage) للمشروع{' '}
                    <span className="font-mono text-[#E8C96A]" dir="ltr">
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
                    className="mt-2 w-full resize-none rounded-lg border border-[#D4AF37]/25 bg-[#171717] px-3 py-2 text-left font-mono text-xs text-[#F5F5F0] placeholder:text-[#737373] focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20"
                  />
                  {overrideFeedback && (
                    <p
                      role={overrideFeedback.ok ? 'status' : 'alert'}
                      className={`mt-2 text-xs leading-relaxed ${
                        overrideFeedback.ok ? 'text-emerald-300' : 'text-red-300'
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
                      className="min-h-[38px] rounded-lg border border-[#D4AF37]/20 bg-[#171717] px-3.5 py-1.5 text-xs font-semibold text-[#F5F5F0] hover:border-[#D4AF37]/40 cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={isTestingOverride}
                      onClick={() => void handleTestAndSaveOverride()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-1.5 text-xs font-bold text-[#0D0D0D] hover:bg-[#E8C96A] disabled:opacity-60 cursor-pointer"
                    >
                      {isTestingOverride && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>{isTestingOverride ? 'جاري الاختبار...' : 'اختبار وحفظ المفتاح'}</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          ) : isLoading ? (
            /* Dark luxury skeleton loader */
            <div className="luxury-card overflow-hidden rounded-2xl divide-y divide-[#D4AF37]/10">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-4 px-5 py-4">
                  <div className="skeleton-dark h-12 w-12 shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-2.5">
                    <div className="skeleton-dark h-4 w-40 rounded-md" />
                    <div className="skeleton-dark h-3 w-64 max-w-full rounded-md" />
                  </div>
                  <div className="skeleton-dark hidden h-4 w-20 rounded-md sm:block" />
                  <div className="skeleton-dark hidden h-6 w-16 rounded-full sm:block" />
                </div>
              ))}
            </div>
          ) : activeSection === 'categories' ? (
            /* Categories section grid */
            categorySummaries.length === 0 ? (
              <section className="luxury-card flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
                <Layers className="h-8 w-8 text-[#D4AF37]/70" aria-hidden="true" />
                <h2 className="mt-4 font-display text-lg font-bold text-[#F5F5F0]">
                  لا توجد أقسام بعد
                </h2>
                <p className="mt-1.5 text-sm text-[#A3A3A3]">
                  تظهر الأقسام هنا تلقائياً فور إضافة أصناف إلى قائمة الطعام.
                </p>
              </section>
            ) : (
              <section
                aria-label="قائمة الأقسام"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                {categorySummaries.map((cat, idx) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => openCategoryItems(cat.value)}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className="animate-kpi-rise luxury-card group flex flex-col rounded-2xl p-5 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37]/50 hover:shadow-[0_8px_24px_rgba(0,0,0,0.45),0_0_16px_rgba(212,175,55,0.08)] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-display text-lg font-bold text-[#F5F5F0] group-hover:text-[#E8C96A] transition-colors">
                        {getCategoryLabel(cat.value)}
                      </h2>
                      <ArrowLeft
                        className="mt-1 h-4 w-4 text-[#A3A3A3] transition-transform duration-200 group-hover:-translate-x-1 group-hover:text-[#D4AF37]"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="mt-4 flex items-center gap-2.5 text-xs text-[#A3A3A3]">
                      <span className="font-mono tabular-nums text-[#F5F5F0]">{cat.total}</span>
                      <span>صنف</span>
                      <span aria-hidden="true" className="text-white/20">·</span>
                      <span className="font-mono tabular-nums text-emerald-300">
                        {cat.available}
                      </span>
                      <span>متوفر</span>
                    </div>
                  </button>
                ))}
              </section>
            )
          ) : (
            <>
              {/* Search & filter toolbar */}
              <section
                aria-label="البحث والتصفية"
                className="luxury-card flex flex-col gap-3 rounded-2xl p-4"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A3A3A3]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث باسم الصنف أو الوصف أو القسم..."
                      aria-label="بحث في أصناف القائمة"
                      className="min-h-[44px] w-full rounded-xl border border-[#D4AF37]/18 bg-[#0D0D0D] pr-10 pl-9 text-sm text-[#F5F5F0] placeholder:text-[#737373] transition-colors focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20 sm:min-h-[42px]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="مسح البحث"
                        className="absolute left-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-white/10 hover:text-[#F5F5F0] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      aria-label="تصفية حسب القسم"
                      className="min-h-[44px] flex-1 rounded-xl border border-[#D4AF37]/18 bg-[#0D0D0D] px-3 text-sm text-[#F5F5F0] transition-colors focus:border-[#D4AF37] focus:outline-none sm:min-h-[42px] sm:flex-none sm:min-w-[155px]"
                    >
                      <option value="all">كل الأقسام</option>
                      {allCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {getCategoryLabel(cat)}
                        </option>
                      ))}
                    </select>

                    <select
                      value={currency}
                      onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                      aria-label="عملة عرض الأسعار"
                      className="min-h-[44px] rounded-xl border border-[#D4AF37]/18 bg-[#0D0D0D] px-3 text-sm text-[#F5F5F0] transition-colors focus:border-[#D4AF37] focus:outline-none sm:min-h-[42px]"
                    >
                      {CURRENCY_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <div
                      className="hidden items-center gap-1 rounded-xl border border-[#D4AF37]/18 bg-[#0D0D0D] p-1 md:flex"
                      role="group"
                      aria-label="طريقة العرض"
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode('table')}
                        aria-pressed={viewMode === 'table'}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                          viewMode === 'table'
                            ? 'bg-[#D4AF37] text-[#0D0D0D]'
                            : 'text-[#A3A3A3] hover:text-[#F5F5F0]'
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
                            ? 'bg-[#D4AF37] text-[#0D0D0D]'
                            : 'text-[#A3A3A3] hover:text-[#F5F5F0]'
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>بطاقات</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D4AF37]/12 pt-3">
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/15 bg-[#0D0D0D] p-1">
                    {(
                      [
                        { value: 'all', label: 'الكل' },
                        { value: 'available', label: 'متوفر' },
                        { value: 'unavailable', label: 'غير متوفر' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setAvailabilityFilter(tab.value)}
                        className={`min-h-[32px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                          availabilityFilter === tab.value
                            ? 'bg-[#D4AF37]/18 text-[#E8C96A]'
                            : 'text-[#A3A3A3] hover:text-[#F5F5F0]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-[#A3A3A3]">
                    <span className="tabular-nums">
                      عرض {filteredItems.length} من أصل {items.length} صنف
                    </span>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="font-semibold text-[#E8C96A] underline decoration-[#D4AF37]/40 underline-offset-4 hover:text-[#F5F5F0] cursor-pointer"
                      >
                        مسح الفلاتر
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Data area */}
              <section className="mt-5" aria-label="قائمة الأصناف">
                {items.length === 0 ? (
                  <div className="luxury-card flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/25 bg-[#0D0D0D] text-[#D4AF37]">
                      <UtensilsCrossed className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" />
                    </div>
                    <h2 className="mt-4 font-display text-lg font-bold text-[#F5F5F0]">
                      {isSupabaseConfigured
                        ? 'قائمة الطعام فارغة حالياً'
                        : 'بانتظار ربط قاعدة البيانات'}
                    </h2>
                    <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[#A3A3A3]">
                      {isSupabaseConfigured
                        ? 'ابدأ بإضافة أول صنف مع الاسم والسعر والقسم والصورة.'
                        : 'بعد إكمال إعداد الاتصال بـ Supabase ستظهر الأصناف هنا مباشرة.'}
                    </p>
                    {isSupabaseConfigured && (
                      <button
                        type="button"
                        onClick={openCreateDrawer}
                        className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D4AF37] px-6 py-2.5 text-sm font-bold text-[#0D0D0D] transition-colors hover:bg-[#E8C96A] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                        <span>إضافة أول صنف</span>
                      </button>
                    )}
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="luxury-card flex flex-col items-center justify-center rounded-2xl px-6 py-14 text-center">
                    <h2 className="font-display text-lg font-bold text-[#F5F5F0]">
                      {activeSection === 'bestsellers'
                        ? 'لم يتم تحديد أصناف كالأكثر مبيعاً بعد'
                        : 'لا توجد أصناف مطابقة للبحث'}
                    </h2>
                    <p className="mt-1.5 text-sm text-[#A3A3A3]">
                      {activeSection === 'bestsellers'
                        ? 'افتح تعديل أي صنف وفعّل خيار شارة «الأكثر مبيعاً».'
                        : 'جرّب تعديل كلمات البحث أو إعادة ضبط الفلاتر.'}
                    </p>
                    {activeSection === 'bestsellers' ? (
                      <button
                        type="button"
                        onClick={() => handleSelectSection('items')}
                        className="mt-5 inline-flex min-h-[42px] items-center rounded-xl border border-[#D4AF37]/30 bg-[#0D0D0D] px-5 py-2 text-sm font-semibold text-[#E8C96A] transition-colors hover:border-[#D4AF37] cursor-pointer"
                      >
                        استعراض كل الأصناف
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-5 inline-flex min-h-[42px] items-center rounded-xl border border-[#D4AF37]/30 bg-[#0D0D0D] px-5 py-2 text-sm font-semibold text-[#E8C96A] transition-colors hover:border-[#D4AF37] cursor-pointer"
                      >
                        مسح الفلاتر
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Desktop Table view */}
                    {viewMode === 'table' && (
                      <div className="luxury-card hidden overflow-hidden rounded-2xl md:block">
                        <div className="overflow-x-auto">
                          <table className="w-full text-right text-sm">
                            <thead className="border-b border-[#D4AF37]/18 bg-[#121212] text-xs font-semibold text-[#A3A3A3]">
                              <tr>
                                <th scope="col" className="px-5 py-3.5">
                                  الصنف
                                </th>
                                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                                  القسم
                                </th>
                                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                                  السعر
                                </th>
                                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                                  التوفر
                                </th>
                                <th scope="col" className="px-5 py-3.5 text-left whitespace-nowrap">
                                  إجراءات
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#D4AF37]/10">
                              {filteredItems.map((item) => {
                                const isToggling = togglingIds.has(item.id);
                                const isFlashing = flashingIds.has(item.id);
                                const isBestSeller = bestSellerIds.has(String(item.id));
                                return (
                                  <tr
                                    key={item.id}
                                    className={`transition-colors hover:bg-white/[0.025] ${
                                      isFlashing ? 'animate-gold-flash' : ''
                                    }`}
                                  >
                                    <td className="px-5 py-3.5">
                                      <div className="flex min-w-[230px] items-center gap-3.5">
                                        <MenuImage
                                          src={item.image_url}
                                          alt={item.name}
                                          className="h-12 w-12 rounded-xl"
                                        />
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-2">
                                            <p className="truncate font-semibold text-[#F5F5F0]">
                                              {item.name}
                                            </p>
                                            {isBestSeller && (
                                              <span
                                                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#E8C96A]"
                                                title="الأكثر مبيعاً"
                                              >
                                                <Star
                                                  className="h-3 w-3 fill-[#D4AF37] text-[#D4AF37]"
                                                  aria-hidden="true"
                                                />
                                                <span>الأكثر مبيعاً</span>
                                              </span>
                                            )}
                                          </div>
                                          {item.description && (
                                            <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-[#A3A3A3]">
                                              {item.description}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-4 py-3.5 text-xs font-medium text-[#A3A3A3] whitespace-nowrap">
                                      {getCategoryLabel(item.category)}
                                    </td>
                                    <td className="px-4 py-3.5 font-mono text-sm font-semibold tabular-nums text-[#E8C96A] whitespace-nowrap">
                                      {formatPrice(item.price, currency)}
                                    </td>
                                    <td className="px-4 py-3.5 whitespace-nowrap">
                                      <AvailabilityToggle
                                        checked={item.is_available}
                                        disabled={isToggling}
                                        flashing={isFlashing}
                                        itemName={item.name}
                                        onToggle={() => void handleToggleAvailability(item)}
                                      />
                                    </td>
                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                      <div className="flex items-center justify-end gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => openEditDrawer(item)}
                                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#0D0D0D] px-3 text-xs font-semibold text-[#F5F5F0] transition-colors hover:border-[#D4AF37] hover:text-[#E8C96A] cursor-pointer"
                                        >
                                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>تعديل</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setDeleteTarget(item)}
                                          aria-label={`حذف ${item.name}`}
                                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0D0D0D] text-[#A3A3A3] transition-colors hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300 cursor-pointer"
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
                        const isFlashing = flashingIds.has(item.id);
                        const isBestSeller = bestSellerIds.has(String(item.id));
                        return (
                          <article
                            key={item.id}
                            className={`luxury-card flex flex-col overflow-hidden rounded-2xl transition-all duration-200 hover:border-[#D4AF37]/40 ${
                              isFlashing ? 'animate-gold-flash' : ''
                            }`}
                          >
                            <div className="aspect-[4/3] w-full overflow-hidden bg-[#121210]">
                              <MenuImage
                                src={item.image_url}
                                alt={item.name}
                                className="h-full w-full rounded-none border-0"
                                iconClassName="h-9 w-9"
                              />
                            </div>

                            <div className="flex flex-1 flex-col p-4">
                              <div className="flex items-start justify-between gap-3">
                                <h3 className="font-display text-base font-bold leading-snug text-[#F5F5F0]">
                                  {item.name}
                                </h3>
                                <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#E8C96A]">
                                  {formatPrice(item.price, currency)}
                                </span>
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#A3A3A3]">
                                <span>{getCategoryLabel(item.category)}</span>
                                {isBestSeller && (
                                  <>
                                    <span aria-hidden="true" className="text-white/20">·</span>
                                    <span className="inline-flex items-center gap-1 font-medium text-[#E8C96A]">
                                      <Star
                                        className="h-3 w-3 fill-[#D4AF37] text-[#D4AF37]"
                                        aria-hidden="true"
                                      />
                                      <span>الأكثر مبيعاً</span>
                                    </span>
                                  </>
                                )}
                              </div>

                              {item.description && (
                                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#A3A3A3]">
                                  {item.description}
                                </p>
                              )}

                              <div className="mt-auto pt-4">
                                <div className="flex items-center justify-between border-t border-[#D4AF37]/12 pt-3">
                                  <AvailabilityToggle
                                    checked={item.is_available}
                                    disabled={isToggling}
                                    flashing={isFlashing}
                                    itemName={item.name}
                                    onToggle={() => void handleToggleAvailability(item)}
                                  />

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditDrawer(item)}
                                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#0D0D0D] px-3 text-xs font-semibold text-[#F5F5F0] transition-colors hover:border-[#D4AF37] hover:text-[#E8C96A] cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>تعديل</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(item)}
                                      aria-label={`حذف ${item.name}`}
                                      className="inline-flex min-h-[40px] w-10 items-center justify-center rounded-lg border border-white/10 bg-[#0D0D0D] text-[#A3A3A3] transition-colors hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300 cursor-pointer"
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
            </>
          )}
        </main>

        {/* Quiet footer */}
        <footer className="mt-auto border-t border-[#D4AF37]/15 bg-[#0D0D0D]">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-[#737373] sm:flex-row sm:px-6 lg:px-8">
            <span>مركز هجلة عرفة التجاري — لوحة إدارة القائمة</span>
            <span dir="ltr">Hojla Arafa For Trading</span>
          </div>
        </footer>
      </div>

      {/* Add / Edit Drawer */}
      <MenuItemDrawer
        open={drawerOpen}
        mode={drawerMode}
        initialItem={editingItem}
        initialIsBestSeller={editingItem ? bestSellerIds.has(String(editingItem.id)) : false}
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
