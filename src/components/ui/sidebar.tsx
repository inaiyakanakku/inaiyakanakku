"use client";

import * as React from "react";
import { PanelLeft } from "lucide-react";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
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
   Sidebar

   The app's primary navigation: a header (workspace or logo), groups of links,
   a footer (the signed-in person). Collapses to an icon rail, and in the rail
   every item keeps its name as a tooltip — an icon without a label is a guess.

     <Sidebar collapsed={rail} onCollapsedChange={setRail}
              header={<TeamSwitcher />} footer={<Account />}>
       <SidebarGroup label="Workspace">
         <SidebarItem icon={<Home />} href="/" active>Overview</SidebarItem>
         <SidebarItem icon={<Inbox />} href="/inbox" badge={3}>Inbox</SidebarItem>
       </SidebarGroup>
     </Sidebar>

   Items are links (`href`) or buttons (`onClick`); the active one carries
   `aria-current="page"`. Bring your router's Link through `asChild`-style
   `render` so client navigation still works.

   Sizing: 240px wide, 60px as a rail; change them with `width` and
   `railWidth`. It fills its parent's height (h-full), so put it in a
   full-height layout. The body scrolls; pass `flush` when a child scrolls
   itself (Conversation History), so there is one scrollbar and no padding.

   On phones, render the same content in SidebarDrawer, which slides in
   from the left and closes when an item is chosen:

     <div className="hidden md:block h-full"><Sidebar …>{nav}</Sidebar></div>
     <SidebarDrawer open={menu} onOpenChange={setMenu} …>{nav}</SidebarDrawer>
   ========================================================================== */

export type SidebarActiveStyle =
  | 'left-curve-gradient'
  | 'gradient-curved-bar'
  | 'soft-pill'
  | 'solid-pill'
  | 'border-bar'
  | 'floating-bar'
  | 'gradient-glow'
  | 'accent-dot'
  | 'elevated-card'
  | 'outline'
  | 'capsule-full';
export type SidebarHoverStyle =
  | 'left-curve-gradient'
  | 'gradient-curved-bar'
  | 'soft-pill'
  | 'solid-pill'
  | 'border-bar'
  | 'floating-bar'
  | 'gradient-glow'
  | 'accent-dot'
  | 'elevated-card'
  | 'outline'
  | 'capsule-full'
  | 'theme'
  | 'subtle'
  | 'bordered'
  | 'glow'
  | 'custom';
export type SidebarIconStyle = 'themed' | 'semantic' | 'monochrome' | 'subtle';
export type SidebarHeaderStyle = 'line' | 'badge' | 'card' | 'subtle';

export interface SidebarHoverOption {
  id: SidebarHoverStyle;
  name: string;
  sub: string;
}

export const SIDEBAR_HOVER_STYLE_OPTIONS: SidebarHoverOption[] = [
  { id: 'left-curve-gradient', name: 'Left Curve Highlight in Gradient Mode', sub: 'Curved edge left bar with horizontal theme gradient wash' },
  { id: 'gradient-curved-bar', name: 'Theme Gradient Bar with Curved edge bar', sub: 'Curved edge accent bar with horizontal theme gradient wash' },
  { id: 'theme', name: 'Theme Matched (Default)', sub: 'Matches active theme primary color' },
  { id: 'subtle', name: 'Subtle Neutral', sub: 'Clean slate/gray wash' },
  { id: 'bordered', name: 'Left Accent Line', sub: 'Themed left strip on hover' },
  { id: 'glow', name: 'Soft Glow', sub: 'Elevated contrast wash' },
  { id: 'custom', name: 'Custom Accent', sub: 'Choose your own hover color' },
];

export interface SidebarActiveOption {
  id: SidebarActiveStyle;
  name: string;
  preview: string;
  sub: string;
}

