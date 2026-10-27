"use client";

import * as React from "react";
import { Check, Circle } from "lucide-react";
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
   Password Strength

   A four-step meter and the rules behind it, under a new-password field. It
   judges length first — a long passphrase beats a short password full of
   symbols — and it says what to do next in words ("Add 4 more characters"),
   not only in colour.

     <Field label="Password"><PasswordInput value={pw} onChange={…} autoComplete="new-password" /></Field>
     <PasswordStrength value={pw} />

   The estimate is deliberately simple and local; nothing is sent anywhere.
   For a real breach check, call your backend and pass `compromised`.
   ========================================================================== */

export interface PasswordRule {
  label: string;
  test: (v: string) => boolean;
}

export const DEFAULT_RULES: PasswordRule[] = [
  { label: "At least 12 characters", test: (v) => v.length >= 12 },
  { label: "Upper and lower case", test: (v) => /[a-z]/.test(v) && /[A-Z]/.test(v) },
  { label: "A number or a symbol", test: (v) => /[\d\W_]/.test(v) },
];

/** 0–4. Length carries most of the weight. */
export function scorePassword(v: string): number {
  if (!v) return 0;
  let s = 0;
  if (v.length >= 8) s++;
  if (v.length >= 12) s++;
  if (v.length >= 16) s++;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(v)).length;
  if (kinds >= 3) s++;
  if (/^(.)\1+$/.test(v) || /^(password|qwerty|123456|letmein)/i.test(v)) s = Math.min(s, 1);
  return Math.min(4, s);
}

const WORDS = ["Too short", "Weak", "Fair", "Good", "Strong"];
const TONE = ["bg-destructive", "bg-destructive", "bg-warning-fill", "bg-success", "bg-success"];

export interface PasswordStrengthProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
  rules?: PasswordRule[];
  /** Set true when your backend reports the password in a known breach. */
  compromised?: boolean;
}

export function PasswordStrength({ value, rules = DEFAULT_RULES, compromised = false, className, ...rest }: PasswordStrengthProps) {
  const score = compromised ? 0 : scorePassword(value);
  const passed = rules.map((r) => r.test(value));
  const missing = 12 - value.length;
  const next = compromised
    ? "This password has appeared in a data breach — choose another."
    : value.length === 0
      ? null
      : missing > 0
        ? `Add ${missing} more character${missing === 1 ? "" : "s"}.`
        : passed.every(Boolean)
          ? null
          : `Also: ${rules[passed.indexOf(false)].label.toLowerCase()}.`;

  return (
    <div className={cn("grid gap-2", className)} {...rest}>
      <div className="flex items-center gap-3">
        <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={cn("h-1 rounded-full bg-foreground/10 transition-colors duration-200", value && i <= Math.max(score, 1) && TONE[score])} />
          ))}
        </div>
        <span className="w-16 text-right text-[12px] font-medium text-muted-foreground" aria-live="polite">
          {value ? (
            <>
              <span className="sr-only">Password strength: </span>
              {WORDS[score]}
            </>
          ) : null}
        </span>
      </div>
      <ul className="grid gap-1">
        {rules.map((r, i) => (
          <li key={r.label} className={cn("flex items-center gap-1.5 text-[12px]", passed[i] ? "text-foreground" : "text-muted-foreground")}>
            {passed[i] ? <Check className="size-3.5 text-success" aria-hidden /> : <Circle className="size-3 opacity-50" aria-hidden />}
            {r.label}
            <span className="sr-only">{passed[i] ? " — done" : " — not yet"}</span>
          </li>
        ))}
      </ul>
      {next && <p className={cn("text-[12px]", compromised ? "text-destructive" : "text-muted-foreground")}>{next}</p>}
    </div>
  );
}

export default PasswordStrength;
