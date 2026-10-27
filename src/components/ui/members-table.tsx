"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, Crown, Minus, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  RoleChip,
  ROLE_LABEL,
  ASSIGNABLE_ROLES,
  type Role,
  type AssignableRole,
} from "@/components/ui/role-chip";
import { Menu } from "@/components/ui/menu";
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
 * The tray: a flat recess the cards rest in. #F0F0F0 in light; in dark it sits
 * below the page (#0E0E10), so it still reads as a well and the card, lighter
 * than both, lifts out of it. No outline: the cards draw the edges.
 */
const TRAY =
  "rounded-[26px] p-1.5 [corner-shape:squircle] bg-[var(--tray,#f0f0f0)] dark:bg-[var(--tray,#0e0e10)]";

/** The card resting in the tray: a hairline, a contact shadow and a short ambient one. */
const TRAY_CARD =
  "rounded-[20px] [corner-shape:squircle] bg-card ring-1 ring-border shadow-[0_1px_2px_rgb(0_0_0/0.05),0_4px_12px_-6px_rgb(0_0_0/0.08)] dark:shadow-[0_1px_2px_rgb(0_0_0/0.5),0_4px_12px_-6px_rgb(0_0_0/0.5)]";

/** The flat look: one card, hairline and contact shadow only. */
const FLAT_CARD =
  "overflow-hidden rounded-[22px] [corner-shape:squircle] bg-card ring-1 ring-border shadow-[0_1px_2px_rgb(0_0_0/0.05)] dark:shadow-[0_1px_2px_rgb(0_0_0/0.4)]";

/** The status strip: in the tray's margin when layered, the card's floor when flat. */
const STRIP = {
  layered: "flex min-h-11 items-center justify-between gap-3 px-3 pt-1.5 pb-0.5",
  flat: "flex min-h-11 items-center justify-between gap-3 border-t border-border/70 bg-foreground/[0.02] px-4 py-2",
} as const;

type Look = "layered" | "flat";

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
 * The softer spring, for larger surfaces where the default reads as abrupt:
 * panels sliding in, height changes, anything crossing more than ~200px.
 */
const SOFT = { type: "spring", stiffness: 300, damping: 30 } as const;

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

/**
 * Gold, for a paid standing — a premium seat, an upgraded plan, a customer on
 * the tier that pays for the product.
 *
 * It is `amber`, not `yellow`: yellow at this weight turns green against a
 * white ground and is illegible on it, while amber keeps a gold cast and holds
 * contrast at 11px. It is the third and last hue the set spends — red for
 * something wrong, emerald for something resolved, gold for something paid —
 * and like the other two it is allowed on exactly one element at a time.
 * Nothing structural is ever gold; a gold border or a gold panel reads as a
 * warning, which is the opposite of what a paid badge means.
 */
const PREMIUM = {
  text: "text-warning",
  bg: "bg-warning/10",
  edge: "ring-1 ring-inset ring-warning/20",
  solid: "bg-warning-fill text-warning-foreground hover:bg-warning-fill/90",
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
   MembersTable

   Everyone in the workspace, and the things you do to more than one of them
   at a time.

   A members table is where an admin goes when the job is plural: offboard the
   contractors, move the whole design team to Member, clear out everyone who
   never accepted. So the table is not the interesting part — the bulk bar is.

   And the bulk bar is where these interfaces fail. You tick twelve rows, pick
   "Change role → Viewer", and the product runs it against all twelve: ten
   succeed, the owner is silently skipped, and you are the twelfth so your own
   session just lost its admin rights. What you get is a red toast afterwards
   saying "10 of 12 updated", which tells you something went wrong but not
   what, and leaves you to work out which two by reading the table again.

   So this one states its refusals before it runs. Choosing an action does not
   perform it: it opens a confirm strip that names exactly who is excluded and
   why — the owner whose role only moves in a transfer, the row that is you —
   and gives the real count on the button. Nothing half-happens, and nothing
   is explained after the fact.

   The rest is ordinary table work done properly: search and filters narrow
   the same list the select-all applies to, so "select all" never quietly
   means "all two hundred" when you can see eleven; the header checkbox shows
   an indeterminate state; and rows are windowed so two hundred people scroll
   as cheaply as twelve.
   ========================================================================== */

/* ---------------------------------------------------------------- types -- */

export type MemberStatus = "active" | "pending" | "external" | "disabled";

export interface Member {
  id: string;
  name?: string;
  email: string;
  avatar?: string;
  role: Role;
  status?: MemberStatus;
  /** Free text: "Active 2 hours ago", "Joined Aug 2021". */
  lastActive?: string;
  /** The seat is on the paid plan. Drawn in gold. */
  premium?: boolean;
  /** Marks the signed-in person. They cannot bulk-act on themselves. */
  you?: boolean;
}

/** What a chosen bulk action would actually do, worked out before it runs. */
export interface BulkPlan {
  /** Rows the action applies to. */
  applies: Member[];
  /** Rows it refuses, each with the reason it refuses them. */
  refuses: { member: Member; reason: string }[];
  /** Seats returned to the plan if this runs. */
  seatsFreed: number;
}

export interface MembersTableProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "onSelect"> {
  members?: Member[];
  /** Rows rendered at once. Raise it only if you have measured. Default 12. */
  pageSize?: number;
  /** Runs after the confirm strip, with the rows that survived the refusals. */
  onBulkRole?: (ids: string[], role: AssignableRole) => void;
  onBulkRemove?: (ids: string[]) => void;
  onRowMenu?: (id: string, action: string) => void;
  /** Layered puts search and filters in the tray, the table on the card and the count in the strip. Flat is one card. */
  look?: Look;
}

/* -------------------------------------------------------------- helpers -- */

const ROW_H = 56;

const STATUS_LABEL: Record<MemberStatus, string> = {
  active: "Active",
  pending: "Invited",
  external: "External",
  disabled: "Suspended",
};

function nameOf(m: Member) {
  if (m.name?.trim()) return m.name;
  const local = m.email.slice(0, m.email.indexOf("@"));
  if (!local) return m.email;
  return local
    .replace(/[._-]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Work out what a role change would really do.
 *
 * Every refusal here is a rule that exists somewhere in the product anyway —
 * the difference is that the reviewer reads it before pressing the button
 * rather than after. `already` is included on purpose: an action that reports
 * "12 updated" when four were already Viewer is lying about its own effect.
 */
function planRoleChange(selected: Member[], role: AssignableRole): BulkPlan {
  const applies: Member[] = [];
  const refuses: BulkPlan["refuses"] = [];

  for (const m of selected) {
    if (m.role === "owner") {
      refuses.push({ member: m, reason: "the owner's role only moves in a transfer" });
    } else if (m.you) {
      refuses.push({ member: m, reason: "you cannot change your own role" });
    } else if (m.role === role) {
      refuses.push({ member: m, reason: `already ${ROLE_LABEL[role]}` });
    } else {
      applies.push(m);
    }
  }

  return { applies, refuses, seatsFreed: 0 };
}

function planRemove(selected: Member[]): BulkPlan {
  const applies: Member[] = [];
  const refuses: BulkPlan["refuses"] = [];

  for (const m of selected) {
    if (m.role === "owner") {
      refuses.push({ member: m, reason: "the owner cannot be removed" });
    } else if (m.you) {
      refuses.push({ member: m, reason: "you cannot remove yourself" });
    } else {
      applies.push(m);
    }
  }

  /* A suspended person already gave their seat back, so removing them frees
     nothing. Saying "12 seats freed" when it is 9 is the same class of lie as
     "12 updated". */
  const seatsFreed = applies.filter((m) => m.status !== "disabled").length;
  return { applies, refuses, seatsFreed };
}

/**
 * One sentence naming the refusals.
 *
 * Grouped by reason rather than listed per person, because "Sarah Anderson,
 * Michael Carter and 3 others were skipped" tells the reader who but not why,
 * and why is the part they can act on.
 */
function refusalSentence(refuses: BulkPlan["refuses"]) {
  if (refuses.length === 0) return null;

  const byReason = new Map<string, Member[]>();
  for (const r of refuses) {
    if (!byReason.has(r.reason)) byReason.set(r.reason, []);
    byReason.get(r.reason)!.push(r.member);
  }

  const parts = [...byReason.entries()].map(([reason, people]) => {
    const who =
      people.length === 1
        ? nameOf(people[0])
        : `${people.length} people`;
    return `${who} — ${reason}`;
  });

  return parts.join("; ");
}

/* ------------------------------------------------------------- checkbox -- */

function Checkbox({
  checked,
  indeterminate,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}) {
  const on = checked || indeterminate;

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className={cn(
        "grid size-[16px] shrink-0 place-items-center rounded-[5px] transition-colors",
        on
          ? "bg-primary text-primary-foreground"
          : "ring-1 ring-inset ring-input hover:ring-input",
        disabled && "cursor-not-allowed opacity-35 hover:ring-input",
        SQUIRCLE,
        FOCUS,
      )}
      style={{ transitionDuration: `${DURATION.fast}s` }}
    >
      {indeterminate ? (
        <Minus aria-hidden="true" className="size-[11px]" strokeWidth={3} />
      ) : checked ? (
        <Check aria-hidden="true" className="size-[11px]" strokeWidth={3} />
      ) : null}
    </button>
  );
}

/* --------------------------------------------------------------- filter -- */

function FilterButton({
  label,
  active,
  items,
  onSelect,
}: {
  label: string;
  active: boolean;
  items: { id: string; label: string; checked: boolean }[];
  onSelect: (id: string) => void;
}) {
  return (
    <Menu
      align="start"
      width={196}
      items={items}
      onSelect={onSelect}
      trigger={({ ref, open, onClick, onKeyDown }) => (
        <button
          ref={ref}
          type="button"
          onClick={onClick}
          onKeyDown={onKeyDown}
          aria-haspopup="menu"
          aria-expanded={open}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] px-2.5 font-medium transition-colors",
            active || open
              ? "bg-muted text-foreground"
              : "text-foreground/75 hover:bg-accent",
            EDGE,
            SQUIRCLE,
            FOCUS,
          )}
          style={{ fontSize: TYPE.dense }}
        >
          <SlidersHorizontal aria-hidden="true" className="size-[13px] opacity-60" />
          {label}
          <ChevronDown
            aria-hidden="true"
            className={cn("size-3 opacity-50 transition-transform", open && "rotate-180")}
          />
        </button>
      )}
    />
  );
}