export const SIDEBAR_ACTIVE_STYLE_OPTIONS: SidebarActiveOption[] = [
  {
    id: 'left-curve-gradient',
    name: 'Left Curve Highlight in Gradient Mode',
    preview: 'border-l-[3.5px] border-primary bg-gradient-to-r from-primary/22 via-primary/10 to-transparent text-primary font-semibold',
    sub: 'Curved edge bar with gradient mode',
  },
  {
    id: 'gradient-curved-bar',
    name: 'Theme Gradient Bar with Curved edge bar',
    preview: "relative pl-3.5 before:content-[''] before:absolute before:left-0.5 before:top-1 before:bottom-1 before:w-1.5 before:rounded-full before:bg-primary bg-gradient-to-r from-primary/22 via-primary/10 to-transparent text-primary font-semibold",
    sub: 'Curved edge bar with theme gradient',
  },
  {
    id: 'gradient-glow',
    name: 'Theme Gradient Bar (Default)',
    preview: "relative pl-3.5 before:content-[''] before:absolute before:left-1 before:top-1.5 before:bottom-1.5 before:w-1.5 before:rounded-full before:bg-primary bg-gradient-to-r from-primary/20 via-primary/10 to-transparent text-primary font-semibold",
    sub: 'Rounded capsule & theme wash',
  },
  {
    id: 'soft-pill',
    name: 'Soft Pill',
    preview: 'bg-primary/10 text-primary font-semibold',
    sub: 'Subtle & modern',
  },
  {
    id: 'solid-pill',
    name: 'Solid Pill',
    preview: 'bg-primary text-primary-foreground font-semibold shadow-xs',
    sub: 'Vibrant highlight',
  },
  {
    id: 'border-bar',
    name: 'Left Bar',
    preview: 'border-l-[3.5px] border-primary bg-primary/10 text-primary font-semibold',
    sub: 'Curved edge bar',
  },
  {
    id: 'floating-bar',
    name: 'Floating Pill',
    preview: "relative pl-4 before:content-[''] before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-primary bg-primary/10 text-primary font-semibold",
    sub: 'Detached vertical pill',
  },
  {
    id: 'accent-dot',
    name: 'Accent Dot',
    preview: "relative pl-4 before:content-[''] before:absolute before:left-2 before:top-1/2 before:-translate-y-1/2 before:size-1.5 before:rounded-full before:bg-primary bg-primary/10 text-primary font-semibold",
    sub: 'Minimal glowing dot',
  },
  {
    id: 'elevated-card',
    name: 'Elevated Card',
    preview: 'bg-card text-foreground font-semibold shadow-xs border border-border/80 ring-1 ring-primary/25',
    sub: 'Floating crisp card',
  },
  {
    id: 'outline',
    name: 'Outline',
    preview: 'border border-primary/40 bg-primary/5 text-primary font-semibold',
    sub: 'Minimal stroke',
  },
  {
    id: 'capsule-full',
    name: 'Capsule',
    preview: 'rounded-full bg-primary/12 text-primary font-semibold',
    sub: 'Full rounded pill',
  },
];

interface SidebarCustomizationContextType {
  activeStyle?: SidebarActiveStyle;
  hoverStyle?: SidebarHoverStyle;
  iconStyle?: SidebarIconStyle;
  showGroupLabels?: boolean;
  headerStyle?: SidebarHeaderStyle;
}

const CustomizationContext = React.createContext<SidebarCustomizationContextType>({
  activeStyle: 'left-curve-gradient',
  hoverStyle: 'left-curve-gradient',
  iconStyle: 'themed',
  showGroupLabels: true,
  headerStyle: 'line',
});

const CollapsedContext = React.createContext(false);

export interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  /** Accessible name for the nav. Default "Main". The sidebar itself is "<label> sidebar". */
  label?: string;
  /** Width when expanded, in px. Default 240. */
  width?: number;
  /** Width as an icon rail, in px. Default 60. */
  railWidth?: number;
  /** The body neither pads nor scrolls: for one child that scrolls itself. */
  flush?: boolean;
  /** Classes for the body that holds the children. */
  bodyClassName?: string;
  activeStyle?: SidebarActiveStyle;
  hoverStyle?: SidebarHoverStyle;
  iconStyle?: SidebarIconStyle;
  showGroupLabels?: boolean;
  headerStyle?: SidebarHeaderStyle;
}

