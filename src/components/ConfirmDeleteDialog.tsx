import { useEffect } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { MenuItem } from '../types/menu';

interface ConfirmDeleteDialogProps {
  item: MenuItem | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteDialog({
  item,
  isDeleting,
  onCancel,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  useEffect(() => {
    if (!item) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isDeleting) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, isDeleting, onCancel]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      onClick={() => {
        if (!isDeleting) onCancel();
      }}
    >
      <div
        className="animate-modal-fade-in w-full max-w-md rounded-2xl border border-[#D4AF37]/25 bg-[#171717] p-6 shadow-2xl shadow-black/70"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-400/25 bg-red-500/10 text-red-400">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="delete-dialog-title" className="font-display text-lg font-bold text-[#F5F5F0]">
              تأكيد حذف الصنف
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A3A3A3]">
              هل أنت متأكد من حذف{' '}
              <span className="font-semibold text-[#F5F5F0]">«{item.name}»</span> نهائياً من قائمة
              الطعام؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-[#D4AF37]/20 bg-[#1F1F1F] px-5 py-2.5 text-sm font-semibold text-[#F5F5F0] transition-colors hover:border-[#D4AF37]/40 hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[40px] cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-400/30 bg-red-500/15 px-5 py-2.5 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/25 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-70 sm:min-h-[40px] cursor-pointer"
          >
            {isDeleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{isDeleting ? 'جاري الحذف...' : 'نعم، احذف الصنف'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
