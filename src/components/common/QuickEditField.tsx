import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DatePicker } from '@/components/ui/date-picker';
import { formatAppDate } from '@/lib/dateTimeFormat';
import {
  validateEmailValue,
  validateIsoDateValue,
  validateNumberValue,
  validatePhoneValue,
  validateUrlValue,
} from '@/lib/fieldValidation';

export interface QuickEditOption {
  value: string;
  label: string;
}

export interface QuickEditFieldProps {
  label?: string;
  value: string | number | null | undefined;
  displayValue?: React.ReactNode;
  emptyText?: string;
  type?: 'text' | 'number' | 'select' | 'date' | 'textarea' | 'email' | 'tel' | 'url';
  options?: QuickEditOption[];
  min?: number;
  max?: number;
  step?: string;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  displayClassName?: string;
  inputClassName?: string;
  validate?: (nextValue: string) => string | null;
  onSave: (nextValue: string) => Promise<void> | void;
}

function normalizeDraft(value: string | number | null | undefined, type: QuickEditFieldProps['type']): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  if (type === 'date') {
    const formatted = formatAppDate(raw, 'YYYY-MM-DD');
    if (formatted) return formatted;
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : raw;
  }
  return raw;
}

/**
 * Inline click-to-edit control for Record Details views across all modules.
 * Supports single-field PATCH persistence without opening the full-page editor.
 */
export function QuickEditField({
  label,
  value,
  displayValue,
  emptyText = '—',
  type = 'text',
  options = [],
  min,
  max,
  step,
  placeholder,
  clearable = true,
  disabled = false,
  className = '',
  displayClassName = '',
  inputClassName = '',
  validate,
  onSave,
}: QuickEditFieldProps) {
  const initialDraft = normalizeDraft(value, type);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(normalizeDraft(value, type));
      setError(null);
    }
  }, [value, type, editing]);

  useEffect(() => {
    if (editing && type !== 'date') {
      const el = inputRef.current;
      if (el) {
        el.focus();
        if (el instanceof HTMLInputElement && (type === 'text' || type === 'email' || type === 'tel' || type === 'url')) {
          const len = el.value.length;
          try {
            el.setSelectionRange(len, len);
          } catch {
            // Some input types do not support selection range.
          }
        }
      }
    }
  }, [editing, type]);

  const startEdit = () => {
    if (disabled || saving) return;
    setDraft(normalizeDraft(value, type));
    setError(null);
    setEditing(true);
  };

  const cancelEdit = () => {
    if (saving) return;
    setDraft(normalizeDraft(value, type));
    setError(null);
    setEditing(false);
  };

  const commitEdit = async (nextOverride?: string) => {
    if (saving) return;
    const rawCandidate = nextOverride !== undefined ? nextOverride : draft;
    const candidate =
      type === 'email' || type === 'tel' || type === 'url'
        ? rawCandidate.trim()
        : rawCandidate;
    const baseline = normalizeDraft(value, type);

    if (candidate === baseline) {
      setEditing(false);
      setError(null);
      return;
    }

    let builtInError: string | null = null;
    if (type === 'email') {
      builtInError = validateEmailValue(candidate);
    } else if (type === 'tel') {
      builtInError = validatePhoneValue(candidate);
    } else if (type === 'url') {
      builtInError = validateUrlValue(candidate);
    } else if (type === 'date') {
      builtInError = validateIsoDateValue(candidate, { label: label || 'Date' });
    } else if (type === 'number') {
      builtInError = validateNumberValue(candidate, { min, max, label: label || 'Value' });
    }
    if (builtInError) {
      setError(builtInError);
      return;
    }

    if (validate) {
      const validationMsg = validate(candidate);
      if (validationMsg) {
        setError(validationMsg);
        return;
      }
    }

    try {
      setSaving(true);
      setError(null);
      await onSave(candidate);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save change');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
      return;
    }
    if (type === 'textarea') {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void commitEdit();
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      void commitEdit();
    }
  };

  if (!editing) {
    const hasContent =
      displayValue !== undefined
        ? displayValue !== null && displayValue !== ''
        : initialDraft !== '';

    if (disabled) {
      return (
        <div className={`inline-flex items-center gap-1.5 ${className}`}>
          <span className={displayClassName}>
            {hasContent ? (displayValue ?? initialDraft) : (
              <span className="text-muted-foreground/70">{emptyText}</span>
            )}
          </span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={startEdit}
        aria-label={`Quick edit ${label || 'field'}`}
        title={`Click to edit ${label || 'value'}`}
        className={`quick-edit-trigger group/quick inline-flex max-w-full items-center gap-1.5 rounded-[7px] px-1.5 py-0.5 -mx-1.5 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${className}`}
      >
        <span className={`min-w-0 break-words ${displayClassName}`}>
          {hasContent ? (displayValue ?? initialDraft) : (
            <span className="text-muted-foreground/75 italic">{emptyText}</span>
          )}
        </span>
        <Pencil
          className="quick-edit-pencil h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/quick:opacity-100 group-focus-visible/quick:opacity-100 group-hover/quick-row:opacity-100"
          aria-hidden="true"
        />
      </button>
    );
  }

  return (
    <div className={`flex w-full min-w-0 flex-1 flex-col gap-1 ${className}`}>
      <div className={`flex w-full min-w-0 ${type === 'textarea' ? 'items-start' : 'items-center'} gap-1.5`}>
        {type === 'select' ? (
          <select
            ref={(el) => { inputRef.current = el; }}
            aria-label={label || 'Edit selection'}
            value={draft}
            disabled={saving}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            className={`h-8 w-full flex-1 min-w-[140px] rounded-[8px] border border-input bg-card px-2.5 text-xs font-medium text-foreground shadow-2xs outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 ${inputClassName}`}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : type === 'date' ? (
          <DatePicker
            aria-label={label || 'Edit date'}
            value={draft}
            onChange={(nextIso) => setDraft(nextIso)}
            size="sm"
            clearable={clearable}
            disabled={saving}
            className={`w-full flex-1 min-w-[155px] ${inputClassName}`}
          />
        ) : type === 'textarea' ? (
          <Textarea
            ref={(el) => { inputRef.current = el; }}
            aria-label={label || 'Edit text'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            rows={2}
            disabled={saving}
            className={`w-full flex-1 min-w-[180px] text-xs ${inputClassName}`}
          />
        ) : (
          <Input
            ref={(el) => { inputRef.current = el; }}
            aria-label={label || 'Edit value'}
            type={type}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            min={min}
            max={max}
            step={step}
            placeholder={placeholder}
            size="sm"
            disabled={saving}
            className={`w-full flex-1 min-w-[140px] ${inputClassName}`}
          />
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void commitEdit()}
            disabled={saving}
            aria-label={`Save ${label || 'field'}`}
            title="Save"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={cancelEdit}
            disabled={saving}
            aria-label={`Cancel ${label || 'field'}`}
            title="Cancel (Esc)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <p className="text-[11px] font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export default QuickEditField;
