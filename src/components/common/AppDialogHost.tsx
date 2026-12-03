import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_DIALOG_EVENT, type AppDialogRequest } from '@/lib/appDialog';

/**
 * Global host for custom themed alert, confirm, and prompt dialogs.
 * Replaces native browser alert(), confirm(), and prompt() dialogs product-wide.
 */
export function AppDialogHost() {
  const [queue, setQueue] = useState<AppDialogRequest[]>([]);
  const [promptValue, setPromptValue] = useState('');
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const promptInputRef = useRef<HTMLInputElement>(null);

  const active = queue[0] || null;

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<AppDialogRequest>)?.detail;
      if (!detail || !detail.id) return;
      setQueue((prev) => [...prev, detail]);
    };
    window.addEventListener(APP_DIALOG_EVENT, handler);
    return () => window.removeEventListener(APP_DIALOG_EVENT, handler);
  }, []);

  useEffect(() => {
    if (active?.kind === 'prompt') {
      setPromptValue(active.defaultValue || '');
    }
  }, [active?.id, active?.kind, active?.defaultValue]);

  const finish = (result: any) => {
    if (!active) return;
    const current = active;
    setQueue((prev) => prev.slice(1));
    current.resolve(result);
  };

  if (!active) return null;

  const isAlert = active.kind === 'alert';
  const isPrompt = active.kind === 'prompt';
  const isConfirm = active.kind === 'confirm';

  const variantIcon =
    active.variant === 'error' || (isConfirm && active.destructive) ? (
      <div className="w-8 h-8 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
        <AlertCircle className="h-4.5 w-4.5" />
      </div>
    ) : active.variant === 'warning' ? (
      <div className="w-8 h-8 rounded-full bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
        <AlertTriangle className="h-4.5 w-4.5" />
      </div>
    ) : active.variant === 'success' ? (
      <div className="w-8 h-8 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
        <CheckCircle2 className="h-4.5 w-4.5" />
      </div>
    ) : (
      <div className="w-8 h-8 rounded-full bg-primary/12 text-primary flex items-center justify-center shrink-0">
        <Info className="h-4.5 w-4.5" />
      </div>
    );

  const handleCancel = () => {
    if (isPrompt) finish(null);
    else if (isConfirm) finish(false);
    else finish(undefined);
  };

  const handleAccept = () => {
    if (isPrompt) finish(promptValue.trim() ? promptValue : null);
    else if (isConfirm) finish(true);
    else finish(undefined);
  };

  return (
    <Dialog
      open={true}
      onOpenChange={(open) => {
        if (!open) handleCancel();
      }}
    >
      <DialogContent
        role="alertdialog"
        size="sm"
        showClose={false}
        style={{ zIndex: 99990 }}
        title={
          <div className="flex items-center gap-2.5">
            {variantIcon}
            <span>{active.title}</span>
          </div>
        }
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          if (isPrompt) promptInputRef.current?.focus();
          else if (isAlert) confirmBtnRef.current?.focus();
          else cancelBtnRef.current?.focus();
        }}
      >
        {active.message && (
          <p className="text-[13px] leading-relaxed text-muted-foreground pl-10.5 -mt-1">
            {active.message}
          </p>
        )}

        {isPrompt && (
          <div className="pt-1">
            <Input
              ref={promptInputRef}
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              placeholder={active.placeholder}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAccept();
                }
              }}
              className="h-9 text-xs"
            />
          </div>
        )}

        <DialogFooter>
          {!isAlert && (
            <Button ref={cancelBtnRef} type="button" variant="outline" size="sm" onClick={handleCancel}>
              {active.cancelLabel || 'Cancel'}
            </Button>
          )}
          <Button
            ref={confirmBtnRef}
            type="button"
            size="sm"
            variant={active.destructive ? 'destructive' : 'primary'}
            onClick={handleAccept}
          >
            {active.confirmLabel || (isAlert ? 'OK' : 'Confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
