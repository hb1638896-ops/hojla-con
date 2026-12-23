import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/menu';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 left-4 right-4 z-50 mx-auto flex max-w-md flex-col gap-2 pointer-events-none sm:left-6 sm:right-auto sm:mx-0 sm:w-96"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';

        const containerStyle = isSuccess
          ? 'bg-white border-emerald-200 text-emerald-950'
          : isError
            ? 'bg-white border-red-200 text-red-950'
            : 'bg-white border-zinc-200 text-zinc-900';

        const iconStyle = isSuccess
          ? 'text-emerald-600'
          : isError
            ? 'text-red-600'
            : 'text-[#C78F00]';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`animate-toast-enter pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg shadow-zinc-900/5 ${containerStyle}`}
          >
            {isSuccess ? (
              <CheckCircle2 className={`mt-0.5 h-5 w-5 shrink-0 ${iconStyle}`} aria-hidden="true" />
            ) : isError ? (
              <AlertCircle className={`mt-0.5 h-5 w-5 shrink-0 ${iconStyle}`} aria-hidden="true" />
            ) : (
              <Info className={`mt-0.5 h-5 w-5 shrink-0 ${iconStyle}`} aria-hidden="true" />
            )}
            <p className="flex-1 text-sm font-medium leading-relaxed">{toast.text}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="إغلاق الإشعار"
              className="shrink-0 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
