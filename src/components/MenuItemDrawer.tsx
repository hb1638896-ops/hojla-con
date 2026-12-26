import { useState, useEffect, useRef, type FormEvent, type DragEvent, type ChangeEvent } from 'react';
import {
  X,
  Upload,
  Loader2,
  AlertCircle,
  Trash2,
  Image as ImageIcon,
  Star,
} from 'lucide-react';
import type { CurrencyCode, MenuItem, MenuItemPayload } from '../types/menu';
import {
  CATEGORY_PRESETS,
  CUSTOM_CATEGORY_VALUE,
  getCategoryLabel,
  getCurrencySymbol,
  isPresetCategory,
} from '../lib/categories';
import {
  MENU_SCHEMA,
  MENU_TABLE,
  getSupabaseClient,
  removeMenuImageBestEffort,
  translateSupabaseError,
  uploadMenuImage,
  validateImageFile,
} from '../lib/supabase';
import { AvailabilityToggle } from './AvailabilityToggle';
import { MenuImage } from './MenuImage';

interface MenuItemDrawerProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialItem: MenuItem | null;
  initialIsBestSeller: boolean;
  existingCategories: string[];
  currency: CurrencyCode;
  onClose: () => void;
  onSaved: (item: MenuItem, mode: 'create' | 'edit', isBestSeller: boolean) => void;
}

type SubmitStage = 'idle' | 'uploading' | 'saving';