export function Sidebar({
  collapsed = false,
  onCollapsedChange,
  header,
  footer,
  label = "Main",
  width = 240,
  railWidth = 60,
  flush = false,
  bodyClassName,
  className,
  style,
  activeStyle = 'gradient-glow',
  hoverStyle = 'theme',
  iconStyle = 'semantic',
  showGroupLabels = true,
  headerStyle = 'line',
  children,
  ...rest
}: SidebarProps) {
  return (
    <TooltipProvider delayDuration={200}>
      <CollapsedContext.Provider value={collapsed}>
        <CustomizationContext.Provider value={{ activeStyle, hoverStyle, iconStyle, showGroupLabels, headerStyle }}>
        <aside
          aria-label={`${label} sidebar`}
          data-collapsed={collapsed || undefined}
          style={{ "--sidebar-width": `${width}px`, "--sidebar-rail": `${railWidth}px`, ...style } as React.CSSProperties}
          className={cn(
            "flex h-full shrink-0 flex-col bg-[var(--sidebar-bg,var(--card))] text-foreground transition-[width] duration-200 ease-out",
            collapsed ? "w-[var(--sidebar-rail)]" : "w-[var(--sidebar-width)]",
            className,
          )}
          {...rest}
        >
          {(header || onCollapsedChange) && (
            <div className={cn("flex shrink-0 items-center gap-2 p-2.5", collapsed && "flex-col")}>
              {header && <div className={cn("min-w-0", !collapsed && "flex-1")}>{header}</div>}
              {onCollapsedChange && (
                <Tooltip label={collapsed ? "Expand sidebar" : "Collapse sidebar"} side="right">
                  <button
                    type="button"
                    onClick={() => onCollapsedChange(!collapsed)}
                    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    aria-expanded={!collapsed}
                    className={cn(
                      "grid size-8 shrink-0 cursor-pointer place-items-center rounded-[9px] text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover,var(--accent))] hover:text-foreground",
                      FOCUS,
                    )}
                  >
                    <PanelLeft className="size-4" aria-hidden />
                  </button>
                </Tooltip>
              )}
            </div>
          )}
          <nav
            aria-label={label}
            className={cn(
              "min-h-0 flex-1",
              flush ? "flex flex-col overflow-hidden" : "overflow-y-auto overflow-x-hidden px-2.5 pb-2.5",
              bodyClassName,
            )}
          >
            {children}
          </nav>
          {footer && <div className="shrink-0 p-2.5">{footer}</div>}
        </aside>
        </CustomizationContext.Provider>
      </CollapsedContext.Provider>
    </TooltipProvider>
  );
}

export interface SidebarDrawerProps extends Omit<SidebarProps, "collapsed" | "onCollapsedChange"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Close when an item is chosen. Default true. */
  closeOnSelect?: boolean;
}

/**
 * The sidebar for small screens: the same header, items and footer in a
 * drawer from the left. Choosing an item closes it.
 */
export function SidebarDrawer({ open, onOpenChange, closeOnSelect = true, label = "Main", width = 280, className, ...props }: SidebarDrawerProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        side="left"
        title={label}
        hideTitle
        bodyClassName="p-0 overflow-hidden"
        style={{ width, maxWidth: "85vw" }}
        onClickCapture={(e) => {
          if (closeOnSelect && (e.target as HTMLElement).closest("[data-sidebar-item]")) onOpenChange(false);
        }}
      >
        <Sidebar label={label} width={width} className={cn("w-full", className)} {...props} />
      </DrawerContent>
    </Drawer>
  );
}

