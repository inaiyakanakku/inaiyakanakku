export type AppDialogKind = 'alert' | 'confirm' | 'prompt';
export type AppDialogVariant = 'info' | 'warning' | 'error' | 'success';

export interface AppDialogRequest {
  id: string;
  kind: AppDialogKind;
  title: string;
  message: string;
  variant?: AppDialogVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  defaultValue?: string;
  placeholder?: string;
  resolve: (value: any) => void;
}

export const APP_DIALOG_EVENT = 'billing:dialog';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export interface AlertOptions {
  title?: string;
  message: string;
  buttonLabel?: string;
  variant?: AppDialogVariant;
}

export interface PromptOptions {
  title?: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

function dispatchDialog<T>(request: Omit<AppDialogRequest, 'id' | 'resolve'>): Promise<T> {
  if (typeof window === 'undefined') {
    return Promise.resolve(
      request.kind === 'confirm' ? false : request.kind === 'prompt' ? null : undefined
    ) as Promise<T>;
  }

  return new Promise<T>((resolve) => {
    const id = `dlg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const detail: AppDialogRequest = {
      ...request,
      id,
      resolve,
    };
    window.dispatchEvent(new CustomEvent(APP_DIALOG_EVENT, { detail }));
  });
}

export function appAlert(optionsOrMessage: AlertOptions | string): Promise<void> {
  const opts: AlertOptions =
    typeof optionsOrMessage === 'string' ? { message: optionsOrMessage } : optionsOrMessage;

  return dispatchDialog<void>({
    kind: 'alert',
    title: opts.title || 'Notice',
    message: opts.message,
    variant: opts.variant || 'info',
    confirmLabel: opts.buttonLabel || 'OK',
  });
}

export function appConfirm(optionsOrMessage: ConfirmOptions | string): Promise<boolean> {
  const opts: ConfirmOptions =
    typeof optionsOrMessage === 'string' ? { message: optionsOrMessage } : optionsOrMessage;

  const isDestructive =
    opts.destructive !== undefined
      ? opts.destructive
      : /delete|remove|void|revoke|reset|archive|leave|discard/i.test(opts.message);

  return dispatchDialog<boolean>({
    kind: 'confirm',
    title: opts.title || 'Please Confirm',
    message: opts.message,
    confirmLabel: opts.confirmLabel || (isDestructive ? 'Confirm' : 'Continue'),
    cancelLabel: opts.cancelLabel || 'Cancel',
    destructive: isDestructive,
  });
}

export function appPrompt(options: PromptOptions): Promise<string | null> {
  return dispatchDialog<string | null>({
    kind: 'prompt',
    title: options.title || 'Enter Value',
    message: options.message || '',
    defaultValue: options.defaultValue ?? '',
    placeholder: options.placeholder || '',
    confirmLabel: options.confirmLabel || 'Save',
    cancelLabel: options.cancelLabel || 'Cancel',
    destructive: false,
  });
}
