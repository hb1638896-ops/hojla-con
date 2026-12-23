import { useState, useCallback } from 'react';
import { Dashboard } from './components/Dashboard';
import { ToastContainer } from './components/ToastContainer';
import type { ToastMessage, ToastType } from './types/menu';

export default function App() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastType, text: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, type === 'error' ? 6000 : 3800);
    },
    [dismissToast],
  );

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <Dashboard onNotify={notify} />
    </>
  );
}
