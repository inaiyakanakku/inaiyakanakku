"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, MoreHorizontal } from "lucide-react";
import { createPortal } from "react-dom";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/* ------------------------------------------------------ inlined from lib --
 *  Layro's shared helpers, copied in so this file stands alone. The file is
 *  yours to edit. This cn() knows Layro's text sizes (text-title, text-sub,
 *  text-meta…). Your own cn() in @/lib/utils does not: add them to its
 *  tailwind-merge config (Layro MCP: get_theme), or it can drop one of two
 *  text-* classes when you merge them.
 * ------------------------------------------------------------------------ */

/**
 * The interface face: whatever the theme sets as `--font-sans` (Layro's theme
 * sets Geist; a shadcn project keeps its own), then Geist, then the system
 * stack. The components never fetch a font.
 */
const FONT_STACK =
  'var(--font-sans, "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif)';

/**
 * The interface type scale, in pixels. Small and tight: these are product
 * surfaces, not reading surfaces, so the steps are half-pixels near the bottom
 * where the difference between a label and a caption actually matters.
 */
const TYPE = {
  /** Dialog titles, primary headings. */
  title: 15,
  /** Row titles, button labels, anything you read first. */
  body: 13.5,
  /** Secondary body — descriptions that sit under a title. */
  sub: 13,
  /** Dense rows, table cells. */
  dense: 12.5,
  /** Metadata: timestamps, file sizes, counts. */
  meta: 11.5,
  /** Chips and pills. */
  chip: 11,
  /** Uppercase eyebrows and the smallest legible label. */
  micro: 10.5,
  /**
   * The one number a component exists to show: seats used, the total due,
   * the charge a plan change will make. Exactly one per component, never a
   * heading. It was a bare `27` in Seat Usage before it was a token, which is
   * how five other sizes crept in beside it.
   */
  figure: 27,
} as const;

/**
 * Squircle corners — continuous curvature rather than a circular arc, the way
 * iOS and Figma draw them. Progressive: browsers without `corner-shape` fall
 * back to the plain rounded corner the radius already specifies.
 */
const SQUIRCLE = "[corner-shape:squircle]";

/**
 * A hairline inset ring. Used instead of `border` so the edge never changes an
 * element's box size, which keeps rows from shifting by a pixel on hover.
 */
const EDGE = "ring-1 ring-inset ring-border";

/**
 * The focus ring. Applied on `:focus-visible` only, so a mouse click never
 * paints a ring but a Tab key always does.
 */
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Durations in seconds, for the tween cases where a spring is wrong — opacity
 * crossfades and colour transitions, which should not overshoot.
 */
const DURATION = {
  /** Hover and press feedback. */
  fast: 0.12,
  /** Enter and exit of small elements. */
  base: 0.18,
  /** Panels, dialogs, anything large. */
  slow: 0.26,
} as const;

/**
 * Danger is `red`, not `rose`. Rose reads as pink against the neutral greys
 * used everywhere else, which makes a destructive action look decorative.
 */
const DANGER = {
  text: "text-destructive",
  bg: "bg-destructive/10",
  edge: "ring-1 ring-inset ring-destructive/20",
  solid: "bg-destructive text-destructive-foreground hover:bg-destructive/90 dark:bg-destructive/60 dark:hover:bg-destructive/70",
} as const;

const LAYER = {
  /** Dialog scrim and panel. */
  dialog: 70,
  /** Dropdowns and popovers anchored to a trigger. Above dialogs: a select,
      date picker or menu is opened from the top-most surface, which is often
      a dialog or drawer, and must not open behind its scrim. */
  popover: 75,
  /** Toasts, which must clear an open dialog. */
  toast: 80,
} as const;

