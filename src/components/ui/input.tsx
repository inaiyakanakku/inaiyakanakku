"use client";

import * as React from "react";
import { Eye, EyeOff, Search, X } from "lucide-react";
import { useFieldProps } from "@/components/ui/field";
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
const SQUIRCLE = "";

/**
 * Control sizes shared by every form control and button, so a Button, an
 * Input and a Select placed in one row are the same height without anyone
 * lining them up by hand.
 */
const CONTROL = {
  sm: "h-8.5 rounded-[8px] px-2.5 text-xs",
  md: "h-9.5 rounded-[9px] px-3 text-[13px]",
  lg: "h-10.5 rounded-[10px] px-3.5 text-[14px]",
} as const;

type ControlSize = keyof typeof CONTROL;

/**
 * The field surface: a card-coloured well with a crisp border that darkens
 * on hover and becomes the focus ring on keyboard focus.
 */
const FIELD =
  "bg-card text-foreground border border-input shadow-2xs outline-none transition-[box-shadow,border-color,background-color] " +
  "placeholder:text-muted-foreground hover:border-foreground/30 " +
  "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 " +
  "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/30 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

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
   Input

   A text field, plus the three that differ in behaviour rather than looks:

     <Input />                 any text type — email, url, number, tel…
     <PasswordInput />         reveal toggle, and it says what it will do
     <SearchInput />           leading search icon, clear button, Escape clears

   Adornments (`leading`, `trailing`) sit inside the ring, so an icon or a unit
   ("USD", "%", ".com") reads as part of the field rather than stuck to it.
   Clicking an adornment focuses the input — the whole well is the target.
   ========================================================================== */

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Matches Button and Select of the same size. Default `md`. */
  size?: ControlSize;
  /** Inside the well, before the text: an icon or a prefix like "$". */
  leading?: React.ReactNode;
  /** Inside the well, after the text: a unit, a shortcut hint, a button. */
  trailing?: React.ReactNode;
  /** Classes for the well when adornments are used; `className` goes on the input. */
  wrapperClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { size = "md", leading, trailing, className, wrapperClassName, type = "text", ...props },
  ref,
) {
  const fieldProps = useFieldProps(props);
  const inner = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => inner.current as HTMLInputElement);

  if (!leading && !trailing) {
    return (
      <input
        ref={inner}
        type={type}
        className={cn("w-full min-w-0", CONTROL[size], FIELD, SQUIRCLE, "file:mr-2 file:border-0 file:bg-transparent file:font-medium", className)}
        {...fieldProps}
      />
    );
  }

  /* With adornments the ring moves to the wrapper, and follows the input's
     state through :has() — hover, focus-visible, invalid and disabled. */
  return (
    <div
      onPointerDown={(e) => {
        if (e.target !== inner.current && !(e.target as HTMLElement).closest("button")) {
          e.preventDefault();
          inner.current?.focus();
        }
      }}
      className={cn(
        "flex w-full min-w-0 cursor-text items-center gap-2 bg-card text-foreground border border-input shadow-2xs transition-[box-shadow,border-color]",
        "hover:border-foreground/30 has-[input:focus-visible]:border-primary has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring/40",
        "has-[input[aria-invalid=true]]:border-destructive has-[input:disabled]:cursor-not-allowed has-[input:disabled]:opacity-50",
        "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
        CONTROL[size],
        SQUIRCLE,
        wrapperClassName,
      )}
    >
      {leading && <span className="flex shrink-0 items-center text-muted-foreground">{leading}</span>}
      <input
        ref={inner}
        type={type}
        className={cn(
          "h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed",
          className,
        )}
        {...fieldProps}
      />
      {trailing && <span className="flex shrink-0 items-center text-muted-foreground">{trailing}</span>}
    </div>
  );
});

/* ------------------------------------------------------------ password -- */

export interface PasswordInputProps extends Omit<InputProps, "type" | "trailing"> {
  /** Block copy, cut, paste, and drag-drop on password fields (defaults to true). */
  disableCopyPaste?: boolean;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { disableCopyPaste = true, onCopy, onCut, onPaste, onDrop, ...props },
  ref
) {
  const [shown, setShown] = React.useState(false);
  const clipboardProps = disableCopyPaste
    ? {
        onCopy: (e: React.ClipboardEvent<HTMLInputElement>) => {
          e.preventDefault();
          onCopy?.(e);
        },
        onCut: (e: React.ClipboardEvent<HTMLInputElement>) => {
          e.preventDefault();
          onCut?.(e);
        },
        onPaste: (e: React.ClipboardEvent<HTMLInputElement>) => {
          e.preventDefault();
          onPaste?.(e);
        },
        onDrop: (e: React.DragEvent<HTMLInputElement>) => {
          e.preventDefault();
          onDrop?.(e);
        },
      }
    : { onCopy, onCut, onPaste, onDrop };

  return (
    <Input
      ref={ref}
      type={shown ? "text" : "password"}
      autoComplete={props.autoComplete ?? "current-password"}
      trailing={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="-mr-1 grid size-6 cursor-pointer place-items-center rounded-[6px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {shown ? <EyeOff /> : <Eye />}
        </button>
      }
      {...clipboardProps}
      {...props}
    />
  );
});

/* -------------------------------------------------------------- search -- */

export interface SearchInputProps extends Omit<InputProps, "type" | "leading" | "value" | "defaultValue" | "onChange"> {
  value?: string;
  defaultValue?: string;
  /** Called with the text on every keystroke, and with "" when cleared. */
  onValueChange?: (value: string) => void;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, defaultValue = "", onValueChange, onKeyDown, placeholder = "Search", ...props },
  ref,
) {
  const [inner, setInner] = React.useState(defaultValue);
  const current = value ?? inner;
  const set = (v: string) => {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  };
  const local = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => local.current as HTMLInputElement);

  return (
    <Input
      ref={local}
      type="search"
      role="searchbox"
      placeholder={placeholder}
      value={current}
      onChange={(e) => set(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && current) {
          e.preventDefault();
          set("");
        }
        onKeyDown?.(e);
      }}
      leading={<Search />}
      trailing={
        current ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              set("");
              local.current?.focus();
            }}
            className="-mr-1 grid size-6 cursor-pointer place-items-center rounded-[6px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <X />
          </button>
        ) : undefined
      }
      className="[&::-webkit-search-cancel-button]:hidden"
      {...props}
    />
  );
});

export default Input;
