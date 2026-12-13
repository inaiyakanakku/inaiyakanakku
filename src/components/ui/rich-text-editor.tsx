"use client";

import * as React from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import {
  Bold, Code, Heading2, Italic, Link2, List, ListOrdered, Quote, Redo2, Strikethrough, Undo2,
} from "lucide-react";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const SQUIRCLE = "[corner-shape:squircle]";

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

export interface RichTextEditorProps {
  defaultValue?: string;
  /** HTML on every change. */
  onChange?: (html: string, editor: Editor) => void;
  placeholder?: string;
  maxLength?: number;
  /** Minimum height of the writing area in px. Default 140. */
  minHeight?: number;
  /** Which tools to show. Default: all. */
  tools?: Array<"heading" | "bold" | "italic" | "strike" | "code" | "bullet" | "ordered" | "quote" | "link" | "history">;
  editable?: boolean;
  /** Accessible name for the writing area. */
  label?: string;
  className?: string;
}

const ALL: NonNullable<RichTextEditorProps["tools"]> = ["heading", "bold", "italic", "strike", "code", "bullet", "ordered", "quote", "link", "history"];

export function RichTextEditor({
  defaultValue = "",
  onChange,
  placeholder = "Write something…",
  maxLength,
  minHeight = 140,
  tools = ALL,
  editable = true,
  label = "Editor",
  className,
}: RichTextEditorProps) {
  const [, force] = React.useReducer((n: number) => n + 1, 0);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("https://");
  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } },
        underline: false,
      }),
      Placeholder.configure({ placeholder }),
      CharacterCount.configure({ limit: maxLength }),
    ],
    content: defaultValue,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        class: cn(
          "liro-prose max-w-none px-3.5 py-3 text-body leading-relaxed text-foreground outline-none",
          "[&_h2]:mt-3 [&_h2]:mb-1.5 [&_h2]:text-[16px] [&_h2]:font-medium [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:text-[15px] [&_h3]:font-medium",
          "[&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5",
          "[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
          "[&_code]:rounded-[5px] [&_code]:bg-muted [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[13px]",
          "[&_pre]:my-2 [&_pre]:rounded-[10px] [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
          "[&_a]:text-foreground [&_a]:underline [&_a]:decoration-foreground/30 [&_a]:underline-offset-4",
          "[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
        ),
      },
    },
    onUpdate: ({ editor: e }) => onChange?.(e.getHTML(), e),
    onSelectionUpdate: () => force(),
    onTransaction: () => force(),
  });

  const toolbar = React.useRef<HTMLDivElement>(null);
  const onToolbarKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    const btns = [...(toolbar.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? btns.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length;
    btns.forEach((b, k) => (b.tabIndex = k === next ? 0 : -1));
    btns[next]?.focus();
    e.preventDefault();
  };

  const count = editor?.storage.characterCount?.characters?.() ?? 0;
  const near = maxLength !== undefined && count >= maxLength * 0.8;

  const btn = (key: string, name: string, icon: React.ReactNode, on: boolean, run: () => void, keys?: string, disabled?: boolean, first?: boolean) => (
    <Tooltip key={key} label={name} keys={keys}>
      <button
        type="button"
        tabIndex={first ? 0 : -1}
        aria-label={name}
        aria-pressed={key === "undo" || key === "redo" || key === "link" ? undefined : on}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={run}
        className={cn(
          "grid size-7 cursor-pointer place-items-center rounded-[6px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&_svg]:size-4",
          on && "bg-accent text-foreground",
        )}
      >
        {icon}
      </button>
    </Tooltip>
  );

  const e = editor;
  const items: React.ReactNode[] = [];
  const has = (t: (typeof ALL)[number]) => tools.includes(t);
  if (e) {
    let first = true;
    const push = (...a: Parameters<typeof btn>) => {
      items.push(btn(a[0], a[1], a[2], a[3], a[4], a[5], a[6], first));
      first = false;
    };
    if (has("heading")) push("h2", "Heading", <Heading2 />, e.isActive("heading", { level: 2 }), () => e.chain().focus().toggleHeading({ level: 2 }).run(), "##");
    if (has("bold")) push("bold", "Bold", <Bold />, e.isActive("bold"), () => e.chain().focus().toggleBold().run(), "⌘B");
    if (has("italic")) push("italic", "Italic", <Italic />, e.isActive("italic"), () => e.chain().focus().toggleItalic().run(), "⌘I");
    if (has("strike")) push("strike", "Strikethrough", <Strikethrough />, e.isActive("strike"), () => e.chain().focus().toggleStrike().run(), "⌘⇧S");
    if (has("code")) push("code", "Inline code", <Code />, e.isActive("code"), () => e.chain().focus().toggleCode().run(), "⌘E");
    if (has("bullet")) push("bullet", "Bulleted list", <List />, e.isActive("bulletList"), () => e.chain().focus().toggleBulletList().run(), "-");
    if (has("ordered")) push("ordered", "Numbered list", <ListOrdered />, e.isActive("orderedList"), () => e.chain().focus().toggleOrderedList().run(), "1.");
    if (has("quote")) push("quote", "Quote", <Quote />, e.isActive("blockquote"), () => e.chain().focus().toggleBlockquote().run(), ">");
    if (has("link"))
      push("link", e.isActive("link") ? "Remove link" : "Add link", <Link2 />, e.isActive("link"), () => {
        if (e.isActive("link")) return e.chain().focus().unsetLink().run();
        setLinkUrl("https://");
        setLinkOpen(true);
      }, "⌘K");
    if (has("history")) {
      push("undo", "Undo", <Undo2 />, false, () => e.chain().focus().undo().run(), "⌘Z", !e.can().undo());
      push("redo", "Redo", <Redo2 />, false, () => e.chain().focus().redo().run(), "⌘⇧Z", !e.can().redo());
    }
  }

  return (
    <TooltipProvider>
      <div
        className={cn(
          "overflow-hidden rounded-[12px] bg-card ring-1 ring-inset ring-input transition-shadow has-[.ProseMirror:focus-visible]:ring-2 has-[.ProseMirror:focus-visible]:ring-ring",
          SQUIRCLE,
          className,
        )}
      >
        {editable && (
          <div
            ref={toolbar}
            role="toolbar"
            aria-label="Formatting"
            aria-controls={undefined}
            onKeyDown={onToolbarKey}
            className="flex flex-wrap items-center gap-0.5 border-b border-border px-1.5 py-1"
          >
            {items}
          </div>
        )}
        {linkOpen && e && (
          <form
            className="flex items-center gap-2 border-b border-border px-2.5 py-1.5"
            onSubmit={(ev) => {
              ev.preventDefault();
              const url = linkUrl.trim();
              if (url && url !== "https://") e.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
              setLinkOpen(false);
            }}
          >
            <label className="sr-only" htmlFor="rte-link">Link address</label>
            <input
              id="rte-link"
              autoFocus
              value={linkUrl}
              onChange={(ev) => setLinkUrl(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Escape") {
                  ev.preventDefault();
                  setLinkOpen(false);
                  e.commands.focus();
                }
              }}
              className="h-7 min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted-foreground"
            />
            <button type="submit" className="h-7 cursor-pointer rounded-[6px] bg-primary px-2.5 text-meta font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              Add link
            </button>
          </form>
        )}
        <div className="relative" style={{ minHeight }}>
          <EditorContent editor={editor} />
          {near && (
            <span aria-live="polite" className={cn("absolute right-3 bottom-2 text-micro tabular-nums", count >= maxLength! ? "text-destructive" : "text-muted-foreground")}>
              {maxLength! - count} left
            </span>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}

export default RichTextEditor;
