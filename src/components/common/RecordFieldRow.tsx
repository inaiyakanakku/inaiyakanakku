import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface TruncatedFieldLabelProps {
  label: string;
  className?: string;
  /** Force custom tooltip even when short, otherwise shows automatically when label overflows its container. */
  alwaysTooltip?: boolean;
}

/**
 * Renders a compact single-line field label that truncates with ellipsis (`...`) when wider
 * than its allotted column width and displays the full text in a custom tooltip on hover/focus.
 */
export function TruncatedFieldLabel({
  label,
  className,
  alwaysTooltip = false,
}: TruncatedFieldLabelProps) {
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = textRef.current;
    if (!el) return false;
    const overflowing = el.scrollWidth > el.clientWidth + 1;
    setIsOverflowing(overflowing);
    return overflowing;
  }, []);

  useEffect(() => {
    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    if (typeof ResizeObserver === 'undefined' || !textRef.current) {
      return () => window.removeEventListener('resize', checkOverflow);
    }
    const ro = new ResizeObserver(() => checkOverflow());
    ro.observe(textRef.current);
    return () => {
      window.removeEventListener('resize', checkOverflow);
      ro.disconnect();
    };
  }, [label, checkOverflow]);

  const showTooltip = isOverflowing || alwaysTooltip;

  return (
    <Tooltip
      open={showTooltip && tipOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setTipOpen(false);
          return;
        }
        const overflowingNow = checkOverflow();
        setTipOpen(overflowingNow || alwaysTooltip);
      }}
      label={label}
      delay={180}
      contentClassName="max-w-xs whitespace-normal break-words"
    >
      <span
        ref={textRef}
        onPointerEnter={checkOverflow}
        onMouseEnter={checkOverflow}
        onFocus={checkOverflow}
        tabIndex={showTooltip ? 0 : undefined}
        className={cn(
          'block truncate text-muted-foreground font-medium outline-none focus-visible:underline',
          showTooltip && 'cursor-help',
          className
        )}
      >
        {label}
      </span>
    </Tooltip>
  );
}

export interface RecordFieldRowProps {
  label: string;
  children: React.ReactNode;
  className?: string;
  /** Width budget class for the label column; defaults to a compact 112px/140px split giving ~70% width to the value. */
  labelClassName?: string;
  valueClassName?: string;
}

/**
 * Standardized horizontal label/value field row for Record Details across all modules.
 * Keeps labels compact (with automatic ellipsis + full-text custom tooltip on hover)
 * so display and inline-edit controls have generous room.
 */
export function RecordFieldRow({
  label,
  children,
  className,
  labelClassName,
  valueClassName,
}: RecordFieldRowProps) {
  return (
    <div
      className={cn(
        'group/quick-row flex items-center gap-3 p-3 rounded-xl border border-border bg-muted/20',
        className
      )}
    >
      <div className={cn('w-28 sm:w-36 shrink-0 min-w-0', labelClassName)}>
        <TruncatedFieldLabel label={label} />
      </div>
      <div className={cn('flex-1 min-w-0 flex items-center justify-end', valueClassName)}>
        {children}
      </div>
    </div>
  );
}

export default RecordFieldRow;
