import * as React from 'react';
import { Extension } from '@tiptap/core';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { TextStyle, Color, FontFamily, FontSize, LineHeight } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Code2,
  Eraser,
  Highlighter,
  ImagePlus,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  MoreHorizontal,
  Outdent,
  Paintbrush,
  Quote,
  Redo2,
  Search,
  Smile,
  SpellCheck2,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipProvider } from '@/components/ui/tooltip';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paragraphIndent: {
      increaseIndent: () => ReturnType;
      decreaseIndent: () => ReturnType;
    };
  }
}

const ParagraphIndent = Extension.create({
  name: 'paragraphIndent',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading', 'blockquote'],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const raw = element.style?.marginLeft || '';
              const px = parseInt(raw, 10);
              return Number.isFinite(px) && px > 0 ? Math.min(5, Math.round(px / 24)) : 0;
            },
            renderHTML: (attributes) => {
              const level = Number(attributes.indent || 0);
              if (!level) return {};
              return { style: `margin-left: ${level * 24}px` };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      increaseIndent:
        () =>
        ({ editor, chain }) => {
          if (editor.isActive('listItem')) {
            return chain().sinkListItem('listItem').run();
          }
          const nodeType = editor.isActive('heading')
            ? 'heading'
            : editor.isActive('blockquote')
              ? 'blockquote'
              : 'paragraph';
          const current = Number(editor.getAttributes(nodeType)?.indent || 0);
          const next = Math.min(5, current + 1);
          return chain().updateAttributes(nodeType, { indent: next }).run();
        },
      decreaseIndent:
        () =>
        ({ editor, chain }) => {
          if (editor.isActive('listItem')) {
            return chain().liftListItem('listItem').run();
          }
          const nodeType = editor.isActive('heading')
            ? 'heading'
            : editor.isActive('blockquote')
              ? 'blockquote'
              : 'paragraph';
          const current = Number(editor.getAttributes(nodeType)?.indent || 0);
          const next = Math.max(0, current - 1);
          return chain().updateAttributes(nodeType, { indent: next }).run();
        },
    };
  },
});

const FONT_FAMILIES = [
  { label: 'Default', value: '' },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Inter', value: 'Inter, system-ui, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
  { label: 'Monospace', value: '"Courier New", monospace' },
];

const FONT_SIZES = ['12px', '13px', '14px', '16px', '18px', '22px', '26px'];

const LINE_HEIGHTS = [
  { label: 'Compact (1.25)', value: '1.25' },
  { label: 'Normal (1.5)', value: '1.5' },
  { label: 'Relaxed (1.75)', value: '1.75' },
  { label: 'Double (2.0)', value: '2.0' },
];

const TEXT_COLORS = [
  '#0f172a',
  '#334155',
  '#64748b',
  '#2563eb',
  '#0d9488',
  '#16a34a',
  '#d97706',
  '#dc2626',
  '#9333ea',
];

const HIGHLIGHT_COLORS = [
  '#fef08a',
  '#bbf7d0',
  '#bfdbfe',
  '#fed7aa',
  '#fecdd3',
  '#e9d5ff',
];

const EMOJI_PALETTE = [
  '😊', '🙏', '👍', '✅', '🎉', '📄', '💳', '🧾',
  '⏰', '📅', '📞', '✉️', '✨', '💼', '🚀', '🤝',
];

export interface EmailRichTextEditorHandle {
  insertHtml: (html: string) => void;
  insertText: (text: string) => void;
  setContent: (html: string) => void;
  getHtml: () => string;
  getText: () => string;
  focus: () => void;
}

export interface EmailRichTextEditorProps {
  value?: string;
  placeholder?: string;
  minHeight?: number;
  maxHeight?: number;
  disabled?: boolean;
  onChange?: (html: string, text: string) => void;
  onUploadInlineImage?: (file: File) => Promise<string | null>;
}

interface CopiedMarks {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color: string | null;
  fontFamily: string | null;
  fontSize: string | null;
  highlight: string | null;
}

