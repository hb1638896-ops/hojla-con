import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * إعدادات الاتصال الموحّدة بـ Supabase (عميل واحد فقط على مستوى التطبيق)
 * لا تُستخدم متغيرات البيئة القديمة أو جلسات Auth مخزنة لتجنب استبدال apikey أو Authorization.
 */
export const SUPABASE_URL = 'https://usplhescvrramdcivybo.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzcGxoZXNjdnJyYW1kY2l2eWJvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwNDg0NTUsImV4cCI6MjExMzYyNDQ1NX0.ab0GrTO84JoBrjP0XajXE0xIGyZxjm1ZIoj4PPlnYjE';

const RUNTIME_ANON_KEY_STORAGE_KEY = 'hat_supabase_anon_key_override';

export const MENU_SCHEMA = 'public';
export const MENU_TABLE = 'menu_items';
export const MENU_IMAGES_BUCKET = 'menu_images';

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function extractProjectRef(url: string): string {
  try {
    const hostname = new URL(url).hostname;
    const ref = hostname.split('.')[0];
    return ref || hostname;
  } catch {
    return 'unknown';
  }
}

export const ACTIVE_PROJECT_REF = extractProjectRef(SUPABASE_URL);

function readRuntimeAnonKeyOverride(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RUNTIME_ANON_KEY_STORAGE_KEY)?.trim() ?? '';
    if (raw.length >= 20) return raw;
    return null;
  } catch {
    return null;
  }
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidAnonKey(value: string): boolean {
  return Boolean(value && value.trim().length >= 20);
}

let activeAnonKey: string = readRuntimeAnonKeyOverride() ?? DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured =
  isValidHttpUrl(SUPABASE_URL) && isValidAnonKey(activeAnonKey);

function buildSingleClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    db: {
      schema: MENU_SCHEMA,
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
    },
  });
}

// مثيل واحد فقط من Supabase Client
let clientInstance: SupabaseClient = buildSingleClient(SUPABASE_URL, activeAnonKey);

export function getSupabaseClient(): SupabaseClient {
  return clientInstance;
}

export function hasRuntimeAnonKeyOverride(): boolean {
  return readRuntimeAnonKeyOverride() !== null;
}

export function setRuntimeAnonKeyOverride(newKey: string): void {
  const trimmed = newKey.trim();
  if (!isValidAnonKey(trimmed)) {
    throw new Error('صيغة المفتاح غير صالحة. تأكد من لصق مفتاح Anon الكامل.');
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(RUNTIME_ANON_KEY_STORAGE_KEY, trimmed);
  }
  activeAnonKey = trimmed;
  clientInstance = buildSingleClient(SUPABASE_URL, activeAnonKey);
}

export function clearRuntimeAnonKeyOverride(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(RUNTIME_ANON_KEY_STORAGE_KEY);
  }
  activeAnonKey = DEFAULT_SUPABASE_ANON_KEY;
  clientInstance = buildSingleClient(SUPABASE_URL, activeAnonKey);
}

export interface ConnectionTestResult {
  ok: boolean;
  status: number;
  projectRef: string;
  message: string;
  code?: string;
}

export async function testMenuItemsConnection(
  candidateKey?: string,
): Promise<ConnectionTestResult> {
  const keyToTest = candidateKey?.trim() || activeAnonKey;
  if (!isValidAnonKey(keyToTest)) {
    return {
      ok: false,
      status: 0,
      projectRef: ACTIVE_PROJECT_REF,
      message: 'صيغة المفتاح غير صالحة. يرجى لصق مفتاح Anon الكامل.',
    };
  }

  try {
    const endpoint = `${SUPABASE_URL}/rest/v1/${MENU_TABLE}?select=id,name,price,category,image_url,is_available&limit=1`;
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: keyToTest,
        Authorization: `Bearer ${keyToTest}`,
        'Accept-Profile': MENU_SCHEMA,
      },
    });

    if (response.ok) {
      return {
        ok: true,
        status: response.status,
        projectRef: ACTIVE_PROJECT_REF,
        message: 'تم الاتصال بنجاح بجدول menu_items.',
      };
    }

    let bodyMessage = '';
    let bodyCode = '';
    try {
      const json = (await response.json()) as { message?: string; code?: string };
      bodyMessage = json?.message ?? '';
      bodyCode = json?.code ?? '';
    } catch {
      // Ignore non-JSON error bodies
    }

    const details = extractSupabaseErrorDetails(
      { status: response.status, code: bodyCode, message: bodyMessage },
      'فشل اختبار الاتصال بجدول menu_items.',
    );

    return {
      ok: false,
      status: response.status,
      code: details.code ?? undefined,
      projectRef: ACTIVE_PROJECT_REF,
      message: details.message,
    };
  } catch (err) {
    const details = extractSupabaseErrorDetails(err, 'تعذر الوصول إلى خادم Supabase.');
    return {
      ok: false,
      status: 0,
      projectRef: ACTIVE_PROJECT_REF,
      message: details.message,
    };
  }
}