export function SidebarGroup({ label, className, children, ...rest }: React.HTMLAttributes<HTMLDivElement> & { label?: string }) {
  const collapsed = React.useContext(CollapsedContext);
  const { showGroupLabels, headerStyle = 'line' } = React.useContext(CustomizationContext);
  const id = React.useId();

  return (
    <div
      role="group"
      aria-labelledby={label ? id : undefined}
      className={cn(
        "mt-4 first:mt-1 pt-3.5 first:pt-0 border-t border-border/50 first:border-t-0",
        className,
      )}
      {...rest}
    >
      {/* Visual separator in collapsed rail */}
      {collapsed && (
        <div className="w-5 h-px bg-border/60 mx-auto my-2.5 first:hidden" aria-hidden />
      )}

      {/* Expanded group header */}
      {label && showGroupLabels !== false && (
        <div
          id={id}
          className={cn(
            "px-2 pb-1.5 select-none",
            collapsed && "sr-only",
          )}
        >
          {headerStyle === 'badge' ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted/80 text-[10px] font-bold text-foreground/80 tracking-wider uppercase border border-border/60 shadow-2xs">
                <span className="size-1.5 rounded-full bg-primary" />
                {label}
              </span>
              <div className="h-px flex-1 bg-border/40" />
            </div>
          ) : headerStyle === 'card' ? (
            <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-muted/40 border border-border/40 text-[10px] font-bold text-foreground/85 tracking-wider uppercase">
              <span className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-primary" />
                {label}
              </span>
            </div>
          ) : headerStyle === 'subtle' ? (
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="text-[10px] font-bold tracking-[0.08em] text-muted-foreground/85 uppercase">
                {label}
              </span>
            </div>
          ) : (
            /* 'line' (Default): Clean, high-contrast, modern uppercase header with accent dot and divider line extending across */
            <div className="flex items-center gap-2 pt-0.5">
              <span className="size-1.5 rounded-full bg-primary/75 shrink-0" />
              <span className="text-[10px] font-bold tracking-[0.08em] text-muted-foreground uppercase shrink-0">
                {label}
              </span>
              <div className="h-px flex-1 bg-border/50" />
            </div>
          )}
        </div>
      )}

      {/* Group Items List */}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5 list-none m-0 p-0 border-0">
        {children}
      </ul>
    </div>
  );
}

export interface SidebarItemProps {
  icon?: React.ReactNode;
  href?: string;
  onClick?: (e?: React.MouseEvent<any>) => void;
  active?: boolean;
  activeStyle?: SidebarActiveStyle;
  hoverStyle?: SidebarHoverStyle;
  iconStyle?: SidebarIconStyle;
  /** A count or a short word, right-aligned; a dot in the collapsed rail. */
  badge?: React.ReactNode;
  disabled?: boolean;
  /** Render your router's link: `render={(p) => <Link {...p} href="/inbox" />}`. */
  render?: (props: React.HTMLAttributes<HTMLElement> & { className: string; "aria-current"?: "page" }) => React.ReactNode;
  children: React.ReactNode;
}

