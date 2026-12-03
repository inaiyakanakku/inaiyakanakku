"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Monitor, Moon, Sun } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const SQUIRCLE = "[corner-shape:squircle]";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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

export type ThemeChoice = "light" | "dark" | "system";

export interface ThemeToggleProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "onChange"> {
  theme: ThemeChoice;
  /** Apply the theme here (set a class, a cookie). Called inside the transition. */
  onThemeChange: (theme: ThemeChoice) => void;
  /** A light/dark switch button, or three segments with system. Default "icon". */
  variant?: "icon" | "segmented";
  /** Where the circle grows from: the button (default) or the pointer. */
  origin?: "button" | "pointer";
  /** Length of the reveal in ms. Default 520. */
  duration?: number;
}

function useSystemDark() {
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setDark(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return dark;
}

type VT = { ready: Promise<void>; finished: Promise<void> };

export const ThemeToggle = React.forwardRef<HTMLDivElement, ThemeToggleProps>(function ThemeToggle(
  { theme, onThemeChange, variant = "icon", origin = "button", duration = 520, className, ...rest },
  ref,
) {
  const reduced = useReducedMotion();
  const systemDark = useSystemDark();
  const resolved = theme === "system" ? (systemDark ? "dark" : "light") : theme;
  const id = React.useId();

  const change = (next: ThemeChoice, e: React.MouseEvent<HTMLElement>) => {
    if (next === theme) return;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
    const nextResolved = next === "system" ? (systemDark ? "dark" : "light") : next;
    if (!doc.startViewTransition || reduced || nextResolved === resolved) return onThemeChange(next);
    const r = e.currentTarget.getBoundingClientRect();
    const x = origin === "pointer" && e.clientX ? e.clientX : r.left + r.width / 2;
    const y = origin === "pointer" && e.clientY ? e.clientY : r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const self = (e.currentTarget.closest("[data-theme-toggle]") as HTMLElement | null) ?? e.currentTarget;
    self.style.setProperty("view-transition-name", "liro-theme-toggle");
    const vt = doc.startViewTransition(() => flushSync(() => onThemeChange(next)));
    vt.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
          { duration: duration * Math.min(1.35, Math.max(0.8, end / 900)), easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
        );
      })
      .catch(() => {});
    vt.finished.finally(() => self.style.removeProperty("view-transition-name"));
  };

  React.useInsertionEffect(() => {
    if (document.getElementById("ly-theme-vt")) return;
    const s = document.createElement("style");
    s.id = "ly-theme-vt";
    s.textContent = "::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}::view-transition-old(liro-theme-toggle){display:none}::view-transition-new(liro-theme-toggle){animation:none}::view-transition-group(liro-theme-toggle){animation:none;z-index:2}";
    document.head.appendChild(s);
  }, []);

  if (variant === "segmented") {
    const opts: Array<[ThemeChoice, string, typeof Sun]> = [
      ["light", "Light", Sun],
      ["dark", "Dark", Moon],
      ["system", "System", Monitor],
    ];
    return (
      <div ref={ref} data-theme-toggle role="radiogroup" aria-label="Theme" className={cn("inline-flex rounded-[10px] bg-muted p-0.5", SQUIRCLE, className)} {...rest}>
        {opts.map(([v, label, Icon]) => {
          const on = theme === v;
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={(e) => change(v, e)}
              className={cn("relative inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-body font-medium transition-colors", SQUIRCLE, FOCUS, on ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {on && <motion.span layoutId={`${id}-pill`} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 36 }} className={cn("absolute inset-0 rounded-[8px] bg-card shadow-[var(--edge)]", SQUIRCLE)} />}
              <Icon className="relative size-3.5" />
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const next: ThemeChoice = resolved === "dark" ? "light" : "dark";
  return (
    <div ref={ref} data-theme-toggle className={cn("inline-flex", className)} {...rest}>
      <button
        type="button"
        onClick={(e) => change(next, e)}
        aria-label={`Switch to ${next} theme`}
        className={cn("relative grid size-9 place-items-center overflow-hidden rounded-[10px] bg-card text-foreground shadow-[var(--edge)] transition-colors hover:bg-muted", SQUIRCLE, FOCUS)}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={resolved}
            initial={reduced ? false : { y: resolved === "dark" ? 18 : -18, rotate: -70, opacity: 0 }}
            animate={{ y: 0, rotate: 0, opacity: 1 }}
            exit={reduced ? undefined : { y: resolved === "dark" ? -18 : 18, rotate: 70, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 22 }}
            className="grid place-items-center"
          >
            {resolved === "dark" ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  );
});

export default ThemeToggle;