export interface SupabaseErrorDetails {
  message: string;
  httpStatus: number | null;
  code: string | null;
  projectRef: string;
  isInvalidApiKey: boolean;
}

export function extractSupabaseErrorDetails(
  error: unknown,
  fallback: string,
): SupabaseErrorDetails {
  const errObj =
    typeof error === 'object' && error !== null
      ? (error as { message?: unknown; code?: unknown; status?: unknown; statusCode?: unknown; details?: unknown; hint?: unknown })
      : {};

  const rawMessage = errObj.message ? String(errObj.message) : '';
  const rawCode = errObj.code ? String(errObj.code) : null;
  const rawStatus =
    typeof errObj.status === 'number'
      ? errObj.status
      : typeof errObj.statusCode === 'number'
        ? errObj.statusCode
        : typeof errObj.statusCode === 'string' && /^\d{3}$/.test(errObj.statusCode)
          ? Number(errObj.statusCode)
          : null;

  const msg = rawMessage.toLowerCase();
  const isInvalidApiKey =
    rawStatus === 401 ||
    msg.includes('invalid api key') ||
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    rawCode === 'PGRST301';

  const inferredStatus =
    rawStatus ??
    (isInvalidApiKey ? 401 : rawCode === '42501' ? 403 : rawCode === 'PGRST205' ? 404 : null);

  if (isInvalidApiKey) {
    return {
      message: `مفتاح API غير صالح أو مرفوض من الخادم (Invalid API key). تأكد من مطابقة مفتاح Anon للمشروع ${ACTIVE_PROJECT_REF}.`,
      httpStatus: inferredStatus ?? 401,
      code: rawCode,
      projectRef: ACTIVE_PROJECT_REF,
      isInvalidApiKey: true,
    };
  }

  if (
    rawCode === '42501' ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('new row violates')
  ) {
    return {
      message:
        'رفضت سياسات الأمان (RLS - 42501) تنفيذ العملية. اسمح بدور anon في سياسات public.menu_items و storage.objects في Supabase.',
      httpStatus: inferredStatus ?? 403,
      code: rawCode ?? '42501',
      projectRef: ACTIVE_PROJECT_REF,
      isInvalidApiKey: false,
    };
  }

  if (
    rawCode === 'PGRST205' ||
    rawCode === 'PGRST204' ||
    msg.includes('schema cache') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  ) {
    return {
      message: `تعذر العثور على الجدول أو أحد الأعمدة المطلوبة في مخطط public.${MENU_TABLE} (Schema Cache). تأكد من وجود الأعمدة: id, name, price, category, image_url, is_available.`,
      httpStatus: inferredStatus ?? 404,
      code: rawCode ?? 'PGRST205',
      projectRef: ACTIVE_PROJECT_REF,
      isInvalidApiKey: false,
    };
  }

  if (msg.includes('bucket not found')) {
    return {
      message: `لم يتم العثور على مساحة التخزين "${MENU_IMAGES_BUCKET}". تأكد من إنشائها كمساحة عامة في Supabase.`,
      httpStatus: inferredStatus ?? 404,
      code: rawCode,
      projectRef: ACTIVE_PROJECT_REF,
      isInvalidApiKey: false,
    };
  }

  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return {
      message: 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ورابط مشروع Supabase.',
      httpStatus: inferredStatus,
      code: rawCode,
      projectRef: ACTIVE_PROJECT_REF,
      isInvalidApiKey: false,
    };
  }

  return {
    message: rawMessage ? `${fallback} (${rawMessage})` : fallback,
    httpStatus: inferredStatus,
    code: rawCode,
    projectRef: ACTIVE_PROJECT_REF,
    isInvalidApiKey: false,
  };
}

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
  const client = getSupabaseClient();
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const filePath = generateSafeFilename(file);

  const { error: uploadError } = await client.storage
    .from(MENU_IMAGES_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(translateSupabaseError(uploadError, 'تعذر رفع الصورة إلى وحدة التخزين.'));
  }

  const { data } = client.storage.from(MENU_IMAGES_BUCKET).getPublicUrl(filePath);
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
  if (!publicUrl) return;
  const filePath = extractBucketFilePath(publicUrl);
  if (!filePath) return;
  try {
    await getSupabaseClient().storage.from(MENU_IMAGES_BUCKET).remove([filePath]);
  } catch {
    // حذف الصورة القديمة اختياري ولا يجب أن يعطل العملية الأساسية
  }
}

export function translateSupabaseError(error: unknown, fallback: string): string {
  return extractSupabaseErrorDetails(error, fallback).message;
}
