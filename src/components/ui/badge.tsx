import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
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
   Badge

   A short label attached to something: a count, a plan, a state. Tones carry
   meaning, not decoration — `success`, `warning`, `destructive` and `info` are
   the four status colours from the theme, and `neutral` is the default for
   everything that is merely a fact.

   `dot` adds a leading status dot, for states that change ("Live", "Syncing").
   For billing and access states with a fixed vocabulary, StatusChip already
   knows the words; Badge is the open-ended version.
   ========================================================================== */

const TONE = {
  neutral: "bg-muted text-foreground/80",
  primary: "bg-primary text-primary-foreground",
  outline: "text-foreground/80 ring-1 ring-inset ring-border",
  success: "bg-success/8 text-success",
  warning: "bg-warning/8 text-warning",
  /* In dark the red is lifted toward white: #e5484d on its own tint falls under 4.5:1. */
  destructive: "bg-destructive/8 text-destructive dark:text-[color-mix(in_oklab,var(--destructive)_72%,white)]",
  /* 8%, not 10: at 10% the blue label falls just under 4.5:1 on its own tint. */
  info: "bg-info/8 text-info",
} as const;

const DOT: Record<keyof typeof TONE, string> = {
  neutral: "bg-muted-foreground",
  primary: "bg-primary-foreground",
  outline: "bg-muted-foreground",
  success: "bg-success",
  warning: "bg-warning-fill",
  destructive: "bg-destructive",
  info: "bg-info",
};

export type BadgeTone = keyof typeof TONE;

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: "sm" | "md";
  /** A leading dot in the tone's colour. */
  dot?: boolean;
  /** Render the child (a link, say) with badge styling. */
  asChild?: boolean;
}

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
  { tone = "neutral", size = "md", dot = false, asChild = false, className, children, ...props },
  ref,
) {
  const Comp = asChild ? Slot : "span";
  return (
    <Comp
      ref={ref}
      data-tone={tone}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 font-medium whitespace-nowrap",
        size === "sm" ? "h-[18px] rounded-[6px] px-1.5 text-[11px]" : "h-[21px] rounded-[7px] px-2 text-[12px]",
        "[&_svg]:size-3 [&_svg]:shrink-0",
        TONE[tone],
        SQUIRCLE,
        className,
      )}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {dot && <span aria-hidden className={cn("size-1.5 rounded-full", DOT[tone])} />}
          {children}
        </>
      )}
    </Comp>
  );
});

export default Badge;
