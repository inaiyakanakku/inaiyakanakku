"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
 * Squircle corners — continuous curvature rather than a circular arc, the way
 * iOS and Figma draw them. Progressive: browsers without `corner-shape` fall
 * back to the plain rounded corner the radius already specifies.
 */
const SQUIRCLE = "[corner-shape:squircle]";

/**
 * The focus ring. Applied on `:focus-visible` only, so a mouse click never
 * paints a ring but a Tab key always does.
 */
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The default spring. Quick and slightly tight — it settles without a visible
 * bounce, which is what you want for anything that appears under the cursor.
 */
const SPRING = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.8,
} as const;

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


/* ==========================================================================
   Pagination

   Where you are in a long list, and how to move. The page numbers keep the
   first and last page and the neighbours of the current one, with an ellipsis
   for the gap, so the control never changes width as you page — a pager that
   grows and shrinks moves the Next button out from under the cursor.

     <Pagination page={page} pageCount={24} onPageChange={setPage} />
     <Pagination page={page} pageCount={24} onPageChange={setPage}
                 total={473} pageSize={20} />        // adds "41–60 of 473"

   It is a <nav> with a name, the current page is `aria-current="page"`, and
   Previous / Next are real buttons that disable at the ends. Below 640px the
   numbers give way to "Page 6 of 24" so the row never overflows a phone.

   Paging is animated: the filled current-page marker slides to the page you
   picked, and when the window of numbers shifts, each slot's number rolls
   in the direction you moved. Both are skipped under reduced motion.
   ========================================================================== */

/** Page numbers to show, with "gap" for an ellipsis. Always 7 slots when pageCount > 7. */
export function pageItems(page: number, pageCount: number, siblings = 1): Array<number | "gap"> {
  const slots = siblings * 2 + 5;
  if (pageCount <= slots) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const left = Math.max(page - siblings, 1);
  const right = Math.min(page + siblings, pageCount);
  const showLeftGap = left > 3;
  const showRightGap = right < pageCount - 2;
  if (!showLeftGap) {
    const count = siblings * 2 + 3;
    return [...Array.from({ length: count }, (_, i) => i + 1), "gap", pageCount];
  }
  if (!showRightGap) {
    const count = siblings * 2 + 3;
    return [1, "gap", ...Array.from({ length: count }, (_, i) => pageCount - count + i + 1)];
  }
  return [1, "gap", ...Array.from({ length: right - left + 1 }, (_, i) => left + i), "gap", pageCount];
}

export interface PaginationProps extends Omit<React.HTMLAttributes<HTMLElement>, "onChange"> {
  /** 1-based. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Total rows — with `pageSize`, shows "41–60 of 473". */
  total?: number;
  pageSize?: number;
  /** Pages either side of the current one. Default 1. */
  siblings?: number;
  /** Hide the numbers and show "Page 3 of 24" — for narrow spaces. */
  compact?: boolean;
  /** What is being paged, for the nav's name: "Invoices". */
  label?: string;
}

const CELL = cn(
  "inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-[9px] px-2 text-[13px] font-medium tabular-nums transition-colors",
  "text-foreground/80 hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
  FOCUS,
  SQUIRCLE,
);

export function Pagination({
  page,
  pageCount,
  onPageChange,
  total,
  pageSize,
  siblings = 1,
  compact = false,
  label = "Pagination",
  className,
  ...rest
}: PaginationProps) {
  const reduce = useReducedMotion();
  const marker = React.useId();
  /* Which way the last move went, so numbers roll the same way. */
  const last = React.useRef(page);
  const dir = page >= last.current ? 1 : -1;
  React.useEffect(() => {
    last.current = page;
  }, [page]);

  const go = (p: number) => onPageChange(Math.min(Math.max(1, p), Math.max(1, pageCount)));
  const from = total !== undefined && pageSize ? Math.min((page - 1) * pageSize + 1, total) : null;
  const to = total !== undefined && pageSize ? Math.min(page * pageSize, total) : null;
  const move = reduce ? { duration: 0 } : SPRING;
  const roll = reduce ? { duration: 0 } : { duration: 0.18, ease: [0.2, 0, 0, 1] as const };

  return (
    <nav aria-label={label} className={cn("flex flex-wrap items-center justify-between gap-3", className)} {...rest}>
      {from !== null ? (
        <p className="text-[13px] text-muted-foreground tabular-nums" aria-live="polite">
          {total === 0 ? "No results" : <><span className="text-foreground">{from}–{to}</span> of {total!.toLocaleString()}</>}
        </p>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-1">
        <button type="button" className={cn(CELL, "gap-1 pl-1.5")} onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="size-4" aria-hidden />
          <span className="max-sm:sr-only">Previous</span>
        </button>
        <span className={cn("px-2 text-[13px] text-muted-foreground tabular-nums", !compact && "sm:hidden")}>
          Page <span className="text-foreground">{page}</span> of {pageCount}
        </span>
        {!compact && (
          <ul className="flex items-center gap-1 max-sm:hidden">
            {/* Keyed by slot, not by number: the slots stay put and their
                numbers change, which is what lets both animate. */}
            {pageItems(page, pageCount, siblings).map((it, i) =>
              it === "gap" ? (
                <li key={`slot-${i}`} aria-hidden className="grid h-8 w-6 place-items-center text-[13px] text-muted-foreground">
                  …
                </li>
              ) : (
                <li key={`slot-${i}`}>
                  <button
                    type="button"
                    onClick={() => go(it)}
                    aria-current={it === page ? "page" : undefined}
                    aria-label={`Page ${it}`}
                    className={cn(
                      CELL,
                      "relative isolate",
                      it === page && "text-primary-foreground hover:bg-transparent hover:text-primary-foreground",
                    )}
                  >
                    {it === page && (
                      <motion.span
                        layoutId={marker}
                        transition={move}
                        aria-hidden
                        className={cn("absolute inset-0 -z-10 rounded-[9px] bg-primary", SQUIRCLE)}
                      />
                    )}
                    {/* The roll is clipped to the number, not the button, so the
                        marker can slide across buttons without being cut. */}
                    <span className="inline-grid overflow-hidden">
                    <AnimatePresence initial={false} mode="popLayout" custom={dir}>
                      <motion.span
                        key={it}
                        custom={dir}
                        variants={{
                          enter: (d: number) => ({ y: reduce ? 0 : 10 * d, opacity: 0 }),
                          center: { y: 0, opacity: 1 },
                          exit: (d: number) => ({ y: reduce ? 0 : -10 * d, opacity: 0 }),
                        }}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={roll}
                        className="inline-block"
                      >
                        {it}
                      </motion.span>
                    </AnimatePresence>
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
        <button type="button" className={cn(CELL, "gap-1 pr-1.5")} onClick={() => go(page + 1)} disabled={page >= pageCount} aria-label="Next page">
          <span className="max-sm:sr-only">Next</span>
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
