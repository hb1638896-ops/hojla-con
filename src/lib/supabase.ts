import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * إعدادات الاتصال بـ Supabase
 * يمكنك وضع القيم في متغيرات البيئة (VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY)
 * أو استبدال القيم الافتراضية مباشرة أدناه.
 */
const DEFAULT_SUPABASE_URL = 'PASTE_SUPABASE_URL_HERE';
const DEFAULT_SUPABASE_ANON_KEY = 'PASTE_SUPABASE_ANON_KEY_HERE';

export const MENU_TABLE = 'menu_items';
export const MENU_IMAGES_BUCKET = 'menu_images';

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const envAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const SUPABASE_URL = envUrl || DEFAULT_SUPABASE_URL;
export const SUPABASE_ANON_KEY = envAnonKey || DEFAULT_SUPABASE_ANON_KEY;

function isValidHttpUrl(value: string): boolean {
  if (!value || value.includes('PASTE_SUPABASE_URL_HERE')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidAnonKey(value: string): boolean {
  return Boolean(value && !value.includes('PASTE_SUPABASE_ANON_KEY_HERE') && value.length >= 20);
}

export const isSupabaseConfigured =
  isValidHttpUrl(SUPABASE_URL) && isValidAnonKey(SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('blob:')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    return 'صيغة الصورة غير مدعومة. يرجى اختيار صورة بصيغة JPG أو PNG أو WEBP.';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'حجم الصورة يتجاوز الحد المسموح به (5 ميجابايت). يرجى اختيار صورة أصغر.';
  }
  return null;
}

function generateSafeFilename(file: File): string {
  const ext = MIME_TO_EXT[file.type] ?? 'jpg';
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `item-${Date.now()}-${randomPart}.${ext}`;
}

export async function uploadMenuImage(file: File): Promise<string> {
  if (!supabase) {
    throw new Error('لم يتم إعداد الاتصال بـ Supabase بعد.');
  }

  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const filePath = generateSafeFilename(file);

  const { error: uploadError } = await supabase.storage
    .from(MENU_IMAGES_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(translateSupabaseError(uploadError, 'تعذر رفع الصورة إلى وحدة التخزين.'));
  }

  const { data } = supabase.storage.from(MENU_IMAGES_BUCKET).getPublicUrl(filePath);
  if (!data?.publicUrl || !isSafeImageUrl(data.publicUrl)) {
    throw new Error('تم رفع الصورة ولكن تعذر الحصول على الرابط العام.');
  }

  return data.publicUrl;
}

function extractBucketFilePath(publicUrl: string): string | null {
  if (!isValidHttpUrl(SUPABASE_URL)) return null;
  const marker = `/storage/v1/object/public/${MENU_IMAGES_BUCKET}/`;
  try {
    const parsedUrl = new URL(publicUrl);
    const parsedBase = new URL(SUPABASE_URL);
    if (parsedUrl.origin !== parsedBase.origin) return null;
    const idx = parsedUrl.pathname.indexOf(marker);
    if (idx === -1) return null;
    const rawPath = decodeURIComponent(parsedUrl.pathname.slice(idx + marker.length));
    if (!rawPath || rawPath.includes('..') || rawPath.startsWith('/')) return null;
    return rawPath;
  } catch {
    return null;
  }
}

export async function removeMenuImageBestEffort(publicUrl: string | null | undefined): Promise<void> {
  if (!supabase || !publicUrl) return;
  const filePath = extractBucketFilePath(publicUrl);
  if (!filePath) return;
  try {
    await supabase.storage.from(MENU_IMAGES_BUCKET).remove([filePath]);
  } catch {
    // حذف الصورة القديمة اختياري ولا يجب أن يعطل العملية الأساسية
  }
}

export function translateSupabaseError(error: unknown, fallback: string): string {
  const rawMessage =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: unknown }).message)
      : '';
  const msg = rawMessage.toLowerCase();

  if (msg.includes('invalid login credentials')) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (msg.includes('email not confirmed')) {
    return 'يرجى تأكيد البريد الإلكتروني أولاً قبل تسجيل الدخول.';
  }
  if (msg.includes('too many requests') || msg.includes('rate limit')) {
    return 'محاولات كثيرة متتالية. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
  }
  if (msg.includes('bucket not found')) {
    return `لم يتم العثور على مساحة التخزين "${MENU_IMAGES_BUCKET}". تأكد من إنشائها كمساحة عامة في Supabase.`;
  }
  if (msg.includes('row-level security') || msg.includes('permission denied') || msg.includes('new row violates')) {
    return 'ليست لديك صلاحية لتنفيذ هذه العملية. تحقق من سياسات الأمان (RLS) في Supabase.';
  }
  if (msg.includes('relation') && msg.includes('does not exist')) {
    return `لم يتم العثور على جدول "${MENU_TABLE}". يرجى إنشاؤه باستخدام كود SQL المرفق.`;
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ورابط مشروع Supabase.';
  }
  if (rawMessage) {
    return `${fallback} (${rawMessage})`;
  }
  return fallback;
}
