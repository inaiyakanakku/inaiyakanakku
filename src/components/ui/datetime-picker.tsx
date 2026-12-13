"use client";

import * as React from "react";
import { format } from "date-fns";
import { CalendarDays, Clock, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFieldProps } from "@/components/ui/field";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const FONT_STACK =
  'var(--font-sans, "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif)';

const SQUIRCLE = "[corner-shape:squircle]";

const CONTROL = {
  sm: "h-7 rounded-[6px] px-2.5 text-[13px]",
  md: "h-8 rounded-[8px] px-2.5 text-[13px]",
  lg: "h-9 rounded-[8px] px-3 text-[13px]",
} as const;

const FIELD =
  "bg-card text-foreground shadow-[var(--control-edge)] outline-none transition-[box-shadow,background-color] " +
  "placeholder:text-placeholder hover:ring-1 hover:ring-inset hover:ring-foreground/15 " +
  "focus-visible:ring-2 focus-visible:ring-ring " +
  "aria-invalid:ring-destructive/60 aria-invalid:focus-visible:ring-destructive/50 " +
  "aria-invalid:ring-1 aria-invalid:ring-inset " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:ring-0";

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

export interface DateTimePickerProps {
  /** "time" for a time alone, "datetime" for a date and a time. Default "datetime". */
  mode?: "time" | "datetime";
  /** The chosen moment, or null for none. Controlled. */
  value?: Date | null;
  /** The starting value when uncontrolled. */
  defaultValue?: Date | null;
  /** Called with a complete Date, or null when cleared. Never with a half-typed time. */
  onValueChange?: (date: Date | null) => void;
  /** 12 shows AM/PM; 24 does not. Default from the reader's locale. */
  hourCycle?: 12 | 24;
  /** The smallest unit shown. Default "minute". */
  granularity?: "hour" | "minute" | "second";
  /** How far the arrow keys move the minutes, e.g. 5 or 15. Default 1. */
  minuteStep?: number;
  /** An IANA zone shown as a label, e.g. "Europe/London". Not converted. */
  timezone?: string;
  /** Earliest day that can be picked. */
  minDate?: Date;
  /** Latest day that can be picked. */
  maxDate?: Date;
  /** Shown on the date button when no date is chosen. */
  placeholder?: string;
  /** Adds an × that clears the value. */
  clearable?: boolean;
  /** Read-only and dimmed. */
  disabled?: boolean;
  /** sm, md or lg, matching Input and Button. Default md. */
  size?: "sm" | "md" | "lg";
  className?: string;
  id?: string;
  /** The field's name for screen readers, when it is not inside a Field with a label. */
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

type Seg = "hour" | "minute" | "second" | "period";
type Draft = { hour: number | null; minute: number | null; second: number | null; pm: boolean | null };

const pad = (n: number | null) => (n === null ? "––" : String(n).padStart(2, "0"));

function localeCycle(): 12 | 24 {
  try {
    const h = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle;
    return h === "h11" || h === "h12" ? 12 : 24;
  } catch {
    return 24;
  }
}

function toDraft(d: Date | null | undefined): Draft {
  if (!d) return { hour: null, minute: null, second: null, pm: null };
  return { hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds(), pm: d.getHours() >= 12 };
}

export function DateTimePicker({
  mode = "datetime",
  value: valueProp,
  defaultValue = null,
  onValueChange,
  hourCycle: cycleProp,
  granularity = "minute",
  minuteStep = 1,
  timezone,
  minDate,
  maxDate,
  placeholder = "Pick a date",
  clearable = false,
  disabled = false,
  size = "md",
  className,
  ...aria
}: DateTimePickerProps) {
  const fieldProps = useFieldProps(aria);
  const [inner, setInner] = React.useState<Date | null>(defaultValue);
  const value = valueProp === undefined ? inner : valueProp;

  const [localCycle, setLocalCycle] = React.useState<12 | 24>(24);
  React.useEffect(() => setLocalCycle(localeCycle()), []);
  const cycle = cycleProp ?? localCycle;

  const [draft, setDraft] = React.useState<Draft>(() => toDraft(value));
  const [day, setDay] = React.useState<Date | null>(value ?? null);
  const [open, setOpen] = React.useState(false);
  const [timeOpen, setTimeOpen] = React.useState(false);

  const lastValue = React.useRef(value);
  React.useEffect(() => {
    if (lastValue.current?.getTime() === value?.getTime()) return;
    lastValue.current = value;
    setDraft(toDraft(value));
    setDay(value ?? null);
  }, [value]);

  const segs: Seg[] = ["hour", ...(granularity !== "hour" ? (["minute"] as Seg[]) : []), ...(granularity === "second" ? (["second"] as Seg[]) : []), ...(cycle === 12 ? (["period"] as Seg[]) : [])];

  const emit = (next: Date | null) => {
    lastValue.current = next;
    if (valueProp === undefined) setInner(next);
    onValueChange?.(next);
  };

  const commit = (d: Draft, onDay: Date | null) => {
    const complete = d.hour !== null && (granularity === "hour" || d.minute !== null) && (granularity !== "second" || d.second !== null);
    if (!complete) return;
    const base = mode === "time" ? (onDay ?? value ?? new Date()) : onDay;
    if (!base) return;
    const out = new Date(base);
    out.setHours(d.hour!, granularity === "hour" ? 0 : d.minute!, granularity === "second" ? d.second! : 0, 0);
    emit(out);
  };

  const update = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    commit(next, day);
  };

