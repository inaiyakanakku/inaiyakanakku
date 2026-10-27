"use client";

import * as React from "react";
import { Crown } from "lucide-react";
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
   RoleChip

   What a person may do, as a label.

   Six components in this kit render a role, and before this file each of them
   would have carried its own copy of the labels, the tints and the rule about
   owners. That is exactly the drift the shared lib was created to stop: one
   component says "Can edit", the next says "Editor", and the buyer has to
   reconcile them.

   Two rules live here rather than in any component that uses it.

   Owner is a station, not a setting. It can be displayed but never offered in
   a picker, because the only honest way to move it is a transfer flow that
   states what the current owner loses. `ASSIGNABLE_ROLES` is what a menu is
   allowed to show; `ROLES` is what may be drawn.

   Role is never colour alone. Each chip carries its word, and the tint only
   ranks them — an admin badge that reads as "the blue one" is illegible to
   anyone who cannot separate the hues, and invisible in a screenshot.
   ========================================================================== */

/* ---------------------------------------------------------------- types -- */

/** Every role the kit knows about, most privileged first. */
export type Role = "owner" | "admin" | "member" | "viewer" | "guest";

/** Everything a picker may offer. Owner is deliberately absent. */
export type AssignableRole = Exclude<Role, "owner">;

export const ROLES: readonly Role[] = ["owner", "admin", "member", "viewer", "guest"] as const;

/**
 * What a role menu is allowed to contain.
 *
 * Owner is excluded on purpose: granting it silently would leave two owners or
 * none, and neither state has an obvious meaning. Transfer Ownership is the
 * component that changes it, and it asks for the workspace name to be typed.
 */
export const ASSIGNABLE_ROLES: readonly AssignableRole[] = [
  "admin",
  "member",
  "viewer",
  "guest",
] as const;

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
  guest: "Guest",
};

/**
 * One line each, for a picker or a tooltip. Written from the reader's side:
 * what this person can do, not which flag is set on the record.
 */
export const ROLE_HINT: Record<Role, string> = {
  owner: "Full control, including billing and transfer",
  admin: "Manage people and settings",
  member: "Create and edit, but not manage people",
  viewer: "Read and comment only",
  guest: "Outside the organisation, access expires",
};

/**
 * The chips are neutral, and rank by weight rather than by hue.
 *
 * The set uses colour semantically and sparingly — emerald for something
 * resolved, red for something destructive — never as chrome. A role is not a
 * status: nothing about being a Viewer is good or bad, so painting the four
 * of them four colours adds decoration and one more thing to learn. They rank
 * by how filled they are instead, which survives a greyscale screenshot and
 * does not compete with the one place colour has to be noticed.
 *
 * Owner is still separable at a glance, by the crown rather than by amber.
 * Guest is outlined rather than filled, so an outsider reads differently from
 * staff in a list without being a different colour.
 */
const TINT: Record<Role, string> = {
  owner: "bg-primary text-primary-foreground",
  admin: "bg-foreground/10 text-foreground",
  member: "bg-muted text-foreground/75",
  viewer: "bg-muted text-muted-foreground",
  guest:
    "bg-transparent text-muted-foreground ring-1 ring-inset ring-border",
};

const SIZES = {
  sm: { fontSize: TYPE.micro, padding: "1.5px 6px", radius: 6, icon: 10 },
  md: { fontSize: TYPE.chip, padding: "2.5px 7px", radius: 7, icon: 11 },
} as const;

export interface RoleChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  role: Role;
  /** `sm` for dense table rows, `md` for cards and dialogs. Default `md`. */
  size?: keyof typeof SIZES;
  /**
   * Draw the crown on an owner. Default true.
   *
   * Turn it off only where the crown already appears next to the name, so the
   * same fact is not stated twice in one row.
   */
  showOwnerMark?: boolean;
}

/* ------------------------------------------------------------ component -- */

export const RoleChip = React.forwardRef<HTMLSpanElement, RoleChipProps>(function RoleChip(
  { role, size = "md", showOwnerMark = true, className, style, ...rest },
  ref,
) {
  const s = SIZES[size];

  return (
    <span
      ref={ref}
      {...rest}
      className={cn(
        "inline-flex max-w-full items-center gap-1 whitespace-nowrap font-medium",
        SQUIRCLE,
        TINT[role],
        className,
      )}
      style={{ fontSize: s.fontSize, padding: s.padding, borderRadius: s.radius, ...style }}
    >
      {role === "owner" && showOwnerMark && (
        <Crown aria-hidden="true" style={{ width: s.icon, height: s.icon }} className="shrink-0" />
      )}
      <span className="truncate">{ROLE_LABEL[role]}</span>
    </span>
  );
});

export default RoleChip;
