"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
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
   Tooltip

   A label for a control that only shows an icon.

   Three things it has to get right, all of which the hand-rolled `title`
   attribute gets wrong: it must appear fast enough to answer a hesitation but
   not so fast that sweeping the cursor across a toolbar sets off a chain of
   them; it must appear on keyboard focus, not only on hover, or the icon
   buttons are unlabelled for anyone using Tab; and it must not be clipped by
   the toolbar it lives in. Radix handles all three: the delay is paid once per
   group (wrap a toolbar in <TooltipProvider>), focus opens it, and it renders
   in a portal that flips to stay on screen.

     <Tooltip label="Zoom in" keys="⌘+">
       <IconButton label="Zoom in"><ZoomIn /></IconButton>
     </Tooltip>

   Without a provider above it, each Tooltip brings its own — it still works,
   it just pays the delay every time.
   ========================================================================== */

const ProviderPresent = React.createContext(false);

export function TooltipProvider({
  delayDuration = 400,
  skipDelayDuration = 500,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <ProviderPresent.Provider value={true}>
      <TooltipPrimitive.Provider delayDuration={delayDuration} skipDelayDuration={skipDelayDuration} {...props} />
    </ProviderPresent.Provider>
  );
}

export const TooltipRoot = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(function TooltipContent({ className, sideOffset = 6, style, ...props }, ref) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        collisionPadding={12}
        style={{ zIndex: 90, ...style }}
        className={cn(
          "pointer-events-none rounded-[7px] bg-primary px-2 py-1 text-[12px] leading-snug font-medium whitespace-nowrap text-primary-foreground",
          "shadow-[0_8px_20px_-8px_rgb(0_0_0/0.4)]",
          "motion-safe:data-[state=delayed-open]:animate-pop-in motion-safe:data-[state=instant-open]:animate-fade-in motion-safe:data-[state=closed]:animate-fade-out",
          "data-[side=bottom]:[--pop-y:-3px] data-[side=top]:[--pop-y:3px]",
          SQUIRCLE,
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
});

export interface TooltipProps {
  /** The label. Keep it to a few words — it is a name, not documentation. */
  label: React.ReactNode;
  /** The shortcut, shown dimmed after the label: "Zoom in ⌘+". */
  keys?: string;
  side?: "top" | "bottom" | "left" | "right";
  /** Delay before the first tooltip in a group, in ms. Used when no provider is present. */
  delay?: number;
  /** Start shown, until the pointer leaves it: for docs and previews. */
  defaultOpen?: boolean;
  /** Controlled open override (pass false to keep the trigger mounted but suppress opening). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional class override for TooltipContent (e.g. max-width wrapping for long field labels). */
  contentClassName?: string;
  children: React.ReactElement;
}

export function Tooltip({ label, keys, side = "top", delay = 400, defaultOpen, open, onOpenChange, contentClassName, children }: TooltipProps) {
  const hasProvider = React.useContext(ProviderPresent);
  const tip = (
    <TooltipPrimitive.Root open={open} onOpenChange={onOpenChange} defaultOpen={defaultOpen}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipContent side={side} className={contentClassName}>
        {label}
        {keys && <span className="ml-1.5 opacity-70">{keys}</span>}
      </TooltipContent>
    </TooltipPrimitive.Root>
  );
  return hasProvider ? tip : <TooltipProvider delayDuration={delay}>{tip}</TooltipProvider>;
}

export default Tooltip;
