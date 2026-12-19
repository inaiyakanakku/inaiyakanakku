import './preview.css';

interface PreviewMessage {
  type?: string;
  title?: string;
  html?: string;
}

const titleEl = document.getElementById('preview-title');
const rootEl = document.getElementById('preview-root');
const printBtn = document.getElementById('print-btn');

let activeFrame: HTMLIFrameElement | null = null;

printBtn?.addEventListener('click', () => {
  if (activeFrame?.contentWindow) {
    activeFrame.contentWindow.focus();
    activeFrame.contentWindow.print();
  } else {
    window.print();
  }
});

function sanitizeSandboxHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

window.addEventListener('message', (event: MessageEvent<PreviewMessage>) => {
  // Only accept preview messages sent directly from the extension side panel parent
  const expectedParentOrigin = (() => {
    try {
      return document.referrer ? new URL(document.referrer).origin : '';
    } catch {
      return '';
    }
  })();
  if (event.source !== window.parent) return;
  if (!event.origin || !event.origin.startsWith('chrome-extension://')) return;
  if (expectedParentOrigin && event.origin !== expectedParentOrigin) return;

  const payload = event.data;
  if (!payload || payload.type !== 'RENDER_INVOICE_HTML' || typeof payload.html !== 'string') {
    return;
  }

  if (titleEl && payload.title) {
    titleEl.textContent = payload.title;
  }

  if (!rootEl) return;

  const frame = document.createElement('iframe');
  frame.title = payload.title || 'Invoice Preview';
  frame.className = 'preview-frame';
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.srcdoc = sanitizeSandboxHtml(payload.html);

  rootEl.replaceChildren(frame);
  activeFrame = frame;
});
