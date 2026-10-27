import React from 'react';
import { AlertCircle } from 'lucide-react';

interface InlineErrorProps {
  message?: string | null;
  className?: string;
  id?: string;
}

export function InlineError({ message, className = '', id }: InlineErrorProps) {
  if (!message) return null;

  return (
    <p
      id={id}
      role="alert"
      className={`text-[11px] font-medium text-destructive mt-1 flex items-center gap-1 animate-in fade-in slide-in-from-top-1 duration-150 ${className}`}
    >
      <AlertCircle className="h-3 w-3 shrink-0 text-destructive" />
      <span>{message}</span>
    </p>
  );
}

export default InlineError;