export function SidebarItem({ icon, href, onClick, active, activeStyle: itemActiveStyle, hoverStyle: itemHoverStyle, iconStyle: itemIconStyle, badge, disabled, render, children }: SidebarItemProps) {
  const collapsed = React.useContext(CollapsedContext);
  const context = React.useContext(CustomizationContext);
  const activeStyle = itemActiveStyle || context.activeStyle || 'left-curve-gradient';
  const effectiveHoverStyle = itemHoverStyle || (context.hoverStyle && context.hoverStyle !== 'theme' ? context.hoverStyle : activeStyle);
  const iconStyle = itemIconStyle || context.iconStyle || 'themed';

  const activeClasses =
    activeStyle === 'left-curve-gradient'
      ? "border-l-[3.5px] border-transparent aria-[current=page]:!border-primary aria-[current=page]:bg-gradient-to-r aria-[current=page]:from-primary/22 aria-[current=page]:via-primary/10 aria-[current=page]:to-transparent aria-[current=page]:text-primary aria-[current=page]:font-semibold aria-[current=page]:[&_svg]:!text-primary"
      : activeStyle === 'gradient-curved-bar'
      ? "relative pl-3.5 pr-2.5 aria-[current=page]:bg-gradient-to-r aria-[current=page]:from-primary/22 aria-[current=page]:via-primary/10 aria-[current=page]:to-transparent aria-[current=page]:text-primary aria-[current=page]:font-semibold aria-[current=page]:[&_svg]:!text-primary aria-[current=page]:before:content-[''] aria-[current=page]:before:absolute aria-[current=page]:before:left-0.5 aria-[current=page]:before:top-1 aria-[current=page]:before:bottom-1 aria-[current=page]:before:w-1.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-primary"
      : activeStyle === 'solid-pill'
      ? "aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:font-semibold aria-[current=page]:shadow-xs aria-[current=page]:[&_svg]:!text-primary-foreground"
      : activeStyle === 'border-bar'
      ? "border-l-[3.5px] border-transparent aria-[current=page]:border-primary aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary aria-[current=page]:font-semibold"
      : activeStyle === 'floating-bar'
      ? "relative pl-4.5 pr-2.5 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary aria-[current=page]:font-semibold aria-[current=page]:before:content-[''] aria-[current=page]:before:absolute aria-[current=page]:before:left-1.5 aria-[current=page]:before:top-2 aria-[current=page]:before:bottom-2 aria-[current=page]:before:w-1 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-primary"
      : activeStyle === 'accent-dot'
      ? "relative pl-4.5 pr-2.5 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary aria-[current=page]:font-semibold aria-[current=page]:before:content-[''] aria-[current=page]:before:absolute aria-[current=page]:before:left-2 aria-[current=page]:before:top-1/2 aria-[current=page]:before:-translate-y-1/2 aria-[current=page]:before:size-1.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-primary"
      : activeStyle === 'elevated-card'
      ? "border border-transparent aria-[current=page]:bg-background dark:aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:font-semibold aria-[current=page]:shadow-xs aria-[current=page]:border-border/80 aria-[current=page]:ring-1 aria-[current=page]:ring-primary/25"
      : activeStyle === 'capsule-full'
      ? "rounded-full aria-[current=page]:bg-primary/12 aria-[current=page]:text-primary aria-[current=page]:font-semibold px-3"
      : activeStyle === 'outline'
      ? "border border-transparent aria-[current=page]:border-primary/40 aria-[current=page]:bg-primary/5 aria-[current=page]:text-primary aria-[current=page]:font-semibold"
      : "relative pl-3.5 pr-2.5 aria-[current=page]:bg-gradient-to-r aria-[current=page]:from-primary/18 aria-[current=page]:via-primary/8 aria-[current=page]:to-transparent aria-[current=page]:text-primary aria-[current=page]:font-semibold aria-[current=page]:[&_svg]:!text-primary aria-[current=page]:before:content-[''] aria-[current=page]:before:absolute aria-[current=page]:before:left-1 aria-[current=page]:before:top-1.5 aria-[current=page]:before:bottom-1.5 aria-[current=page]:before:w-1.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-primary";

  const hoverClasses =
    effectiveHoverStyle === 'left-curve-gradient'
      ? "border-l-[3.5px] border-transparent hover:border-primary hover:bg-gradient-to-r hover:from-primary/20 hover:via-primary/8 hover:to-transparent hover:text-primary hover:[&_svg]:!text-primary"
      : effectiveHoverStyle === 'gradient-curved-bar'
      ? "relative pl-3.5 pr-2.5 hover:bg-gradient-to-r hover:from-primary/20 hover:via-primary/8 hover:to-transparent hover:text-primary hover:[&_svg]:!text-primary hover:before:content-[''] hover:before:absolute hover:before:left-0.5 hover:before:top-1 hover:before:bottom-1 hover:before:w-1.5 hover:before:rounded-full hover:before:bg-primary"
      : effectiveHoverStyle === 'border-bar'
      ? "border-l-[3.5px] border-transparent hover:border-primary hover:bg-primary/10 hover:text-primary hover:[&_svg]:!text-primary"
      : effectiveHoverStyle === 'soft-pill'
      ? "hover:bg-primary/10 hover:text-primary hover:[&_svg]:!text-primary"
      : effectiveHoverStyle === 'solid-pill'
      ? "hover:bg-primary/80 hover:text-primary-foreground hover:[&_svg]:!text-primary-foreground"
      : effectiveHoverStyle === 'floating-bar'
      ? "relative pl-4.5 pr-2.5 hover:bg-primary/10 hover:text-primary hover:[&_svg]:!text-primary hover:before:content-[''] hover:before:absolute hover:before:left-1.5 hover:before:top-2 hover:before:bottom-2 hover:before:w-1 hover:before:rounded-full hover:before:bg-primary"
      : effectiveHoverStyle === 'accent-dot'
      ? "relative pl-4.5 pr-2.5 hover:bg-primary/10 hover:text-primary hover:[&_svg]:!text-primary hover:before:content-[''] hover:before:absolute hover:before:left-2 hover:before:top-1/2 hover:before:-translate-y-1/2 hover:before:size-1.5 hover:before:rounded-full hover:before:bg-primary"
      : effectiveHoverStyle === 'elevated-card'
      ? "border border-transparent hover:bg-background dark:hover:bg-card hover:text-foreground hover:shadow-xs hover:border-border/80 hover:ring-1 hover:ring-primary/25"
      : effectiveHoverStyle === 'outline'
      ? "border border-transparent hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
      : effectiveHoverStyle === 'capsule-full'
      ? "rounded-full hover:bg-primary/12 hover:text-primary px-3"
      : effectiveHoverStyle === 'subtle'
      ? "hover:bg-slate-500/10 hover:text-foreground hover:[&_svg]:text-foreground"
      : effectiveHoverStyle === 'bordered'
      ? "border-l-[3.5px] border-transparent hover:border-primary hover:bg-[var(--sidebar-hover)] hover:text-foreground hover:[&_svg]:text-primary"
      : effectiveHoverStyle === 'glow'
      ? "hover:bg-gradient-to-r hover:from-primary/15 hover:via-primary/6 hover:to-transparent hover:text-primary hover:[&_svg]:!text-primary hover:shadow-xs"
      : "border-l-[3.5px] border-transparent hover:border-primary hover:bg-gradient-to-r hover:from-primary/20 hover:via-primary/8 hover:to-transparent hover:text-primary hover:[&_svg]:!text-primary";

  const iconClasses =
    iconStyle === 'monochrome' || iconStyle === 'subtle'
      ? "[&_svg]:text-muted-foreground aria-[current=page]:[&_svg]:!text-primary"
      : iconStyle === 'themed'
      ? "[&_svg]:text-primary/75 aria-[current=page]:[&_svg]:!text-primary"
      : "[&_svg]:transition-colors";

  const cls = cn(
    "group/item relative flex h-10 w-full cursor-pointer items-center gap-3 rounded-[9px] px-2.5 text-[14px] font-medium transition-colors duration-150 border-0",
    "text-foreground/75",
    hoverClasses,
    activeClasses,
    iconClasses,
    "aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "[&_svg]:size-[18px] [&_svg]:shrink-0 transition-colors",
    collapsed && "justify-center px-0 aria-[current=page]:pl-0 aria-[current=page]:before:hidden hover:before:hidden",
    FOCUS,
    SQUIRCLE,
  );
  const content = (
    <>
      {icon}
      <span className={cn("min-w-0 truncate", collapsed && "sr-only")}>{children}</span>
      {badge !== undefined &&
        (collapsed ? (
          <span aria-hidden className="absolute top-1.5 right-2 size-1.5 rounded-full bg-primary" />
        ) : (
          <span className="ml-auto shrink-0 rounded-[6px] bg-muted px-1.5 text-[11px] leading-[18px] tabular-nums text-muted-foreground">
            {badge}
          </span>
        ))}
    </>
  );
  const common = {
    className: cls,
    "data-sidebar-item": "",
    "aria-current": active ? ("page" as const) : undefined,
    "aria-disabled": disabled || undefined,
  };
  const el = render ? (
    render({ ...common, children: content })
  ) : href ? (
    <a href={href} onClick={onClick} {...common}>
      {content}
    </a>
  ) : (
    <button type="button" onClick={onClick} disabled={disabled} {...common}>
      {content}
    </button>
  );
  return (
    <li className="list-none m-0 p-0 border-0">
      {collapsed ? (
        <Tooltip label={children} side="right">
          {el as React.ReactElement}
        </Tooltip>
      ) : (
        el
      )}
    </li>
  );
}

export default Sidebar;
