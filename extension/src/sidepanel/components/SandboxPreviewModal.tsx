import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface SandboxPreviewModalProps {
  title: string;
  html: string;
  onClose: () => void;
}

export function SandboxPreviewModal({ title, html, onClose }: SandboxPreviewModalProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const postPreview = () => {
    // Chrome MV3 sandboxed extension pages run with an opaque "null" origin, so targetOrigin
    // must be '*' here; listener enforces event.source === window.parent + chrome-extension:// origin.
    frameRef.current?.contentWindow?.postMessage( // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
      { type: 'RENDER_INVOICE_HTML', title, html },
      '*'
    );
  };

  useEffect(() => {
    postPreview();
  }, [title, html]);

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-sheet">
        <div className="modal-head">
          <strong style={{ fontSize: 13 }}>{title}</strong>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close preview">
            <X size={16} />
          </button>
        </div>
        <iframe
          ref={frameRef}
          className="sandbox-iframe"
          src="../sandbox/preview.html"
          title={title}
          onLoad={postPreview}
        />
      </div>
    </div>
  );
}