export const EmailRichTextEditor = React.forwardRef<EmailRichTextEditorHandle, EmailRichTextEditorProps>(
  function EmailRichTextEditor(
    {
      value = '',
      placeholder = 'Write your message here…',
      minHeight = 220,
      maxHeight,
      disabled = false,
      onChange,
      onUploadInlineImage,
    },
    ref
  ) {
    const [, forceUpdate] = React.useReducer((n: number) => n + 1, 0);
    const [sourceMode, setSourceMode] = React.useState(false);
    const [sourceDraft, setSourceDraft] = React.useState(value);
    const [spellcheck, setSpellcheck] = React.useState(true);

    // Sub-menus / popovers
    const [linkOpen, setLinkOpen] = React.useState(false);
    const [linkUrl, setLinkUrl] = React.useState('https://');
    const [linkText, setLinkText] = React.useState('');

    const [imageOpen, setImageOpen] = React.useState(false);
    const [imageUrl, setImageUrl] = React.useState('');
    const [uploadingImage, setUploadingImage] = React.useState(false);

    const [colorOpen, setColorOpen] = React.useState(false);
    const [highlightOpen, setHighlightOpen] = React.useState(false);
    const [alignOpen, setAlignOpen] = React.useState(false);
    const [moreOpen, setMoreOpen] = React.useState(false);
    const [findOpen, setFindOpen] = React.useState(false);
    const [findQuery, setFindQuery] = React.useState('');
    const [replaceQuery, setReplaceQuery] = React.useState('');
    const [copiedMarks, setCopiedMarks] = React.useState<CopiedMarks | null>(null);

    const imageInputRef = React.useRef<HTMLInputElement>(null);
    const onChangeRef = React.useRef(onChange);
    onChangeRef.current = onChange;
    const onUploadRef = React.useRef(onUploadInlineImage);
    onUploadRef.current = onUploadInlineImage;
    const syncingExternalRef = React.useRef(false);

    const editor = useEditor({
      immediatelyRender: false,
      editable: !disabled,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          link: {
            openOnClick: false,
            autolink: true,
            HTMLAttributes: {
              rel: 'noopener noreferrer',
              target: '_blank',
            },
          },
        }),
        Placeholder.configure({ placeholder }),
        TextStyle,
        Color,
        FontFamily,
        FontSize,
        LineHeight,
        Highlight.configure({ multicolor: true }),
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
        Subscript,
        Superscript,
        TableKit.configure({
          table: { resizable: true },
        }),
        Image.configure({
          inline: false,
          allowBase64: true,
        }),
        ParagraphIndent,
      ],
      content: value || '',
      editorProps: {
        attributes: {
          'aria-label': 'Email message editor',
          'aria-multiline': 'true',
          role: 'textbox',
          spellcheck: spellcheck ? 'true' : 'false',
          class:
            'max-w-none bg-white px-4 py-3 text-[13.5px] leading-relaxed text-slate-900 outline-none ' +
            '[&_h1]:mt-3 [&_h1]:mb-1.5 [&_h1]:text-[20px] [&_h1]:font-semibold [&_h1]:text-slate-900 ' +
            '[&_h2]:mt-2.5 [&_h2]:mb-1 [&_h2]:text-[16px] [&_h2]:font-semibold [&_h2]:text-slate-900 ' +
            '[&_h3]:mt-2 [&_h3]:mb-1 [&_h3]:text-[14.5px] [&_h3]:font-semibold [&_h3]:text-slate-900 ' +
            '[&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 ' +
            '[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:text-slate-600 ' +
            '[&_hr]:my-3 [&_hr]:border-slate-200 ' +
            '[&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold ' +
            '[&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-md ' +
            '[&_a]:text-blue-600 [&_a]:underline [&_a]:underline-offset-2 ' +
            '[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-slate-400 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]',
        },
        handleDrop(_view, event) {
          const files = Array.from(event.dataTransfer?.files || []).filter((f) =>
            f.type.startsWith('image/')
          );
          if (files.length === 0 || !onUploadRef.current) return false;
          event.preventDefault();
          void (async () => {
            for (const f of files) {
              const url = await onUploadRef.current?.(f);
              if (url && editorRef.current) {
                editorRef.current.chain().focus().setImage({ src: url, alt: f.name }).run();
              }
            }
          })();
          return true;
        },
      },
      onUpdate: ({ editor: e }) => {
        if (syncingExternalRef.current) return;
        const html = e.getHTML();
        const text = e.getText({ blockSeparator: '\n' });
        setSourceDraft(html);
        onChangeRef.current?.(html, text);
      },
      onSelectionUpdate: () => forceUpdate(),
      onTransaction: () => forceUpdate(),
    });

    const editorRef = React.useRef<Editor | null>(null);
    editorRef.current = editor;

    React.useEffect(() => {
      if (!editor || sourceMode) return;
      const currentHtml = editor.getHTML();
      if ((value || '') !== currentHtml && !(value === '' && currentHtml === '<p></p>')) {
        syncingExternalRef.current = true;
        editor.commands.setContent(value || '', { emitUpdate: false });
        setSourceDraft(value || '');
        syncingExternalRef.current = false;
      }
    }, [editor, value, sourceMode]);

    React.useEffect(() => {
      if (!editor) return;
      editor.setEditable(!disabled);
    }, [editor, disabled]);

    React.useEffect(() => {
      if (!editor) return;
      editor.view.dom.setAttribute('spellcheck', spellcheck ? 'true' : 'false');
    }, [editor, spellcheck]);

    React.useImperativeHandle(ref, () => ({
      insertHtml(html: string) {
        if (!editor) return;
        if (sourceMode) {
          const next = `${sourceDraft}${html}`;
          setSourceDraft(next);
          editor.commands.setContent(next, { emitUpdate: false });
          onChangeRef.current?.(next, editor.getText({ blockSeparator: '\n' }));
          return;
        }
        editor.chain().focus().insertContent(html).run();
      },
      insertText(text: string) {
        if (!editor) return;
        if (sourceMode) {
          const next = `${sourceDraft}${text}`;
          setSourceDraft(next);
          editor.commands.setContent(next, { emitUpdate: false });
          onChangeRef.current?.(next, editor.getText({ blockSeparator: '\n' }));
          return;
        }
        editor.chain().focus().insertContent(text).run();
      },
      setContent(html: string) {
        if (!editor) return;
        syncingExternalRef.current = true;
        editor.commands.setContent(html || '', { emitUpdate: false });
        setSourceDraft(html || '');
        syncingExternalRef.current = false;
        onChangeRef.current?.(editor.getHTML(), editor.getText({ blockSeparator: '\n' }));
      },
      getHtml() {
        return sourceMode ? sourceDraft : editor?.getHTML() || '';
      },
      getText() {
        return editor?.getText({ blockSeparator: '\n' }) || '';
      },
      focus() {
        editor?.commands.focus();
      },
    }));

    const toolbarBtn = (
      key: string,
      label: string,
      icon: React.ReactNode,
      active: boolean,
      onClick: () => void,
      isDisabled = false
    ) => (
      <Tooltip key={key} label={label}>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled || isDisabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClick}
          className={`grid h-7 w-7 cursor-pointer place-items-center rounded text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-3.5 ${
            active ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200' : ''
          }`}
        >
          {icon}
        </button>
      </Tooltip>
    );

    const activeHeading = editor?.isActive('heading', { level: 1 })
      ? 'h1'
      : editor?.isActive('heading', { level: 2 })
        ? 'h2'
        : editor?.isActive('heading', { level: 3 })
          ? 'h3'
          : 'p';

    const textStyleAttrs = editor?.getAttributes('textStyle') || {};
    const activeColor = String(textStyleAttrs.color || '#0f172a');
    const activeFont = String(textStyleAttrs.fontFamily || '');
    const activeSize = String(textStyleAttrs.fontSize || '14px');

    const handleApplyLink = () => {
      if (!editor) return;
      const url = linkUrl.trim();
      if (!url || url === 'https://') {
        editor.chain().focus().unsetLink().run();
        setLinkOpen(false);
        return;
      }
      if (!/^https?:\/\//i.test(url) && !/^mailto:/i.test(url)) return;
      const { empty } = editor.state.selection;
      if (empty && linkText.trim()) {
        editor
          .chain()
          .focus()
          .insertContent(
            `<a href="${url.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">${linkText.trim()}</a>`
          )
          .run();
      } else {
        editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
      }
      setLinkOpen(false);
    };

    const handleInsertImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || !editor) return;
      setUploadingImage(true);
      try {
        let src: string | null = null;
        if (onUploadRef.current) {
          src = await onUploadRef.current(file);
        } else {
          src = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.readAsDataURL(file);
          });
        }
        if (src) {
          editor.chain().focus().setImage({ src, alt: file.name }).run();
          setImageOpen(false);
        }
      } finally {
        setUploadingImage(false);
      }
    };

    const handleCopyOrApplyFormat = () => {
      if (!editor) return;
      if (copiedMarks) {
        let chain = editor.chain().focus();
        chain = copiedMarks.bold ? chain.setBold() : chain.unsetBold();
        chain = copiedMarks.italic ? chain.setItalic() : chain.unsetItalic();
        chain = copiedMarks.underline ? chain.setUnderline() : chain.unsetUnderline();
        chain = copiedMarks.strike ? chain.setStrike() : chain.unsetStrike();
        if (copiedMarks.color) chain = chain.setColor(copiedMarks.color);
        if (copiedMarks.fontFamily) chain = chain.setFontFamily(copiedMarks.fontFamily);
        if (copiedMarks.fontSize) chain = chain.setFontSize(copiedMarks.fontSize);
        if (copiedMarks.highlight) chain = chain.setHighlight({ color: copiedMarks.highlight });
        chain.run();
        setCopiedMarks(null);
      } else {
        const ts = editor.getAttributes('textStyle') || {};
        const hl = editor.getAttributes('highlight') || {};
        setCopiedMarks({
          bold: editor.isActive('bold'),
          italic: editor.isActive('italic'),
          underline: editor.isActive('underline'),
          strike: editor.isActive('strike'),
          color: ts.color || null,
          fontFamily: ts.fontFamily || null,
          fontSize: ts.fontSize || null,
          highlight: hl.color || null,
        });
      }
    };

    const handleFindReplaceAll = () => {
      if (!editor || !findQuery) return;
      const html = sourceMode ? sourceDraft : editor.getHTML();
      const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Only replace text segments outside HTML tags
      const parts = html.split(/(<[^>]+>)/g);
      const updated = parts
        .map((segment) => {
          if (segment.startsWith('<') && segment.endsWith('>')) return segment;
          return segment.replace(new RegExp(escaped, 'g'), replaceQuery);
        })
        .join('');
      if (sourceMode) {
        setSourceDraft(updated);
      }
      editor.commands.setContent(updated, { emitUpdate: false });
      onChangeRef.current?.(updated, editor.getText({ blockSeparator: '\n' }));
    };

    const toggleSourceView = () => {
      if (!editor) return;
      if (!sourceMode) {
        setSourceDraft(editor.getHTML());
        setSourceMode(true);
      } else {
        syncingExternalRef.current = true;
        editor.commands.setContent(sourceDraft, { emitUpdate: false });
        syncingExternalRef.current = false;
        onChangeRef.current?.(editor.getHTML(), editor.getText({ blockSeparator: '\n' }));
        setSourceMode(false);
      }
    };

    return (
      <TooltipProvider>
        <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900">
          {/* Primary Compact Toolbar Row */}
          <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50/70 px-2 py-1">
            {editor && (
              <>
                {toolbarBtn('undo', 'Undo (Ctrl+Z)', <Undo2 />, false, () => editor.chain().focus().undo().run(), !editor.can().undo())}
                {toolbarBtn('redo', 'Redo (Ctrl+Shift+Z)', <Redo2 />, false, () => editor.chain().focus().redo().run(), !editor.can().redo())}

                <span className="mx-1 h-4 w-px bg-slate-200" aria-hidden />

                {/* Paragraph Style */}
                <select
                  aria-label="Paragraph style"
                  disabled={disabled || sourceMode}
                  value={activeHeading}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'p') editor.chain().focus().setParagraph().run();
                    else if (val === 'h1') editor.chain().focus().toggleHeading({ level: 1 }).run();
                    else if (val === 'h2') editor.chain().focus().toggleHeading({ level: 2 }).run();
                    else if (val === 'h3') editor.chain().focus().toggleHeading({ level: 3 }).run();
                  }}
                  className="h-7 cursor-pointer rounded border border-transparent bg-transparent px-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="p">Normal</option>
                  <option value="h1">Heading 1</option>
                  <option value="h2">Heading 2</option>
                  <option value="h3">Heading 3</option>
                </select>

                {/* Font Family */}
                <select
                  aria-label="Font family"
                  disabled={disabled || sourceMode}
                  value={activeFont}
                  onChange={(e) => {
                    const f = e.target.value;
                    if (!f) editor.chain().focus().unsetFontFamily().run();
                    else editor.chain().focus().setFontFamily(f).run();
                  }}
                  className="h-7 max-w-[96px] cursor-pointer rounded border border-transparent bg-transparent px-1.5 text-[12px] text-slate-700 hover:bg-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {FONT_FAMILIES.map((f) => (
                    <option key={f.label} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>

                {/* Font Size */}
                <select
                  aria-label="Font size"
                  disabled={disabled || sourceMode}
                  value={activeSize}
                  onChange={(e) => {
                    editor.chain().focus().setFontSize(e.target.value).run();
                  }}
                  className="h-7 cursor-pointer rounded border border-transparent bg-transparent px-1 text-[12px] text-slate-700 hover:bg-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz.replace('px', '')}
                    </option>
                  ))}
                </select>

                {/* Text Color Popover */}
                <Popover open={colorOpen} onOpenChange={setColorOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Text colour"
                      title="Text colour"
                      disabled={disabled || sourceMode}
                      onMouseDown={(e) => e.preventDefault()}
                      className="flex h-7 cursor-pointer items-center gap-0.5 rounded px-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <span className="border-b-2 px-0.5 leading-none" style={{ borderColor: activeColor }}>
                        A
                      </span>
                      <ChevronDown className="h-3 w-3 text-slate-400" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-auto bg-white p-2">
                    <div className="grid grid-cols-5 gap-1.5">
                      {TEXT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Color ${hex}`}
                          onClick={() => {
                            editor.chain().focus().setColor(hex).run();
                            setColorOpen(false);
                          }}
                          className="h-5 w-5 rounded border border-slate-200 transition-transform hover:scale-110"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          editor.chain().focus().unsetColor().run();
                          setColorOpen(false);
                        }}
                        className="h-5 w-5 rounded border border-slate-200 bg-white text-[10px] font-medium text-slate-600 hover:bg-slate-50"
                        title="Reset color"
                      >
                        ×
                      </button>
                    </div>
                  </PopoverContent>
                </Popover>

                <span className="mx-1 h-4 w-px bg-slate-200" aria-hidden />

                {toolbarBtn('bold', 'Bold (Ctrl+B)', <Bold />, editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), sourceMode)}
                {toolbarBtn('italic', 'Italic (Ctrl+I)', <Italic />, editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), sourceMode)}
                {toolbarBtn('underline', 'Underline (Ctrl+U)', <UnderlineIcon />, editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), sourceMode)}

                <span className="mx-1 h-4 w-px bg-slate-200" aria-hidden />

                {/* Alignment Popover */}
                <Popover open={alignOpen} onOpenChange={setAlignOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Text alignment"
                      title="Text alignment"
                      disabled={disabled || sourceMode}
                      onMouseDown={(e) => e.preventDefault()}
                      className="flex h-7 cursor-pointer items-center gap-0.5 rounded px-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      {editor.isActive({ textAlign: 'center' }) ? (
                        <AlignCenter className="h-3.5 w-3.5" />
                      ) : editor.isActive({ textAlign: 'right' }) ? (
                        <AlignRight className="h-3.5 w-3.5" />
                      ) : editor.isActive({ textAlign: 'justify' }) ? (
                        <AlignJustify className="h-3.5 w-3.5" />
                      ) : (
                        <AlignLeft className="h-3.5 w-3.5" />
                      )}
                      <ChevronDown className="h-3 w-3 text-slate-400" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="flex w-auto gap-1 bg-white p-1.5">
                    {(['left', 'center', 'right', 'justify'] as const).map((al) => {
                      const Icon =
                        al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : al === 'right' ? AlignRight : AlignJustify;
                      return (
                        <button
                          key={al}
                          type="button"
                          aria-label={`Align ${al}`}
                          onClick={() => {
                            editor.chain().focus().setTextAlign(al).run();
                            setAlignOpen(false);
                          }}
                          className={`grid h-7 w-7 place-items-center rounded hover:bg-slate-100 ${
                            editor.isActive({ textAlign: al }) ? 'bg-blue-50 text-blue-700' : 'text-slate-700'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </button>
                      );
                    })}
                  </PopoverContent>
                </Popover>

                {/* Lists */}
                {toolbarBtn('bullet', 'Bulleted list', <List />, editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), sourceMode)}
                {toolbarBtn('ordered', 'Numbered list', <ListOrdered />, editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), sourceMode)}

                {/* Hyperlink Popover */}
                <Popover
                  open={linkOpen}
                  onOpenChange={(open) => {
                    setLinkOpen(open);
                    if (open) {
                      setLinkUrl(String(editor.getAttributes('link')?.href || 'https://'));
                      setLinkText('');
                    }
                  }}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Insert hyperlink"
                      title="Insert or edit hyperlink"
                      disabled={disabled || sourceMode}
                      onMouseDown={(e) => e.preventDefault()}
                      className={`grid h-7 w-7 cursor-pointer place-items-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 ${
                        editor.isActive('link') ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200' : ''
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 bg-white p-3">
                    <div className="space-y-2 text-xs">
                      <div className="font-medium text-slate-800">Insert Hyperlink</div>
                      <input
                        type="url"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://example.com"
                        className="h-8 w-full rounded border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                      {editor.state.selection.empty && (
                        <input
                          type="text"
                          value={linkText}
                          onChange={(e) => setLinkText(e.target.value)}
                          placeholder="Display text (optional)"
                          className="h-8 w-full rounded border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      )}
                      <div className="flex justify-end gap-1.5 pt-1">
                        {editor.isActive('link') && (
                          <button
                            type="button"
                            onClick={() => {
                              editor.chain().focus().unsetLink().run();
                              setLinkOpen(false);
                            }}
                            className="rounded px-2 py-1 text-xs text-rose-600 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setLinkOpen(false)}
                          className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyLink}
                          className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>

                {/* Inline Image Popover */}
                <Popover open={imageOpen} onOpenChange={setImageOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Insert image"
                      title="Insert image"
                      disabled={disabled || sourceMode}
                      onMouseDown={(e) => e.preventDefault()}
                      className="grid h-7 w-7 cursor-pointer place-items-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 bg-white p-3">
                    <div className="space-y-2.5 text-xs">
                      <div className="font-medium text-slate-800">Insert Inline Image</div>
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={handleInsertImageFile}
                      />
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => imageInputRef.current?.click()}
                        className="flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50/40"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        {uploadingImage ? 'Uploading to R2…' : 'Upload image from computer'}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          value={imageUrl}
                          onChange={(e) => setImageUrl(e.target.value)}
                          placeholder="Or paste https:// image URL"
                          className="h-8 flex-1 rounded border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (/^https?:\/\//i.test(imageUrl.trim())) {
                              editor.chain().focus().setImage({ src: imageUrl.trim() }).run();
                              setImageUrl('');
                              setImageOpen(false);
                            }
                          }}
                          className="h-8 rounded bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-700"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>

                {/* More Overflow Menu (all secondary & advanced Section 6 tools) */}
                <Popover open={moreOpen} onOpenChange={setMoreOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="More formatting options"
                      title="More formatting & insertion tools"
                      disabled={disabled}
                      onMouseDown={(e) => e.preventDefault()}
                      className={`grid h-7 w-7 cursor-pointer place-items-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 ${
                        moreOpen ? 'bg-slate-100 text-slate-900' : ''
                      }`}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72 bg-white p-2.5">
                    <div className="space-y-2.5 text-xs">
                      {/* Text & Script Marks */}
                      <div>
                        <div className="mb-1 text-[11px] font-medium text-slate-500">Formatting & Script</div>
                        <div className="flex flex-wrap items-center gap-1">
                          {toolbarBtn('strike', 'Strikethrough', <Strikethrough />, editor.isActive('strike'), () => editor.chain().focus().toggleStrike().run(), sourceMode)}
                          {toolbarBtn('sup', 'Superscript', <SuperscriptIcon />, editor.isActive('superscript'), () => editor.chain().focus().toggleSuperscript().run(), sourceMode)}
                          {toolbarBtn('sub', 'Subscript', <SubscriptIcon />, editor.isActive('subscript'), () => editor.chain().focus().toggleSubscript().run(), sourceMode)}
                          {toolbarBtn('quote', 'Blockquote', <Quote />, editor.isActive('blockquote'), () => editor.chain().focus().toggleBlockquote().run(), sourceMode)}
                          {toolbarBtn('outdent', 'Decrease indent', <Outdent />, false, () => editor.chain().focus().decreaseIndent().run(), sourceMode)}
                          {toolbarBtn('indent', 'Increase indent', <Indent />, false, () => editor.chain().focus().increaseIndent().run(), sourceMode)}
                          {toolbarBtn('divider', 'Horizontal divider', <Minus />, false, () => editor.chain().focus().setHorizontalRule().run(), sourceMode)}
                          {toolbarBtn('copyfmt', copiedMarks ? 'Apply copied format' : 'Copy formatting', <Paintbrush />, Boolean(copiedMarks), handleCopyOrApplyFormat, sourceMode)}
                          {toolbarBtn('clear', 'Remove formatting', <Eraser />, false, () => editor.chain().focus().unsetAllMarks().clearNodes().run(), sourceMode)}
                        </div>
                      </div>

                      {/* Highlight Colour */}
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
                          <span className="flex items-center gap-1"><Highlighter className="h-3 w-3" /> Highlight</span>
                          <button
                            type="button"
                            onClick={() => editor.chain().focus().unsetHighlight().run()}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Clear
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {HIGHLIGHT_COLORS.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Highlight ${hex}`}
                              onClick={() => editor.chain().focus().toggleHighlight({ color: hex }).run()}
                              className="h-5 w-5 rounded border border-slate-200 hover:scale-110"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Line Spacing */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-500">Line spacing</span>
                        <select
                          aria-label="Line spacing"
                          disabled={sourceMode}
                          value={String(textStyleAttrs.lineHeight || '1.5')}
                          onChange={(e) => editor.chain().focus().setLineHeight(e.target.value).run()}
                          className="h-7 rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
                        >
                          {LINE_HEIGHTS.map((lh) => (
                            <option key={lh.value} value={lh.value}>
                              {lh.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Table Insertion & Manipulation */}
                      <div>
                        <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                          <TableIcon className="h-3 w-3" /> Table
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            disabled={sourceMode}
                            onClick={() => {
                              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
                              setMoreOpen(false);
                            }}
                            className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                          >
                            Insert 3×3
                          </button>
                          {editor.isActive('table') && (
                            <>
                              <button
                                type="button"
                                onClick={() => editor.chain().focus().addRowAfter().run()}
                                className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                              >
                                + Row
                              </button>
                              <button
                                type="button"
                                onClick={() => editor.chain().focus().addColumnAfter().run()}
                                className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                              >
                                + Col
                              </button>
                              <button
                                type="button"
                                onClick={() => editor.chain().focus().deleteTable().run()}
                                className="rounded border border-rose-200 px-2 py-1 text-[11px] text-rose-600 hover:bg-rose-50"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Emoji Quick Picker */}
                      <div>
                        <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                          <Smile className="h-3 w-3" /> Emoji
                        </div>
                        <div className="grid grid-cols-8 gap-1">
                          {EMOJI_PALETTE.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                editor.chain().focus().insertContent(em).run();
                                setMoreOpen(false);
                              }}
                              className="grid h-6 w-6 place-items-center rounded text-sm hover:bg-slate-100"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Editing Utilities: Find & Replace, HTML View, Spellcheck */}
                      <div className="flex flex-wrap gap-1 border-t border-slate-100 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFindOpen((v) => !v);
                            setMoreOpen(false);
                          }}
                          className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                            findOpen ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Search className="h-3 w-3" /> Find &amp; Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleSourceView();
                            setMoreOpen(false);
                          }}
                          className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                            sourceMode ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Code2 className="h-3 w-3" /> {sourceMode ? 'Rich View' : 'HTML View'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSpellcheck((v) => !v)}
                          className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                            spellcheck ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <SpellCheck2 className="h-3 w-3" /> Spellcheck: {spellcheck ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              </>
            )}
          </div>

          {/* Optional Find & Replace Strip */}
          {findOpen && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
              <input
                type="text"
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Find text…"
                className="h-7 w-36 rounded border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder="Replace with…"
                className="h-7 w-36 rounded border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleFindReplaceAll}
                className="h-7 rounded bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                Replace all
              </button>
              <button
                type="button"
                aria-label="Close find and replace"
                onClick={() => setFindOpen(false)}
                className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Editor Writing Area or HTML Source Editor */}
          <div
            className="flex-1 overflow-y-auto bg-white"
            style={{ minHeight, maxHeight: maxHeight ? `${maxHeight}px` : undefined }}
          >
            {sourceMode ? (
              <textarea
                aria-label="HTML source editor"
                value={sourceDraft}
                onChange={(e) => {
                  const next = e.target.value;
                  setSourceDraft(next);
                  onChangeRef.current?.(next, next.replace(/<[^>]+>/g, ' ').trim());
                }}
                className="h-full min-h-[220px] w-full resize-none bg-slate-50 p-3 font-mono text-xs text-slate-800 outline-none"
                style={{ minHeight }}
              />
            ) : (
              <EditorContent editor={editor} className="min-h-full [&_.ProseMirror]:min-h-[200px]" />
            )}
          </div>
        </div>
      </TooltipProvider>
    );
  }
);