export function MenuItemDrawer({
  open,
  mode,
  initialItem,
  initialIsBestSeller,
  existingCategories,
  currency,
  onClose,
  onSaved,
}: MenuItemDrawerProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [categorySelect, setCategorySelect] = useState(CATEGORY_PRESETS[0].value);
  const [customCategory, setCustomCategory] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [isBestSeller, setIsBestSeller] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [submitStage, setSubmitStage] = useState<SubmitStage>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const isSubmitting = submitStage !== 'idle';

  const availableCategories = (() => {
    const presetValues = new Set(CATEGORY_PRESETS.map((c) => c.value.toLowerCase()));
    const extraCustom = existingCategories
      .map((c) => c.trim())
      .filter((c) => c && !presetValues.has(c.toLowerCase()))
      .filter((c, idx, arr) => arr.findIndex((x) => x.toLowerCase() === c.toLowerCase()) === idx)
      .map((c) => ({ value: c, label: c }));
    return [...CATEGORY_PRESETS, ...extraCustom];
  })();

  useEffect(() => {
    if (!open) return;

    setErrorMessage(null);
    setSubmitStage('idle');
    setSelectedFile(null);
    setIsDragOver(false);

    if (mode === 'edit' && initialItem) {
      setName(initialItem.name);
      setDescription(initialItem.description ?? '');
      setPrice(String(initialItem.price));
      setIsAvailable(initialItem.is_available);
      setIsBestSeller(initialIsBestSeller);
      setExistingImageUrl(initialItem.image_url);

      const cat = initialItem.category?.trim() || CATEGORY_PRESETS[0].value;
      const inList = availableCategories.some(
        (c) => c.value.toLowerCase() === cat.toLowerCase(),
      );
      if (isPresetCategory(cat) || inList) {
        const match = availableCategories.find(
          (c) => c.value.toLowerCase() === cat.toLowerCase(),
        );
        setCategorySelect(match?.value ?? cat);
        setCustomCategory('');
      } else {
        setCategorySelect(CUSTOM_CATEGORY_VALUE);
        setCustomCategory(cat);
      }
    } else {
      setName('');
      setDescription('');
      setPrice('');
      setCategorySelect(CATEGORY_PRESETS[0].value);
      setCustomCategory('');
      setIsAvailable(true);
      setIsBestSeller(false);
      setExistingImageUrl(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, initialItem, initialIsBestSeller]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  function applySelectedFile(file: File | null | undefined) {
    if (!file) return;
    const validationError = validateImageFile(file);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    setErrorMessage(null);
    setSelectedFile(file);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    applySelectedFile(file);
    event.target.value = '';
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragOver(false);
    if (isSubmitting) return;
    const file = event.dataTransfer.files?.[0];
    applySelectedFile(file);
  }

  function handleRemoveImage() {
    if (selectedFile) {
      setSelectedFile(null);
    } else {
      setExistingImageUrl(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const client = getSupabaseClient();

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('يرجى إدخال اسم الصنف.');
      return;
    }

    const parsedPrice = Number(price);
    if (price.trim() === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setErrorMessage('يرجى إدخال سعر صحيح (صفر أو أكثر).');
      return;
    }

    const finalCategory =
      categorySelect === CUSTOM_CATEGORY_VALUE
        ? customCategory.trim()
        : categorySelect.trim();

    if (!finalCategory) {
      setErrorMessage('يرجى اختيار القسم أو كتابة اسم القسم المخصص.');
      return;
    }

    const previousImageUrl = initialItem?.image_url ?? null;
    let uploadedNewImageUrl: string | null = null;
    let finalImageUrl: string | null = existingImageUrl;

    try {
      if (selectedFile) {
        setSubmitStage('uploading');
        uploadedNewImageUrl = await uploadMenuImage(selectedFile);
        finalImageUrl = uploadedNewImageUrl;
      }

      setSubmitStage('saving');

      const payload: MenuItemPayload = {
        name: trimmedName,
        description: description.trim() || null,
        price: Number(parsedPrice.toFixed(2)),
        category: finalCategory,
        image_url: finalImageUrl,
        is_available: mode === 'create' ? true : isAvailable,
      };

      if (mode === 'create') {
        const { data, error } = await client
          .schema(MENU_SCHEMA)
          .from(MENU_TABLE)
          .insert(payload)
          .select('id, name, description, price, category, image_url, is_available')
          .single();

        if (error) {
          if (uploadedNewImageUrl) {
            await removeMenuImageBestEffort(uploadedNewImageUrl);
          }
          throw new Error(translateSupabaseError(error, 'تعذر حفظ الصنف الجديد.'));
        }

        onSaved(data as MenuItem, 'create', isBestSeller);
      } else if (initialItem) {
        const { data, error } = await client
          .schema(MENU_SCHEMA)
          .from(MENU_TABLE)
          .update(payload)
          .eq('id', initialItem.id)
          .select('id, name, description, price, category, image_url, is_available')
          .single();

        if (error) {
          if (uploadedNewImageUrl) {
            await removeMenuImageBestEffort(uploadedNewImageUrl);
          }
          throw new Error(translateSupabaseError(error, 'تعذر تحديث بيانات الصنف.'));
        }

        if (previousImageUrl && previousImageUrl !== finalImageUrl) {
          void removeMenuImageBestEffort(previousImageUrl);
        }

        onSaved(data as MenuItem, 'edit', isBestSeller);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : translateSupabaseError(err, 'حدث خطأ أثناء حفظ البيانات.'),
      );
    } finally {
      setSubmitStage('idle');
    }
  }

  const displayedImage = previewUrl ?? existingImageUrl;
  const submitLabel =
    submitStage === 'uploading'
      ? 'جاري رفع الصورة...'
      : submitStage === 'saving'
        ? 'جاري حفظ الصنف...'
        : mode === 'create'
          ? 'إضافة الصنف للقائمة'
          : 'حفظ التعديلات';

  const inputBaseClass =
    'min-h-[44px] w-full rounded-xl border border-[#D4AF37]/20 bg-[#0D0D0D] px-3.5 text-sm text-[#F5F5F0] placeholder:text-[#737373] transition-colors focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20 disabled:opacity-55';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="animate-panel-slide-in flex h-full w-full max-w-lg flex-col border-r border-[#D4AF37]/25 bg-[#171717] shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between border-b border-[#D4AF37]/18 px-5 py-4 sm:px-6">
          <div>
            <h2 id="drawer-title" className="font-display text-lg font-bold text-[#F5F5F0]">
              {mode === 'create' ? 'إضافة صنف جديد' : 'تعديل بيانات الصنف'}
            </h2>
            <p className="mt-0.5 text-xs text-[#A3A3A3]">
              {mode === 'create'
                ? 'أدخل تفاصيل الوجبة وارفع الصورة لإضافتها فوراً إلى القائمة.'
                : 'حدّث الاسم أو السعر أو الوصف أو استبدل صورة الصنف.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/15 bg-[#0D0D0D] text-[#A3A3A3] transition-colors hover:border-[#D4AF37]/40 hover:text-[#F5F5F0] disabled:opacity-50 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable form body */}
        <form
          id="menu-item-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5"
          noValidate
        >
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-sm text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
          )}

          {/* Image upload with uniform aspect-[4/3] preview */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-[#F5F5F0]">
              صورة الصنف
              <span className="mr-1.5 text-xs font-normal text-[#A3A3A3]">
                (JPG / PNG / WEBP — بحد أقصى 5MB)
              </span>
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
              disabled={isSubmitting}
            />

            {displayedImage ? (
              <div className="overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#0D0D0D]">
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#121210]">
                  <MenuImage
                    src={displayedImage}
                    alt={name || 'معاينة صورة الصنف'}
                    className="h-full w-full rounded-none border-0"
                    iconClassName="h-8 w-8"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D4AF37]/15 px-3.5 py-2.5">
                  <p className="min-w-0 flex-1 truncate text-xs text-[#A3A3A3]">
                    {selectedFile ? selectedFile.name : 'الصورة الحالية للصنف'}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#171717] px-3 py-1.5 text-xs font-semibold text-[#E8C96A] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/10 disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تغيير</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleRemoveImage}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{selectedFile ? 'إلغاء' : 'حذف'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!isSubmitting) fileInputRef.current?.click();
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isSubmitting) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isSubmitting) setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`flex aspect-[4/3] w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 text-center transition-all ${
                  isDragOver
                    ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                    : 'border-[#D4AF37]/25 bg-[#0D0D0D] hover:border-[#D4AF37]/55 hover:bg-[#141310]'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D4AF37]/25 bg-[#171717] text-[#D4AF37]">
                  <ImageIcon className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#F5F5F0]">
                  اضغط لرفع صورة أو اسحبها هنا
                </p>
                <p className="mt-1 text-xs text-[#A3A3A3]">
                  تُرفع تلقائياً إلى حاوية التخزين menu_images
                </p>
              </div>
            )}
          </div>

          {/* Name */}
          <div>
            <label htmlFor="item-name" className="mb-1.5 block text-sm font-semibold text-[#F5F5F0]">
              اسم الصنف <span className="text-[#D4AF37]">*</span>
            </label>
            <input
              id="item-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
              placeholder="مثال: مشاوي مشكلة، شية جمر، عصير مانجو..."
              className={inputBaseClass}
            />
          </div>

          {/* Price + Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="item-price"
                className="mb-1.5 block text-sm font-semibold text-[#F5F5F0]"
              >
                السعر ({getCurrencySymbol(currency)}) <span className="text-[#D4AF37]">*</span>
              </label>
              <input
                id="item-price"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                dir="ltr"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                disabled={isSubmitting}
                placeholder="0.00"
                className={`${inputBaseClass} text-left font-mono tabular-nums`}
              />
            </div>

            <div>
              <label
                htmlFor="item-category"
                className="mb-1.5 block text-sm font-semibold text-[#F5F5F0]"
              >
                القسم <span className="text-[#D4AF37]">*</span>
              </label>
              <select
                id="item-category"
                value={categorySelect}
                onChange={(e) => setCategorySelect(e.target.value)}
                disabled={isSubmitting}
                className={inputBaseClass}
              >
                {availableCategories.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {getCategoryLabel(cat.value)}
                  </option>
                ))}
                <option value={CUSTOM_CATEGORY_VALUE}>قسم مخصص...</option>
              </select>
            </div>
          </div>

          {/* Custom category field */}
          {categorySelect === CUSTOM_CATEGORY_VALUE && (
            <div>
              <label
                htmlFor="item-custom-category"
                className="mb-1.5 block text-sm font-semibold text-[#F5F5F0]"
              >
                اسم القسم المخصص <span className="text-[#D4AF37]">*</span>
              </label>
              <input
                id="item-custom-category"
                type="text"
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                disabled={isSubmitting}
                placeholder="مثال: فطور، مأكولات بحرية، ساندويتشات..."
                className={inputBaseClass}
              />
            </div>
          )}

          {/* Description */}
          <div>
            <label
              htmlFor="item-description"
              className="mb-1.5 block text-sm font-semibold text-[#F5F5F0]"
            >
              الوصف <span className="text-xs font-normal text-[#A3A3A3]">(اختياري)</span>
            </label>
            <textarea
              id="item-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSubmitting}
              placeholder="مكونات الطبق أو طريقة التقديم..."
              className="w-full resize-none rounded-xl border border-[#D4AF37]/20 bg-[#0D0D0D] px-3.5 py-2.5 text-sm leading-relaxed text-[#F5F5F0] placeholder:text-[#737373] transition-colors focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20 disabled:opacity-55"
            />
          </div>

          {/* Best Seller toggle */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#D4AF37]/20 bg-[#0D0D0D] px-4 py-3.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <Star
                className={`mt-0.5 h-4 w-4 shrink-0 transition-colors ${
                  isBestSeller ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-[#A3A3A3]'
                }`}
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[#F5F5F0]">شارة «الأكثر مبيعاً»</p>
                <p className="text-xs text-[#A3A3A3]">
                  تمييز الصنف بعلامة ذهبية داخل لوحة الإدارة.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isBestSeller}
              aria-label="تفعيل شارة الأكثر مبيعاً"
              disabled={isSubmitting}
              onClick={() => setIsBestSeller((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer disabled:opacity-55 ${
                isBestSeller
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/30'
                  : 'border-white/15 bg-white/10'
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                  isBestSeller
                    ? '-translate-x-[3px] bg-[#D4AF37]'
                    : '-translate-x-[23px] bg-[#A3A3A3]'
                }`}
              />
            </button>
          </div>

          {/* Availability toggle in edit mode */}
          {mode === 'edit' && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-[#D4AF37]/18 bg-[#0D0D0D] px-4 py-3.5">
              <div>
                <p className="text-sm font-semibold text-[#F5F5F0]">حالة التوفر في القائمة</p>
                <p className="text-xs text-[#A3A3A3]">
                  أوقف الصنف مؤقتاً دون حذفه من قاعدة البيانات.
                </p>
              </div>
              <AvailabilityToggle
                checked={isAvailable}
                disabled={isSubmitting}
                itemName={name || 'الصنف'}
                onToggle={() => setIsAvailable((prev) => !prev)}
              />
            </div>
          )}
        </form>

        {/* Drawer footer */}
        <div className="flex flex-col-reverse gap-2.5 border-t border-[#D4AF37]/18 bg-[#121212] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#D4AF37]/20 bg-[#171717] px-5 py-2.5 text-sm font-semibold text-[#F5F5F0] transition-colors hover:border-[#D4AF37]/40 hover:bg-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="menu-item-form"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-6 py-2.5 text-sm font-bold text-[#0D0D0D] shadow-[0_0_20px_rgba(212,175,55,0.18)] transition-all hover:bg-[#E8C96A] disabled:cursor-not-allowed disabled:opacity-65 cursor-pointer"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{submitLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