/**
 * Renders children into `document.body`, or into `container`.
 *
 * Every component that portalled did so with the same
 * `typeof document !== "undefined" ? createPortal(…) : null` guard written out
 * by hand. That guard is correct but it is not enough on its own: it renders
 * nothing on the server and the portal's contents on the first client render,
 * which React flags as a hydration mismatch. Mounting on an effect instead
 * means the first client render matches the server's, and the portal appears
 * on the pass after.
 */
function Portal({
  children,
  container,
}: {
  children: React.ReactNode;
  container?: Element | null;
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  const target = container ?? (typeof document !== "undefined" ? document.body : null);
  return target ? createPortal(children, target) : null;
}

/**
 * Join class names, and let a later Tailwind class win over an earlier one.
 *
 * The same `cn` shadcn/ui ships in `lib/utils`, so a buyer's `className`
 * override does what they expect: `<Button className="h-11" />` replaces the
 * button's own height rather than fighting it in the cascade.
 *
 * Extended with the Layro type scale — without it, `text-title` would be read
 * as a colour and silently dropped next to `text-foreground`.
 */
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

/* -------------------------------------------------------------------------- */
/*  Dismiss + scroll lock                                                       */
/*                                                                              */
/*  Every dialog and popover in the set had its own copy of "close on Escape,    */
/*  close on outside click", and each copy had drifted. These are the two that   */
/*  behave correctly, including the cases the hand-rolled versions missed:       */
/*  pointer capture, nested surfaces, and the scrollbar-width layout shift.      */
/* -------------------------------------------------------------------------- */

interface DismissOptions {
  /** Whether the surface is open and should listen. */
  active?: boolean;
  /** Close on Escape. Default true. */
  escapeKey?: boolean;
  /** Close on a pointer press outside the surface. Default true. */
  outsidePress?: boolean;
  /**
   * The trigger. Presses on it are ignored, so a click on an open toggle
   * closes it once via its own handler rather than closing and reopening.
   */
  triggerRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Surfaces currently listening for Escape, oldest first. Every one of them
 * listens on `document`, and listeners run in the order they were added, so
 * the outermost surface (opened first) would hear Escape before a menu opened
 * inside it and close the whole stack. Only the newest surface answers.
 */
const escapeLayers: object[] = [];

/**
 * Closes a surface on Escape or an outside press.
 *
 * ```tsx
 * useDismiss(panelRef, () => setOpen(false), { active: open, triggerRef });
 * ```
 */
function useDismiss(
  ref: React.RefObject<HTMLElement | null>,
  onDismiss: () => void,
  {
    active = true,
    escapeKey = true,
    outsidePress = true,
    triggerRef,
  }: DismissOptions = {},
) {
  // Held in a ref so a caller passing an inline arrow doesn't re-bind the
  // listeners on every render.
  const handler = React.useRef(onDismiss);
  React.useEffect(() => {
    handler.current = onDismiss;
  });

  React.useEffect(() => {
    if (!active) return;
    const layer = {};
    if (escapeKey) escapeLayers.push(layer);

    function onKeyDown(e: KeyboardEvent) {
      if (!escapeKey || e.key !== "Escape") return;
      // With two surfaces open, only the innermost should close: the newest
      // layer answers, and whoever handled it marks the event.
      if (e.defaultPrevented) return;
      if (escapeLayers[escapeLayers.length - 1] !== layer) return;
      e.preventDefault();
      handler.current();
    }

    function onPointerDown(e: PointerEvent) {
      if (!outsidePress) return;
      const target = e.target as Node | null;
      if (!target) return;
      // A press that starts inside and drags out — selecting text across the
      // edge of a dialog — should not dismiss.
      if (ref.current?.contains(target)) return;
      if (triggerRef?.current?.contains(target)) return;
      // The node may already be detached (a row removed by the same click),
      // in which case it was inside when the press began.
      if (!document.body.contains(target)) return;
      handler.current();
    }

    document.addEventListener("keydown", onKeyDown);
    // `pointerdown` rather than `click`: a menu should close as the press
    // lands, not when the button comes back up somewhere else.
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      const at = escapeLayers.indexOf(layer);
      if (at !== -1) escapeLayers.splice(at, 1);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [active, escapeKey, outsidePress, ref, triggerRef]);
}

/* ----------------------------------------------------------- scroll lock -- */

/**
 * Reference-counted so nested surfaces don't unlock the page when the inner
 * one closes, and so the original inline style is restored rather than
 * overwritten with a guess.
 */
let locks = 0;
let restore: { overflow: string; paddingRight: string; rootOverflow: string } | null = null;

/**
 * Freezes page scroll while `active`.
 *
 * Compensates for the scrollbar's width, which the hand-rolled
 * `document.body.style.overflow = "hidden"` did not — on Windows and Linux
 * that version shifted the whole page 15px left the moment a dialog opened.
 */
function useScrollLock(active = true) {
  React.useEffect(() => {
    if (!active) return;
    if (typeof document === "undefined") return;

    if (locks === 0) {
      const body = document.body;
      restore = {
        overflow: body.style.overflow,
        paddingRight: body.style.paddingRight,
        rootOverflow: document.documentElement.style.overflow,
      };
      // Only compensate when a scrollbar actually takes up space — overlay
      // scrollbars (macOS, touch) report 0 and need no padding.
      const gap = window.innerWidth - document.documentElement.clientWidth;
      if (gap > 0) {
        const current = parseFloat(getComputedStyle(body).paddingRight) || 0;
        body.style.paddingRight = `${current + gap}px`;
      }
      body.style.overflow = "hidden";
      /* The root too: where <html> is the scrolling element (most pages,
         and every page on iOS Safari), hiding only <body> leaves the page
         free to scroll behind the surface. */
      document.documentElement.style.overflow = "hidden";
    }
    locks += 1;

    return () => {
      locks -= 1;
      if (locks === 0 && restore) {
        document.body.style.overflow = restore.overflow;
        document.body.style.paddingRight = restore.paddingRight;
        document.documentElement.style.overflow = restore.rootOverflow;
        restore = null;
      }
    };
  }, [active]);
}


/* ==========================================================================
   Menu

   The list behind a "…" button.

   Every row component in this kit ends in an overflow button, and until this
   file each of them either did nothing on click or opened a native `<select>`
   wearing a costume. Both are wrong in the same way: the actions a row offers
   are the row's real content — "resend this invite", "end this access" — and
   hiding them behind a control that cannot show a description, cannot mark a
   destructive item and cannot be styled to match is how a kit ends up looking
   assembled rather than designed.

   Three decisions live here.

   It portals. A member card clips its own overflow so a long name truncates;
   a menu rendered inside that card would be cut off at the card's edge. The
   list is therefore rendered to the document and positioned against the
   trigger's rect, and it flips above the trigger when the space below is
   short rather than opening off-screen.

   Destructive items are last, separated, and red. "Remove from workspace"
   sitting directly under "Copy email" is how a row gets deleted by a slipped
   click. The separator is not decoration — it is the distance.

   Focus goes into the list and comes back. Opening moves focus to the first
   item, arrows move between them, Escape closes and returns focus to the
   button that opened it. A menu you can open with the keyboard but not close
   with it is worse than no menu.
   ========================================================================== */

/* ---------------------------------------------------------------- types -- */

export interface MenuItem {
  /** Stable identity, returned to `onSelect`. */
  id: string;
  /** The action, phrased as a verb from the reader's side. */
  label: string;
  /** One line of consequence, shown under the label. Optional. */
  hint?: string;
  /** Leading glyph. Any lucide icon, or anything taking `className`. */
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  /**
   * Draws the item in red and moves the separator above it.
   *
   * Reserved for actions that cannot be undone from this surface — removing a
   * person, ending an access, cancelling an invite.
   */
  danger?: boolean;
  /** Present but unavailable. Kept visible so the reader knows it exists. */
  disabled?: boolean;
  /** Draws a check on the right. For items that report a current setting. */
  checked?: boolean;
  /** Forces a rule above this item even when it is not destructive. */
  separatorBefore?: boolean;
}

export interface MenuProps {
  items: MenuItem[];
  /** Fired with the item's `id`. The menu closes first, then this runs. */
  onSelect?: (id: string, item: MenuItem) => void;
  /** `end` hangs the list off the trigger's right edge. Default `end`. */
  align?: "start" | "end";
  /** Accessible name for the default trigger button. */
  triggerLabel?: string;
  /** Width of the list in px. Default 208. */
  width?: number;
  /**
   * Replace the default "…" button.
   *
   * Receives the props the trigger must carry — a ref, the open state and the
   * ARIA wiring — so a custom trigger stays keyboard-correct.
   */
  trigger?: (props: {
    ref: React.Ref<HTMLButtonElement>;
    open: boolean;
    onClick: (e: React.MouseEvent) => void;
    onKeyDown: (e: React.KeyboardEvent) => void;
    "aria-haspopup": "menu";
    "aria-expanded": boolean;
  }) => React.ReactNode;
  className?: string;
}

/* -------------------------------------------------------------- helpers -- */

/** Gap between the trigger and the list, in px. */
const OFFSET = 6;
/** Keep the list this far from the viewport edge. */
const MARGIN = 8;

function firstEnabled(items: MenuItem[], from = 0, step = 1) {
  for (let i = from; i >= 0 && i < items.length; i += step) {
    if (!items[i].disabled) return i;
  }
  return -1;
}

/* ------------------------------------------------------------ component -- */

export const Menu = React.forwardRef<HTMLButtonElement, MenuProps>(function Menu(
  { items, onSelect, align = "end", triggerLabel = "More options", width = 208, trigger, className },
  forwardedRef,
) {
  const reduce = useReducedMotion();

  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const [pos, setPos] = React.useState<{ top: number; left: number; up: boolean } | null>(null);

  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const listRef = React.useRef<HTMLDivElement | null>(null);

  React.useImperativeHandle(forwardedRef, () => triggerRef.current as HTMLButtonElement);

  const close = React.useCallback((restoreFocus = true) => {
    setOpen(false);
    setActive(-1);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useDismiss(listRef, () => close(false), { active: open, triggerRef });

  /* Position against the trigger's rect rather than against a parent, because
     the parent is usually a card with `overflow-hidden`. Measured on open and
     again on scroll or resize, since a fixed-position list does not follow a
     page that moves under it. */
  const place = React.useCallback(() => {
    const t = triggerRef.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const h = listRef.current?.offsetHeight ?? 0;
    const below = window.innerHeight - r.bottom - OFFSET - MARGIN;
    const up = h > 0 && below < h && r.top - OFFSET - MARGIN > h;

    let left = align === "end" ? r.right - width : r.left;
    left = Math.min(Math.max(MARGIN, left), window.innerWidth - width - MARGIN);

    setPos({ top: up ? r.top - OFFSET - h : r.bottom + OFFSET, left, up });
  }, [align, width]);

  React.useLayoutEffect(() => {
    if (!open) return;
    place();
    const onScroll = () => place();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, place, items.length]);

  /* Focus lands on the list itself rather than on an item, so a screen reader
     announces the menu before its first option. Arrow keys move `active` from
     there. */
  React.useEffect(() => {
    if (open) listRef.current?.focus();
  }, [open]);

  function openWith(index: number) {
    setOpen(true);
    setActive(index);
  }

  function onTriggerKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openWith(firstEnabled(items));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openWith(firstEnabled(items, items.length - 1, -1));
    }
  }

  function onListKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      let next = firstEnabled(items, active + step, step);
      if (next === -1) next = firstEnabled(items, step === 1 ? 0 : items.length - 1, step);
      setActive(next);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(firstEnabled(items));
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(firstEnabled(items, items.length - 1, -1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const item = items[active];
      if (item && !item.disabled) pick(item);
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  function pick(item: MenuItem) {
    close();
    onSelect?.(item.id, item);
  }

  const triggerProps = {
    ref: triggerRef,
    open,
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      if (open) close();
      else openWith(-1);
    },
    onKeyDown: onTriggerKeyDown,
    "aria-haspopup": "menu" as const,
    "aria-expanded": open,
  };

  return (
    <>
      {trigger ? (
        trigger(triggerProps)
      ) : (
        <button
          type="button"
          ref={triggerRef}
          aria-label={triggerLabel}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={triggerProps.onClick}
          onKeyDown={onTriggerKeyDown}
          className={cn(
            "grid size-[28px] shrink-0 place-items-center rounded-[8px]",
            "text-muted-foreground transition-colors hover:bg-accent hover:text-foreground/90",
            open && "bg-muted text-foreground/90",
            SQUIRCLE,
            FOCUS,
            className,
          )}
          style={{ transitionDuration: `${DURATION.fast}s` }}
        >
          <MoreHorizontal aria-hidden="true" className="size-4" />
        </button>
      )}

      <Portal>
        <AnimatePresence>
          {open && (
            <motion.div
              ref={listRef}
              role="menu"
              tabIndex={-1}
              aria-label={triggerLabel}
              onKeyDown={onListKeyDown}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: pos?.up ? 4 : -4 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: pos?.up ? 2 : -2 }}
              transition={{ duration: DURATION.base }}
              style={{
                position: "fixed",
                top: pos?.top ?? -9999,
                left: pos?.left ?? -9999,
                width,
                zIndex: LAYER.popover,
                fontFamily: FONT_STACK,
                transformOrigin: pos?.up ? "bottom right" : "top right",
                visibility: pos ? "visible" : "hidden",
              }}
              className={cn(
                "overflow-hidden rounded-[14px] bg-card p-[5px]",
                "shadow-[0_1px_2px_rgba(0,0,0,0.06),0_12px_32px_rgba(0,0,0,0.12)]",
                SQUIRCLE,
                EDGE,
                FOCUS,
              )}
            >
              {items.map((item, i) => {
                const Icon = item.icon;
                const rule = item.separatorBefore || (item.danger && i > 0 && !items[i - 1].danger);
                return (
                  <React.Fragment key={item.id}>
                    {rule && (
                      <div
                        aria-hidden="true"
                        className="my-[5px] h-px bg-foreground/5"
                      />
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      tabIndex={-1}
                      onMouseEnter={() => !item.disabled && setActive(i)}
                      onClick={(e) => {
                        e.stopPropagation();
                        pick(item);
                      }}
                      className={cn(
                        "flex w-full items-center gap-[9px] rounded-[9px] px-[9px] py-[7px] text-left",
                        "transition-colors",
                        SQUIRCLE,
                        item.disabled
                          ? "cursor-not-allowed text-muted-foreground/50"
                          : item.danger
                            ? cn(DANGER.text, active === i && DANGER.bg)
                            : cn(
                                "text-foreground/90",
                                active === i && "bg-muted",
                              ),
                      )}
                      style={{ transitionDuration: `${DURATION.fast}s` }}
                    >
                      {Icon && (
                        <Icon
                          aria-hidden
                          className={cn(
                            "size-[15px] shrink-0",
                            !item.danger && !item.disabled && "text-muted-foreground",
                          )}
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium" style={{ fontSize: TYPE.sub }}>
                          {item.label}
                        </span>
                        {item.hint && (
                          <span
                            className="mt-[1px] block truncate font-normal text-muted-foreground"
                            style={{ fontSize: TYPE.micro }}
                          >
                            {item.hint}
                          </span>
                        )}
                      </span>
                      {item.checked && (
                        <Check aria-hidden="true"className="size-[14px] shrink-0 text-muted-foreground" />
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>
    </>
  );
});

export default Menu;
