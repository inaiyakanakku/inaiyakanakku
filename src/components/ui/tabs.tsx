"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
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
   Tabs

   Views of one thing, one at a time. Two looks, one behaviour:

     segmented   a pill track with a raised thumb — for switching the view of
                 a panel (Preview / Code, Month / Year)
     underline   a rule under the active tab — for page-level sections

   Arrow keys move between tabs and show the panel as they go, which is the
   Radix default and the right one for tabs whose panels are cheap to render.
   Pass `activationMode="manual"` to the root when a panel is expensive.
   ========================================================================== */

type Look = "segmented" | "underline";
const LookContext = React.createContext<Look>("segmented");

export const Tabs = TabsPrimitive.Root;

export interface TabsListProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> {
  variant?: Look;
}

export const TabsList = React.forwardRef<React.ElementRef<typeof TabsPrimitive.List>, TabsListProps>(
  function TabsList({ className, variant = "segmented", ...props }, ref) {
    return (
      <LookContext.Provider value={variant}>
        <TabsPrimitive.List
          ref={ref}
          data-variant={variant}
          className={cn(
            "inline-flex items-center",
            variant === "segmented"
              ? cn("h-9 gap-0.5 rounded-[10px] bg-muted p-1", SQUIRCLE)
              : "h-10 w-full gap-5 border-b border-border",
            className,
          )}
          {...props}
        />
      </LookContext.Provider>
    );
  },
);

export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(function TabsTrigger({ className, ...props }, ref) {
  const look = React.useContext(LookContext);
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 text-[13px] font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-150",
        "hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
        "[&_svg]:size-3.5 [&_svg]:shrink-0",
        look === "segmented"
          ? cn(
              "h-full rounded-[7px] px-2.5 text-foreground/70 transition-all",
              "hover:text-primary hover:bg-primary/5",
              "data-[state=active]:bg-gradient-to-r data-[state=active]:from-primary/18 data-[state=active]:via-primary/8 data-[state=active]:to-transparent data-[state=active]:text-primary data-[state=active]:font-semibold data-[state=active]:shadow-2xs",
              "dark:data-[state=active]:bg-foreground/12 dark:data-[state=active]:text-primary",
              SQUIRCLE,
            )
          : cn(
              "relative -mb-px h-full border-b-2 border-transparent px-2 text-muted-foreground transition-all",
              "hover:text-primary hover:bg-gradient-to-t hover:from-primary/10 hover:to-transparent",
              "data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-semibold data-[state=active]:bg-gradient-to-t data-[state=active]:from-primary/15 data-[state=active]:to-transparent",
            ),
        FOCUS,
        className,
      )}
      {...props}
    />
  );
});

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(function TabsContent({ className, ...props }, ref) {
  return <TabsPrimitive.Content ref={ref} className={cn("mt-3 outline-none", FOCUS, "rounded-[10px]", className)} {...props} />;
});

export default Tabs;
