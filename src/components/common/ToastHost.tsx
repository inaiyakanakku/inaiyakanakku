import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Bell, CheckCircle2, X } from 'lucide-react';
import type { NotificationPayload } from '@/lib/notify';

/**
 * Floating top-center toast notification host listening to `billing:notify` events.
 * Uses a post-commit effect with tracked timer refs so React 19 batched state updates
 * always schedule auto-dismissal reliably (3.5s default, 4.5s–5s errors).
 */
export function GlobalToastHost() {
  const [toasts, setToasts] = useState<NotificationPayload[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const handleNotify = (e: Event) => {
      const customEvent = e as CustomEvent<NotificationPayload>;
      if (!customEvent.detail) return;

      const payload = customEvent.detail;
      const id = payload.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const toastItem: NotificationPayload = { ...payload, id };

      setToasts((prev) => {
        const alreadyVisible = prev.some(
          (t) =>
            t.type === toastItem.type &&
            t.message === toastItem.message &&
            (t.description || '') === (toastItem.description || '')
        );
        if (alreadyVisible) return prev;
        return [...prev, toastItem];
      });
    };

    window.addEventListener('billing:notify', handleNotify);
    return () => window.removeEventListener('billing:notify', handleNotify);
  }, []);

  useEffect(() => {
    const activeIds = new Set<string>();
    for (const t of toasts) {
      if (!t.id) continue;
      activeIds.add(t.id);
      if (timersRef.current.has(t.id)) continue;

      const duration = Math.max(
        1000,
        Number(t.duration ?? (t.type === 'error' || t.type === 'warning' ? 4500 : 3500))
      );
      const toastId = t.id;
      const timer = setTimeout(() => {
        timersRef.current.delete(toastId);
        setToasts((prev) => prev.filter((item) => item.id !== toastId));
      }, duration);
      timersRef.current.set(toastId, timer);
    }

    for (const [id, timer] of timersRef.current.entries()) {
      if (!activeIds.has(id)) {
        clearTimeout(timer);
        timersRef.current.delete(id);
      }
    }
  }, [toasts]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-5 left-1/2 -translate-x-1/2 z-[99999] flex flex-col items-center gap-2 max-w-lg w-full px-4 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const isSuccess = t.type === 'success';
        const isError = t.type === 'error';
        const isWarning = t.type === 'warning';
        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto w-full rounded-2xl p-3.5 sm:px-4 sm:py-3 shadow-2xl border flex items-start gap-3 transition-all animate-in fade-in slide-in-from-top-4 duration-200 backdrop-blur-md ${
              isSuccess
                ? 'bg-emerald-600 dark:bg-emerald-600 border-emerald-500 text-white shadow-emerald-950/25'
                : isError
                ? 'bg-rose-600 dark:bg-rose-600 border-rose-500 text-white shadow-rose-950/25'
                : isWarning
                ? 'bg-amber-600 dark:bg-amber-600 border-amber-500 text-white shadow-amber-950/25'
                : 'bg-card/95 border-border text-foreground'
            }`}
          >
            {isSuccess && <CheckCircle2 className="h-5 w-5 text-white shrink-0 mt-0.5" />}
            {isError && <AlertCircle className="h-5 w-5 text-white shrink-0 mt-0.5" />}
            {isWarning && <AlertTriangle className="h-5 w-5 text-white shrink-0 mt-0.5" />}
            {!isSuccess && !isError && !isWarning && <Bell className="h-5 w-5 text-primary shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0 pr-1">
              <p className="text-sm font-semibold leading-tight">{t.message}</p>
              {t.description && (
                <p
                  className={`text-xs mt-1 leading-normal ${
                    isSuccess || isError || isWarning ? 'text-white/90' : 'text-muted-foreground'
                  }`}
                >
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/20 transition-all cursor-pointer shrink-0"
              title="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