  const clear = () => {
    setDraft(toDraft(null));
    setDay(null);
    emit(null);
  };

  const listStep = granularity === "hour" ? 60 : minuteStep >= 5 ? minuteStep : 30;
  const times = Array.from({ length: Math.ceil(1440 / listStep) }, (_, i) => i * listStep);
  const chosen = draft.hour === null ? null : draft.hour * 60 + (draft.minute ?? 0);
  const timeText = (t: number) => {
    const h = Math.floor(t / 60);
    const m = String(t % 60).padStart(2, "0");
    return cycle === 12 ? `${h % 12 === 0 ? 12 : h % 12}:${m} ${h >= 12 ? "PM" : "AM"}` : `${String(h).padStart(2, "0")}:${m}`;
  };

  const dateText = day ? format(day, "d MMM yyyy") : placeholder;
  const tz = timezone?.split("/").pop()?.replace(/_/g, " ");

  return (
    <div
      role="group"
      aria-label={fieldProps["aria-label"] ?? (mode === "time" ? "Time" : "Date and time")}
      aria-describedby={fieldProps["aria-describedby"]}
      style={{ fontFamily: FONT_STACK }}
      className={cn("flex w-full min-w-0 flex-wrap items-center gap-2", disabled && "opacity-50", className)}
    >
      {mode === "datetime" && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              id={fieldProps.id}
              disabled={disabled}
              aria-label={day ? `Date, ${format(day, "EEEE d MMMM yyyy")}` : "Choose a date"}
              aria-invalid={fieldProps["aria-invalid"] || undefined}
              className={cn(
                "flex min-w-[9.5rem] flex-1 cursor-pointer items-center gap-2 text-left",
                CONTROL[size],
                FIELD,
                SQUIRCLE,
                !day && "text-muted-foreground",
              )}
            >
              <CalendarDays aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{dateText}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" aria-label="Choose a date" className="w-auto p-2">
            <Calendar
              mode="single"
              selected={day ?? undefined}
              defaultMonth={day ?? undefined}
              disabled={[...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])]}
              onSelect={(d) => {
                if (!d) return;
                setDay(d);
                commit(draft, d);
                setOpen(false);
              }}
              autoFocus
            />
          </PopoverContent>
        </Popover>
      )}

      <TimeSegments
        segs={segs}
        draft={draft}
        cycle={cycle}
        minuteStep={minuteStep}
        disabled={disabled}
        size={size}
        id={mode === "time" ? fieldProps.id : undefined}
        invalid={Boolean(fieldProps["aria-invalid"])}
        onChange={update}
        trigger={
          <Popover open={timeOpen} onOpenChange={setTimeOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={disabled}
                aria-label="Choose a time"
                className={cn(
                  "-ml-1 mr-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded-[6px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed",
                  SQUIRCLE,
                )}
              >
                <Clock aria-hidden className="size-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              aria-label="Choose a time"
              className="w-36 p-1"
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                const list = e.currentTarget as HTMLElement;
                const at = chosen === null ? 9 * 60 : chosen;
                const pick = times.find((t) => t >= at) ?? times[0];
                const el = list.querySelector<HTMLElement>(`[data-time="${pick}"]`);
                el?.scrollIntoView({ block: "center" });
                el?.focus();
              }}
            >
              <ul className="flex max-h-60 flex-col overflow-y-auto overscroll-contain">
                {times.map((t) => (
                  <li key={t}>
                    <button
                      type="button"
                      data-time={t}
                      aria-current={t === chosen || undefined}
                      onKeyDown={(e) => {
                        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                        e.preventDefault();
                        const li = (e.currentTarget.parentElement as HTMLElement)[e.key === "ArrowDown" ? "nextElementSibling" : "previousElementSibling"];
                        (li?.firstElementChild as HTMLElement | null)?.focus();
                      }}
                      onClick={() => {
                        update({ hour: Math.floor(t / 60), minute: t % 60, second: 0, pm: t >= 720 });
                        setTimeOpen(false);
                      }}
                      className={cn(
                        "flex h-8 w-full cursor-pointer items-center rounded-[8px] px-2.5 text-left text-body tabular-nums outline-none hover:bg-accent focus-visible:bg-accent",
                        t === chosen && "bg-foreground text-background hover:bg-foreground focus-visible:bg-foreground",
                        SQUIRCLE,
                      )}
                    >
                      {timeText(t)}
                    </button>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        }
        suffix={
          tz ? (
            <span className="ml-1 truncate text-meta text-muted-foreground" title={timezone}>
              {tz}
            </span>
          ) : null
        }
      />

      {clearable && (value || draft.hour !== null || day) && !disabled && (
        <button
          type="button"
          aria-label="Clear"
          onClick={clear}
          className={cn(
            "grid size-8 shrink-0 cursor-pointer place-items-center rounded-[8px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            SQUIRCLE,
          )}
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

function TimeSegments({
  segs,
  draft,
  cycle,
  minuteStep,
  disabled,
  size,
  id,
  invalid,
  onChange,
  trigger,
  suffix,
}: {
  segs: Seg[];
  draft: Draft;
  cycle: 12 | 24;
  minuteStep: number;
  disabled: boolean;
  size: "sm" | "md" | "lg";
  id?: string;
  invalid: boolean;
  onChange: (patch: Partial<Draft>) => void;
  trigger: React.ReactNode;
  suffix: React.ReactNode;
}) {
  const refs = React.useRef<Partial<Record<Seg, HTMLSpanElement | null>>>({});
  const typed = React.useRef("");

  const focusSeg = (s: Seg | undefined) => {
    typed.current = "";
    if (s) refs.current[s]?.focus();
  };
  const neighbour = (s: Seg, d: 1 | -1) => segs[segs.indexOf(s) + d];

  const shownHour =
    draft.hour === null ? null : cycle === 12 ? (draft.hour % 12 === 0 ? 12 : draft.hour % 12) : draft.hour;
  const pm = draft.pm ?? (draft.hour !== null ? draft.hour >= 12 : false);
  const to24 = (h12: number, isPm: boolean) => (h12 % 12) + (isPm ? 12 : 0);

  const setHourShown = (h: number) => onChange({ hour: cycle === 12 ? to24(h, pm) : h, pm: cycle === 12 ? pm : h >= 12 });

  const onKeyDown = (s: Seg) => (e: React.KeyboardEvent) => {
    if (disabled) return;
    const key = e.key;
    if (key === "ArrowLeft" || key === "ArrowRight") {
      e.preventDefault();
      focusSeg(neighbour(s, key === "ArrowRight" ? 1 : -1));
      return;
    }
    if (key === "Backspace" || key === "Delete") {
      e.preventDefault();
      typed.current = "";
      if (s === "period") onChange({ pm: null });
      else onChange({ [s]: null } as Partial<Draft>);
      return;
    }
    if (s === "period") {
      if (key === "ArrowUp" || key === "ArrowDown") {
        e.preventDefault();
        const next = !pm;
        onChange({ pm: next, hour: draft.hour === null ? null : to24(shownHour!, next) });
      } else if (/^[ap]$/i.test(key)) {
        e.preventDefault();
        const next = key.toLowerCase() === "p";
        onChange({ pm: next, hour: draft.hour === null ? null : to24(shownHour!, next) });
      }
      return;
    }

    const lo = s === "hour" ? (cycle === 12 ? 1 : 0) : 0;
    const hi = s === "hour" ? (cycle === 12 ? 12 : 23) : 59;
    const span = hi - lo + 1;
    const cur = s === "hour" ? shownHour : draft[s];
    const stepBy = s === "minute" ? minuteStep : 1;

    if (key === "ArrowUp" || key === "ArrowDown") {
      e.preventDefault();
      typed.current = "";
      const dir = key === "ArrowUp" ? 1 : -1;
      let next: number;
      if (cur === null) next = s === "hour" ? (cycle === 12 ? 12 : 0) : 0;
      else if (stepBy > 1) next = dir > 0 ? (Math.floor(cur / stepBy) + 1) * stepBy : (Math.ceil(cur / stepBy) - 1) * stepBy;
      else next = cur + dir;
      next = ((((next - lo) % span) + span) % span) + lo;
      if (s === "hour") setHourShown(next);
      else onChange({ [s]: next } as Partial<Draft>);
      return;
    }
    if (key === "Home" || key === "End") {
      e.preventDefault();
      const next = key === "Home" ? lo : hi;
      if (s === "hour") setHourShown(next);
      else onChange({ [s]: next } as Partial<Draft>);
      return;
    }

    if (/^\d$/.test(key)) {
      e.preventDefault();
      const buf = typed.current + key;
      let n = Number(buf);
      const waits = buf.length === 1 && n * 10 <= hi;
      if (n > hi) n = Number(key);
      if (s === "hour" && cycle === 12 && n === 0) {
        typed.current = buf;
        return;
      }
      if (s === "hour") setHourShown(Math.max(lo, n));
      else onChange({ [s]: n } as Partial<Draft>);
      if (waits) typed.current = buf;
      else focusSeg(neighbour(s, 1));
    }
  };

  const LABEL: Record<Seg, string> = { hour: "Hours", minute: "Minutes", second: "Seconds", period: "AM/PM" };
  const height = size === "sm" ? "h-8" : size === "lg" ? "h-10" : "h-9";

  return (
    <div
      className={cn(
        "flex min-w-0 shrink-0 items-center gap-0.5 px-2.5 text-body tabular-nums",
        height,
        "rounded-[10px]",
        FIELD,
        "focus-within:ring-2 focus-within:ring-ring",
        invalid && "ring-destructive/60",
        SQUIRCLE,
      )}
    >
      {trigger}
      {segs.map((s, i) => {
        const shown = s === "hour" ? pad(shownHour) : s === "period" ? (draft.hour === null && draft.pm === null ? "––" : pm ? "PM" : "AM") : pad(draft[s]);
        const empty = shown === "––";
        const now = s === "hour" ? shownHour : s === "period" ? undefined : draft[s];
        return (
          <React.Fragment key={s}>
            {i > 0 && s !== "period" && (
              <span aria-hidden className="text-muted-foreground">
                :
              </span>
            )}
            <span
              ref={(el) => {
                refs.current[s] = el;
              }}
              id={i === 0 ? id : undefined}
              role="spinbutton"
              tabIndex={disabled ? -1 : 0}
              aria-label={LABEL[s]}
              aria-valuemin={s === "period" ? undefined : s === "hour" ? (cycle === 12 ? 1 : 0) : 0}
              aria-valuemax={s === "period" ? undefined : s === "hour" ? (cycle === 12 ? 12 : 23) : 59}
              aria-valuenow={now ?? undefined}
              aria-valuetext={empty ? "Empty" : shown}
              aria-disabled={disabled || undefined}
              aria-invalid={invalid || undefined}
              onKeyDown={onKeyDown(s)}
              onFocus={() => (typed.current = "")}
              className={cn(
                "cursor-text rounded-[5px] px-0.5 outline-none select-none",
                s === "period" && "ml-1",
                empty ? "text-muted-foreground" : "text-foreground",
                "focus:bg-foreground focus:text-background",
              )}
            >
              {shown}
            </span>
          </React.Fragment>
        );
      })}
      {suffix}
    </div>
  );
}

export default DateTimePicker;