/* ------------------------------------------------------------ component -- */

type Pending =
  | { kind: "role"; role: AssignableRole; plan: BulkPlan }
  | { kind: "remove"; plan: BulkPlan }
  | null;

export const MembersTable = React.forwardRef<HTMLDivElement, MembersTableProps>(
  function MembersTable(
    { members = [], pageSize = 12, onBulkRole, onBulkRemove, onRowMenu, look = "layered", className, style, ...rest },
    ref,
  ) {
    const reduce = useReducedMotion();

    const [query, setQuery] = React.useState("");
    const [roleFilter, setRoleFilter] = React.useState<Role | "all">("all");
    const [statusFilter, setStatusFilter] = React.useState<MemberStatus | "all">("all");
    const [selected, setSelected] = React.useState<Set<string>>(new Set());
    const [pending, setPending] = React.useState<Pending>(null);
    const [scrollTop, setScrollTop] = React.useState(0);

    /* Filters and search narrow one list, and everything downstream — the
       select-all, the counts, the bulk plan — reads that same list. The bug
       this avoids is the classic one: "select all" quietly meaning all two
       hundred rows while the reader can see eleven. */
    const visible = React.useMemo(() => {
      const q = query.trim().toLowerCase();
      return members.filter((m) => {
        if (roleFilter !== "all" && m.role !== roleFilter) return false;
        if (statusFilter !== "all" && (m.status ?? "active") !== statusFilter) return false;
        if (!q) return true;
        return nameOf(m).toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
      });
    }, [members, query, roleFilter, statusFilter]);

    /* A selection outlives the filter that made it, which surprises people:
       narrow to Guests, tick four, clear the filter, press Remove, and two
       admins go with them. So selection is intersected with what is on
       screen before anything acts on it. */
    const selectedVisible = React.useMemo(
      () => visible.filter((m) => selected.has(m.id)),
      [visible, selected],
    );

    const allVisibleSelected = visible.length > 0 && selectedVisible.length === visible.length;
    const someVisibleSelected = selectedVisible.length > 0 && !allVisibleSelected;

    function toggleAll() {
      setPending(null);
      setSelected((prev) => {
        const next = new Set(prev);
        if (allVisibleSelected) visible.forEach((m) => next.delete(m.id));
        else visible.forEach((m) => next.add(m.id));
        return next;
      });
    }

    function toggleOne(id: string) {
      setPending(null);
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    }

    function clearSelection() {
      setSelected(new Set());
      setPending(null);
    }

    function runPending() {
      if (!pending) return;
      const ids = pending.plan.applies.map((m) => m.id);
      if (pending.kind === "role") onBulkRole?.(ids, pending.role);
      else onBulkRemove?.(ids);
      clearSelection();
    }

    /* Windowing. Rows are a fixed height on purpose — a table whose rows grow
       to fit their content cannot be windowed without measuring every row,
       and measuring every row is the thing windowing exists to avoid. */
    const start = Math.max(0, Math.floor(scrollTop / ROW_H) - 2);
    const end = Math.min(visible.length, start + pageSize + 4);
    const slice = visible.slice(start, end);

    const bulkOpen = selectedVisible.length > 0;

    const tray = look === "layered";

    return (
      <div
        ref={ref}
        {...rest}
        style={{ fontFamily: FONT_STACK, ...style }}
        data-look={look}
        className={cn("flex w-full max-w-[640px] flex-col text-foreground antialiased", tray ? TRAY : FLAT_CARD, className)}
      >
        {/* --------------------------------------------------- toolbar -- */}
        <div className={cn("flex flex-wrap items-center gap-2", tray ? "px-1 pt-0.5 pb-2" : "border-b border-border/60 px-3 py-2.5")}>
          <label className="relative flex h-8 min-w-[160px] flex-1 items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 size-[14px] text-muted-foreground"
            />
            <span className="sr-only">Search people</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email"
              className={cn(
                "h-8 w-full rounded-[10px] pr-2.5 pl-8 text-foreground",
                tray ? "bg-card ring-1 ring-border" : "bg-foreground/5",
                "placeholder:text-muted-foreground",
                SQUIRCLE,
                FOCUS,
              )}
              style={{ fontSize: TYPE.dense }}
            />
          </label>

          <FilterButton
            label={roleFilter === "all" ? "Role" : ROLE_LABEL[roleFilter]}
            active={roleFilter !== "all"}
            onSelect={(id) => setRoleFilter(id as Role | "all")}
            items={[
              { id: "all", label: "Any role", checked: roleFilter === "all" },
              ...(["owner", ...ASSIGNABLE_ROLES] as Role[]).map((r) => ({
                id: r,
                label: ROLE_LABEL[r],
                checked: roleFilter === r,
              })),
            ]}
          />

          <FilterButton
            label={statusFilter === "all" ? "Status" : STATUS_LABEL[statusFilter]}
            active={statusFilter !== "all"}
            onSelect={(id) => setStatusFilter(id as MemberStatus | "all")}
            items={[
              { id: "all", label: "Any status", checked: statusFilter === "all" },
              ...(Object.keys(STATUS_LABEL) as MemberStatus[]).map((s) => ({
                id: s,
                label: STATUS_LABEL[s],
                checked: statusFilter === s,
              })),
            ]}
          />
        </div>

        <div className={cn(tray && TRAY_CARD, tray && "overflow-hidden")}>
        {/* ------------------------------------------------- bulk bar -- */}
        <AnimatePresence initial={false}>
          {bulkOpen && (
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, height: "auto" }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={SOFT}
              className="overflow-hidden border-b border-border/60 bg-foreground/5"
            >
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <span
                  className="font-medium text-foreground tabular-nums"
                  style={{ fontSize: TYPE.dense }}
                >
                  {selectedVisible.length} selected
                </span>

                <Menu
                  align="start"
                  width={244}
                  items={ASSIGNABLE_ROLES.map((r) => ({ id: r, label: `Change to ${ROLE_LABEL[r]}` }))}
                  onSelect={(id) =>
                    setPending({
                      kind: "role",
                      role: id as AssignableRole,
                      plan: planRoleChange(selectedVisible, id as AssignableRole),
                    })
                  }
                  trigger={({ ref: r, open, onClick, onKeyDown }) => (
                    <button
                      ref={r}
                      type="button"
                      onClick={onClick}
                      onKeyDown={onKeyDown}
                      aria-haspopup="menu"
                      aria-expanded={open}
                      className={cn(
                        "inline-flex h-7 items-center gap-1 rounded-[9px] bg-card px-2.5 font-medium text-foreground/90",
                        "transition-colors hover:bg-accent",
                        EDGE,
                        SQUIRCLE,
                        FOCUS,
                      )}
                      style={{ fontSize: TYPE.chip }}
                    >
                      Change role
                      <ChevronDown
                        aria-hidden="true"
                        className={cn("size-3 opacity-50 transition-transform", open && "rotate-180")}
                      />
                    </button>
                  )}
                />

                <button
                  type="button"
                  onClick={() => setPending({ kind: "remove", plan: planRemove(selectedVisible) })}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[9px] px-2.5 font-medium transition-colors",
                    DANGER.text,
                    "hover:bg-destructive/10",
                    SQUIRCLE,
                    FOCUS,
                  )}
                  style={{ fontSize: TYPE.chip }}
                >
                  <Trash2 aria-hidden="true" className="size-[13px]" />
                  Remove
                </button>

                <button
                  type="button"
                  onClick={clearSelection}
                  className={cn(
                    "ml-auto inline-flex h-7 items-center gap-1 rounded-[9px] px-2 text-muted-foreground transition-colors",
                    "hover:text-foreground",
                    SQUIRCLE,
                    FOCUS,
                  )}
                  style={{ fontSize: TYPE.chip }}
                >
                  <X aria-hidden="true" className="size-[13px]" />
                  Clear
                </button>
              </div>

              {/* The confirm strip. This is the component's argument: the
                  action has not run, and everything it will refuse is named
                  here, with the true count on the button. */}
              <AnimatePresence initial={false}>
                {pending && (
                  <motion.div
                    initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    animate={reduce ? { opacity: 1 } : { opacity: 1, height: "auto" }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    transition={SOFT}
                    className="overflow-hidden border-t border-border/60"
                  >
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-2 px-3 py-2.5">
                      <div className="flex min-w-[220px] flex-1 flex-col gap-1">
                        <span
                          className="font-medium text-foreground"
                          style={{ fontSize: TYPE.dense }}
                        >
                          {pending.kind === "role"
                            ? `Change ${pending.plan.applies.length} to ${ROLE_LABEL[pending.role]}`
                            : `Remove ${pending.plan.applies.length} from the workspace`}
                          {pending.kind === "remove" && pending.plan.seatsFreed > 0 && (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · frees {pending.plan.seatsFreed}{" "}
                              {pending.plan.seatsFreed === 1 ? "seat" : "seats"}
                            </span>
                          )}
                        </span>

                        {pending.plan.refuses.length > 0 && (
                          <span
                            className="text-muted-foreground"
                            style={{ fontSize: TYPE.meta }}
                          >
                            Skips {pending.plan.refuses.length}:{" "}
                            {refusalSentence(pending.plan.refuses)}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPending(null)}
                          className={cn(
                            "h-7 rounded-[9px] px-2.5 font-medium text-muted-foreground transition-colors",
                            "hover:text-foreground",
                            SQUIRCLE,
                            FOCUS,
                          )}
                          style={{ fontSize: TYPE.chip }}
                        >
                          Cancel
                        </button>

                        <button
                          type="button"
                          disabled={pending.plan.applies.length === 0}
                          onClick={runPending}
                          className={cn(
                            "h-7 rounded-[9px] px-3 font-medium transition-colors",
                            pending.plan.applies.length === 0
                              ? "cursor-not-allowed bg-muted text-muted-foreground"
                              : pending.kind === "remove"
                                ? DANGER.solid
                                : "bg-primary text-primary-foreground hover:bg-primary/90",
                            SQUIRCLE,
                            FOCUS,
                          )}
                          style={{ fontSize: TYPE.chip }}
                        >
                          {pending.plan.applies.length === 0
                            ? "Nothing to do"
                            : `${pending.kind === "remove" ? "Remove" : "Apply to"} ${pending.plan.applies.length}`}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ---------------------------------------------------- header -- */}
        <div
          className={cn(
            "flex items-center gap-3 border-b border-border/60 px-3 py-2",
            "font-medium text-muted-foreground",
          )}
          style={{ fontSize: TYPE.meta }}
        >
          <Checkbox
            checked={allVisibleSelected}
            indeterminate={someVisibleSelected}
            disabled={visible.length === 0}
            label={allVisibleSelected ? "Clear selection" : "Select all shown"}
            onChange={toggleAll}
          />
          <span className="min-w-0 flex-[2.6]">Person</span>
          <span className="hidden w-[92px] shrink-0 sm:block">Role</span>
          <span className="hidden w-[84px] shrink-0 sm:block">Status</span>
          <span className="hidden w-[132px] shrink-0 md:block">Last active</span>
          <span className="w-[28px] shrink-0" aria-hidden="true" />
        </div>

        {/* ------------------------------------------------------ rows -- */}
        {visible.length === 0 ? (
          <div
            className="px-3 py-10 text-center text-muted-foreground"
            style={{ fontSize: TYPE.sub }}
          >
            Nobody matches that. Clear the search or the filters to see everyone.
          </div>
        ) : (
          <div
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            className="overflow-y-auto"
            style={{ maxHeight: pageSize * ROW_H }}
          >
            <div style={{ height: visible.length * ROW_H, position: "relative" }}>
              <div style={{ transform: `translateY(${start * ROW_H}px)` }}>
                {slice.map((m) => {
                  const status = m.status ?? "active";
                  const label = nameOf(m);
                  /* The owner and you are tickable like anyone else. The
                     alternative — disabling those checkboxes — puts the
                     rules in two places, and the one in the table cannot say
                     why. Selection stays dumb; the confirm strip is the only
                     thing that knows what is allowed, and it explains itself. */
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        "flex items-center gap-3 border-b border-border/40 px-3 last:border-0",
                        "transition-colors hover:bg-accent",
                        selected.has(m.id) && "bg-foreground/5",
                      )}
                      style={{ height: ROW_H }}
                    >
                      <Checkbox
                        checked={selected.has(m.id)}
                        label={`Select ${label}`}
                        onChange={() => toggleOne(m.id)}
                      />

                      <div className="flex min-w-0 flex-[2.6] items-center gap-2.5">
                        <Avatar
                          seed={m.email}
                          src={m.avatar}
                          name={label}
                          size={28}
                          className={status === "pending" || status === "disabled" ? "opacity-60" : undefined}
                        />
                        <div className="flex min-w-0 flex-col">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="truncate font-medium text-foreground"
                              style={{ fontSize: TYPE.sub }}
                            >
                              {label}
                            </span>
                            {m.you && (
                              <span
                                className="shrink-0 text-muted-foreground"
                                style={{ fontSize: TYPE.micro }}
                              >
                                you
                              </span>
                            )}
                            {m.role === "owner" && (
                              <Crown
                                aria-label="Owner"
                                className="size-[12px] shrink-0 text-muted-foreground"
                              />
                            )}
                            {m.premium && (
                              <span
                                className={cn(
                                  "shrink-0 rounded-full px-[5px] py-[1px] font-medium",
                                  PREMIUM.bg,
                                  PREMIUM.text,
                                )}
                                style={{ fontSize: TYPE.micro }}
                              >
                                Premium
                              </span>
                            )}
                          </span>
                          <span
                            className="truncate text-muted-foreground"
                            style={{ fontSize: TYPE.micro }}
                          >
                            {m.email}
                          </span>
                        </div>
                      </div>

                      <span className="hidden w-[92px] shrink-0 sm:block">
                        <RoleChip role={m.role} size="sm" showOwnerMark={false} />
                      </span>

                      <span
                        className={cn(
                          "hidden w-[84px] shrink-0 sm:block",
                          status === "disabled"
                            ? DANGER.text
                            : "text-muted-foreground",
                        )}
                        style={{ fontSize: TYPE.micro }}
                      >
                        {STATUS_LABEL[status]}
                      </span>

                      <span
                        className="hidden w-[132px] shrink-0 truncate text-muted-foreground md:block"
                        style={{ fontSize: TYPE.micro }}
                      >
                        {m.lastActive ?? "—"}
                      </span>

                      <span className="w-[28px] shrink-0">
                        {!m.you && m.role !== "owner" && (
                          <Menu
                            width={216}
                            triggerLabel={`Options for ${label}`}
                            onSelect={(id) => onRowMenu?.(m.id, id)}
                            items={[
                              { id: "profile", label: "View profile" },
                              { id: "copy-email", label: "Copy email address" },
                              { id: "change-role", label: "Change role…" },
                              { id: "remove", label: "Remove from workspace", danger: true },
                            ]}
                          />
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        </div>

        {/* The strip: how many, and how many the filters leave. */}
        <div className={STRIP[look]}>
          <span className="min-w-0 truncate tabular-nums text-muted-foreground" style={{ fontSize: TYPE.dense }}>
            {visible.length === members.length
              ? `${members.length} ${members.length === 1 ? "person" : "people"}`
              : `${visible.length} of ${members.length} people`}
            {selectedVisible.length > 0 && ` · ${selectedVisible.length} selected`}
          </span>
        </div>
      </div>
    );
  },
);

export default MembersTable;
