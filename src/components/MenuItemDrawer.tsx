import { useState, useEffect, useRef, type FormEvent, type DragEvent, type ChangeEvent } from 'react';
import { X, Upload, Loader2, AlertCircle, Trash2, Image as ImageIcon } from 'lucide-react';
import type { CurrencyCode, MenuItem, MenuItemPayload } from '../types/menu';
import {
  CATEGORY_PRESETS,
  CUSTOM_CATEGORY_VALUE,
  getCategoryLabel,
  getCurrencySymbol,
  isPresetCategory,
} from '../lib/categories';
import {
  MENU_TABLE,
  removeMenuImageBestEffort,
  supabase,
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
  existingCategories: string[];
  currency: CurrencyCode;
  onClose: () => void;
  onSaved: (item: MenuItem, mode: 'create' | 'edit') => void;
}

type SubmitStage = 'idle' | 'uploading' | 'saving';

export function MenuItemDrawer({
  open,
  mode,
  initialItem,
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

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [submitStage, setSubmitStage] = useState<SubmitStage>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const isSubmitting = submitStage !== 'idle';

  // Combine standard presets with any custom categories already in the database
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
      setExistingImageUrl(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, initialItem]);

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

    if (!supabase) {
      setErrorMessage('لم يتم إعداد الاتصال بـ Supabase بعد.');
      return;
    }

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
      setErrorMessage('يرجى اختيار التصنيف أو كتابة اسم التصنيف المخصص.');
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
        const { data, error } = await supabase
          .from(MENU_TABLE)
          .insert(payload)
          .select()
          .single();

        if (error) {
          if (uploadedNewImageUrl) {
            await removeMenuImageBestEffort(uploadedNewImageUrl);
          }
          throw new Error(translateSupabaseError(error, 'تعذر حفظ الصنف الجديد.'));
        }

        onSaved(data as MenuItem, 'create');
      } else if (initialItem) {
        const { data, error } = await supabase
          .from(MENU_TABLE)
          .update(payload)
          .eq('id', initialItem.id)
          .select()
          .single();

        if (error) {
          if (uploadedNewImageUrl) {
            await removeMenuImageBestEffort(uploadedNewImageUrl);
          }
          throw new Error(translateSupabaseError(error, 'تعذر تحديث بيانات الصنف.'));
        }

        // Remove old image from storage only after the database update succeeds
        if (previousImageUrl && previousImageUrl !== finalImageUrl) {
          void removeMenuImageBestEffort(previousImageUrl);
        }

        onSaved(data as MenuItem, 'edit');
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
          ? 'إضافة الصنف إلى القائمة'
          : 'حفظ التعديلات';

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-zinc-950/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="animate-panel-slide-in flex h-full w-full max-w-lg flex-col bg-white shadow-2xl border-r border-zinc-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 sm:px-6">
          <div>
            <h2 id="drawer-title" className="font-display text-lg font-bold text-zinc-900">
              {mode === 'create' ? 'إضافة صنف جديد' : 'تعديل بيانات الصنف'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {mode === 'create'
                ? 'أضف تفاصيل الوجبة والصورة ليظهر الصنف متاحاً مباشرة في القائمة.'
                : 'حدّث الاسم أو السعر أو التصنيف أو استبدل صورة الصنف.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 cursor-pointer"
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
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
          )}

          {/* Image upload */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-zinc-800">
              صورة الصنف
              <span className="mr-1.5 text-xs font-normal text-zinc-500">
                (JPG أو PNG أو WEBP، بحد أقصى 5MB)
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
              <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 sm:flex-row sm:items-center">
                <MenuImage
                  src={displayedImage}
                  alt={name || 'معاينة صورة الصنف'}
                  className="h-28 w-full rounded-lg sm:h-24 sm:w-28"
                  iconClassName="h-7 w-7"
                />
                <div className="flex flex-1 flex-col gap-2 min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-700">
                    {selectedFile ? selectedFile.name : 'الصورة الحالية للصنف'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تغيير الصورة</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleRemoveImage}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{selectedFile ? 'إلغاء الصورة الجديدة' : 'إزالة الصورة'}</span>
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
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                  isDragOver
                    ? 'border-[#C78F00] bg-[#FFF8DF]'
                    : 'border-zinc-300 bg-zinc-50/60 hover:border-zinc-400 hover:bg-zinc-50'
                }`}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600">
                  <ImageIcon className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-zinc-800">
                  اضغط لاختيار صورة أو اسحبها إلى هنا
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  سيتم رفع الصورة تلقائياً إلى مساحة التخزين menu_images
                </p>
              </div>
            )}
          </div>

          {/* Name */}
          <div>
            <label htmlFor="item-name" className="mb-1.5 block text-sm font-semibold text-zinc-800">
              اسم الصنف <span className="text-red-600">*</span>
            </label>
            <input
              id="item-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
              placeholder="مثال: مشاوي مشكلة، عصير مانجو طازج..."
              className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#F2B200]/40 disabled:bg-zinc-50"
            />
          </div>

          {/* Price + Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="item-price"
                className="mb-1.5 block text-sm font-semibold text-zinc-800"
              >
                السعر ({getCurrencySymbol(currency)}) <span className="text-red-600">*</span>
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
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-left font-mono text-sm tabular-nums text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#F2B200]/40 disabled:bg-zinc-50"
              />
            </div>

            <div>
              <label
                htmlFor="item-category"
                className="mb-1.5 block text-sm font-semibold text-zinc-800"
              >
                التصنيف <span className="text-red-600">*</span>
              </label>
              <select
                id="item-category"
                value={categorySelect}
                onChange={(e) => setCategorySelect(e.target.value)}
                disabled={isSubmitting}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-900 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#F2B200]/40 disabled:bg-zinc-50"
              >
                {availableCategories.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {getCategoryLabel(cat.value)}
                  </option>
                ))}
                <option value={CUSTOM_CATEGORY_VALUE}>تصنيف مخصص...</option>
              </select>
            </div>
          </div>

          {/* Custom category field */}
          {categorySelect === CUSTOM_CATEGORY_VALUE && (
            <div>
              <label
                htmlFor="item-custom-category"
                className="mb-1.5 block text-sm font-semibold text-zinc-800"
              >
                اسم التصنيف المخصص <span className="text-red-600">*</span>
              </label>
              <input
                id="item-custom-category"
                type="text"
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                disabled={isSubmitting}
                placeholder="مثال: فطور، مأكولات بحرية، ساندويتشات..."
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#F2B200]/40 disabled:bg-zinc-50"
              />
            </div>
          )}

          {/* Description */}
          <div>
            <label
              htmlFor="item-description"
              className="mb-1.5 block text-sm font-semibold text-zinc-800"
            >
              الوصف <span className="text-xs font-normal text-zinc-500">(اختياري)</span>
            </label>
            <textarea
              id="item-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSubmitting}
              placeholder="وصف مختصر لمكونات الطبق أو طريقة التقديم..."
              className="w-full resize-none rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#F2B200]/40 disabled:bg-zinc-50"
            />
          </div>

          {/* Availability toggle in edit mode */}
          {mode === 'edit' && (
            <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-zinc-800">حالة التوفر في القائمة</p>
                <p className="text-xs text-zinc-500">
                  يمكنك إخفاء الصنف مؤقتاً دون حذفه من قاعدة البيانات.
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
        <div className="flex flex-col-reverse gap-2.5 border-t border-zinc-200 bg-[#FAFAF8] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="menu-item-form"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F2B200] px-6 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#DFA200] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{submitLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
