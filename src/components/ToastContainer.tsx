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
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-md flex-col gap-2.5 pointer-events-none sm:bottom-6 sm:left-6 sm:right-auto sm:mx-0 sm:w-96"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';

        const containerStyle = isSuccess
          ? 'border-[#D4AF37]/45 bg-[#171717]/95 text-[#F5F5F0] shadow-[0_8px_30px_rgba(0,0,0,0.55),0_0_18px_rgba(212,175,55,0.14)]'
          : isError
            ? 'border-red-400/40 bg-[#1B1414]/95 text-red-100 shadow-[0_8px_30px_rgba(0,0,0,0.6)]'
            : 'border-[#D4AF37]/30 bg-[#171717]/95 text-[#F5F5F0] shadow-[0_8px_30px_rgba(0,0,0,0.55)]';

        const iconStyle = isSuccess
          ? 'text-[#D4AF37]'
          : isError
            ? 'text-red-400'
            : 'text-[#E8C96A]';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`animate-toast-enter pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3.5 backdrop-blur-md ${containerStyle}`}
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
              className="shrink-0 rounded-lg p-1 text-[#A3A3A3] transition-colors hover:bg-white/5 hover:text-[#F5F5F0] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
