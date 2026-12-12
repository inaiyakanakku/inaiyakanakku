"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useFieldProps } from "@/components/ui/field";
import { formatAppDate, useUserDateTimePreferences, type UserDateFormat } from "@/lib/dateTimeFormat";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const SQUIRCLE = "[corner-shape:squircle]";

const CONTROL = {
  sm: "h-8 rounded-[9px] px-2.5 text-xs",
  md: "h-9 rounded-[10px] px-3 text-[13px]",
  lg: "h-10 rounded-[11px] px-3.5 text-[14px]",
} as const;

type ControlSize = keyof typeof CONTROL;

const FIELD =
  "bg-card text-foreground ring-1 ring-inset ring-border outline-none transition-[box-shadow,background-color] " +
  "placeholder:text-muted-foreground hover:ring-foreground/25 " +
  "focus-visible:ring-2 focus-visible:ring-primary/60 " +
  "aria-invalid:ring-destructive/60 aria-invalid:focus-visible:ring-destructive/50 " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:ring-border";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["figure", "title", "body", "sub", "dense", "meta", "chip", "micro"] }],
      shadow: [{ shadow: ["float", "overlay"] }],
    },
  },
});

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function parseDateInput(value: string | Date | undefined | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // Format YYYY-MM-DD
    const match = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) {
      const year = parseInt(match[1], 10);
      const month = parseInt(match[2], 10) - 1;
      const day = parseInt(match[3], 10);
      return new Date(year, month, day);
    }
    // Format DD/MM/YYYY
    const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (slashMatch) {
      const day = parseInt(slashMatch[1], 10);
      const month = parseInt(slashMatch[2], 10) - 1;
      const year = parseInt(slashMatch[3], 10);
      return new Date(year, month, day);
    }
    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function formatDateToIso(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateDisplay(d: Date, format: string = "DD/MM/YYYY"): string {
  const normalized: UserDateFormat =
    format === "d MMM yyyy" || format === "DD MMM YYYY"
      ? "DD MMM YYYY"
      : format === "yyyy-MM-dd" || format === "YYYY-MM-DD"
      ? "YYYY-MM-DD"
      : format === "MM/DD/YYYY"
      ? "MM/DD/YYYY"
      : format === "DD-MM-YYYY"
      ? "DD-MM-YYYY"
      : "DD/MM/YYYY";
  return formatAppDate(d, normalized);
}

export interface DatePickerPreset {
  label: string;
  daysOffset?: number;
}

export interface DatePickerProps {
  value?: string | Date | null;
  defaultValue?: string | Date;
  onChange?: (dateIso: string) => void;
  onValueChange?: (date: Date | undefined) => void;
  placeholder?: string;
  size?: ControlSize;
  disabled?: boolean;
  clearable?: boolean;
  displayFormat?: UserDateFormat | "d MMM yyyy" | "dd/MM/yyyy" | "yyyy-MM-dd";
  presets?: DatePickerPreset[];
  className?: string;
  id?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function DatePicker({
  value,
  defaultValue,
  onChange,
  onValueChange,
  placeholder = "Pick a date",
  size = "sm",
  disabled = false,
  clearable = true,
  displayFormat,
  presets = [
    { label: "Today", daysOffset: 0 },
    { label: "+7 Days", daysOffset: 7 },
    { label: "+15 Days", daysOffset: 15 },
    { label: "+30 Days", daysOffset: 30 },
  ],
  className,
  ...aria
}: DatePickerProps) {
  const fieldProps = useFieldProps(aria);
  const { dateFormat: userDateFormat } = useUserDateTimePreferences();
  const effectiveDisplayFormat = displayFormat || userDateFormat;
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const selectedDate = React.useMemo(() => parseDateInput(value ?? defaultValue), [value, defaultValue]);

  // Calendar month viewing state
  const [viewDate, setViewDate] = React.useState<Date>(() => selectedDate || new Date());

  // Update viewed month when selected date changes externally
  React.useEffect(() => {
    if (selectedDate) {
      setViewDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    }
  }, [selectedDate]);

  // Handle outside click & escape key
  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectDate = (date: Date | undefined) => {
    if (date) {
      const iso = formatDateToIso(date);
      onChange?.(iso);
      onValueChange?.(date);
    } else {
      onChange?.("");
      onValueChange?.(undefined);
    }
    setOpen(false);
  };

  const currentYear = viewDate.getFullYear();
  const currentMonth = viewDate.getMonth();

  const prevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const nextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(new Date(currentYear, currentMonth + 1, 1));
  };

  // Calendar matrix calculation
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

  const days: Array<{ dayNum: number; isCurrentMonth: boolean; date: Date }> = [];

  // Previous month trailing days
  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    days.push({
      dayNum,
      isCurrentMonth: false,
      date: new Date(currentYear, currentMonth - 1, dayNum),
    });
  }

  // Current month days
  for (let i = 1; i <= daysInMonth; i++) {
    days.push({
      dayNum: i,
      isCurrentMonth: true,
      date: new Date(currentYear, currentMonth, i),
    });
  }

  // Next month leading days to complete full 6 weeks grid (42 cells) or 35 cells
  const remainingCells = (7 - (days.length % 7)) % 7;
  for (let i = 1; i <= remainingCells; i++) {
    days.push({
      dayNum: i,
      isCurrentMonth: false,
      date: new Date(currentYear, currentMonth + 1, i),
    });
  }

  const today = new Date();
  const isToday = (d: Date) =>
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();

  const isSelected = (d: Date) =>
    selectedDate !== null &&
    d.getDate() === selectedDate.getDate() &&
    d.getMonth() === selectedDate.getMonth() &&
    d.getFullYear() === selectedDate.getFullYear();

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Layro Pro Trigger Input */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(!open)}
        className={cn(
          "flex w-full min-w-0 cursor-pointer items-center justify-between text-left font-normal select-none",
          CONTROL[size],
          FIELD,
          SQUIRCLE,
          !selectedDate && "text-muted-foreground",
          className,
        )}
        {...fieldProps}
      >
        <span className="flex items-center gap-2 truncate">
          <CalendarDays className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">
            {selectedDate ? formatDateDisplay(selectedDate, effectiveDisplayFormat) : placeholder}
          </span>
        </span>

        {clearable && selectedDate && !disabled ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              selectDate(undefined);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                selectDate(undefined);
              }
            }}
            className="ml-1.5 grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
          >
            <X className="size-3" aria-hidden />
          </span>
        ) : (
          <span className="size-3 shrink-0" />
        )}
      </button>

      {/* Layro Pro Porcelain Floating Calendar Popover */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className={cn(
            "absolute left-0 top-full mt-1.5 w-72 rounded-[18px] bg-card border border-border p-3 text-card-foreground shadow-2xl z-50 animate-in fade-in-50 zoom-in-95 duration-150 backdrop-blur-md",
            SQUIRCLE,
          )}
        >
          {/* Month Header & Controls */}
          <div className="flex h-8 items-center justify-between pb-1 px-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous Month"
              className="grid size-7 cursor-pointer place-items-center rounded-[8px] text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>

            <span className="text-[13px] font-semibold text-foreground tracking-tight select-none">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </span>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next Month"
              className="grid size-7 cursor-pointer place-items-center rounded-[8px] text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>

          {/* Weekday Row */}
          <div className="grid grid-cols-7 mb-1 text-center">
            {WEEKDAYS.map((wd, i) => (
              <span key={i} className="py-1 text-[11px] font-medium text-muted-foreground select-none">
                {wd}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {days.map(({ dayNum, isCurrentMonth, date }, idx) => {
              const selected = isSelected(date);
              const todayDate = isToday(date);

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => selectDate(date)}
                  className={cn(
                    "relative grid size-8 cursor-pointer place-items-center rounded-[9px] text-[12px] tabular-nums transition-all select-none",
                    SQUIRCLE,
                    !isCurrentMonth && "text-muted-foreground/35 hover:text-foreground/70",
                    isCurrentMonth && !selected && "text-foreground hover:bg-accent hover:text-accent-foreground",
                    selected && "bg-primary text-primary-foreground font-bold shadow-xs hover:bg-primary/95",
                  )}
                >
                  <span>{dayNum}</span>
                  {todayDate && !selected && (
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 size-1 rounded-full bg-primary" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick Presets & Clear Footer */}
          {presets.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-border/70 flex items-center justify-between text-[11px] font-medium gap-1">
              <div className="flex items-center gap-1 overflow-x-auto py-0.5">
                {presets.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const target = new Date();
                      if (p.daysOffset) {
                        target.setDate(target.getDate() + p.daysOffset);
                      }
                      selectDate(target);
                    }}
                    className="px-1.5 py-0.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {selectedDate && (
                <button
                  type="button"
                  onClick={() => selectDate(undefined)}
                  className="text-muted-foreground hover:text-destructive transition-colors shrink-0 px-1 py-0.5 rounded cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default DatePicker;

