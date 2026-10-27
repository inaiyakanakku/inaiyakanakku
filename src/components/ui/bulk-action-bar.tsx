import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BulkActionBarProps {
  selectedCount: number;
  entityLabel?: string;
  onClearSelection: () => void;
  children: React.ReactNode;
  className?: string;
}

export function BulkActionBar({
  selectedCount,
  entityLabel = 'items',
  onClearSelection,
  children,
  className,
}: BulkActionBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div
      className={cn(
        "fixed bottom-6 left-1/2 -translate-x-1/2 z-50",
        "bg-slate-900 text-white dark:bg-card dark:text-foreground",
        "border border-slate-800 dark:border-border",
        "rounded-2xl shadow-2xl px-4 sm:px-5 py-2.5",
        "flex flex-wrap items-center gap-3 sm:gap-4",
        "animate-in slide-in-from-bottom-5 duration-200 max-w-[95vw]",
        className
      )}
    >
      <div className="flex items-center gap-2 pr-3 border-r border-slate-700 dark:border-border">
        <span className="h-6 min-w-6 px-1.5 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold font-mono">
          {selectedCount}
        </span>
        <span className="text-xs font-semibold whitespace-nowrap">
          {selectedCount === 1 ? `1 ${entityLabel.replace(/s$/, '')} selected` : `${selectedCount} ${entityLabel} selected`}
        </span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {children}
      </div>

      <button
        type="button"
        onClick={onClearSelection}
        className="p-1.5 rounded-lg text-slate-400 hover:text-white dark:hover:text-foreground hover:bg-slate-800 dark:hover:bg-muted cursor-pointer transition-colors ml-auto sm:ml-0"
        title="Deselect all"
        aria-label="Deselect all"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export interface BulkActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'success' | 'destructive' | 'outline' | 'default';
  icon?: React.ReactNode;
}

export function BulkActionButton({
  variant = 'default',
  icon,
  children,
  className,
  ...props
}: BulkActionButtonProps) {
  const variantStyles = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs',
    success: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs',
    destructive: 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs',
    outline: 'bg-slate-800 hover:bg-slate-700 text-slate-200 dark:bg-muted dark:hover:bg-muted/80 border border-slate-700 dark:border-border',
    default: 'bg-slate-800 hover:bg-slate-700 text-slate-100 dark:bg-muted dark:hover:bg-muted/80 border border-slate-700 dark:border-border',
  }[variant];

  return (
    <button
      type="button"
      className={cn(
        "px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors select-none",
        variantStyles,
        className
      )}
      {...props}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

