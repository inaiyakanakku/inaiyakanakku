import React, { useMemo } from 'react';
import { generateBarcodeSVG, downloadBarcodeImage } from '@/lib/barcodeGenerator';
import { Download, Printer, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { notifySuccess } from '@/lib/notify';

interface BarcodeDisplayProps {
  value: string;
  productName?: string;
  height?: number;
  barWidth?: number;
  includeText?: boolean;
  showActions?: boolean;
  className?: string;
}

export function BarcodeDisplay({
  value,
  productName,
  height = 48,
  barWidth = 2,
  includeText = true,
  showActions = true,
  className = '',
}: BarcodeDisplayProps) {
  const [copied, setCopied] = React.useState(false);

  const svgContent = useMemo(() => {
    if (!value || !value.trim()) return '';
    return generateBarcodeSVG(value.trim(), {
      height,
      barWidth,
      includeText,
      margin: 8,
      color: '#111827',
      bgColor: '#ffffff',
    });
  }, [value, height, barWidth, includeText]);

  if (!value || !value.trim()) {
    return (
      <div className={`p-4 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground ${className}`}>
        No SKU or Barcode provided
      </div>
    );
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    notifySuccess('Barcode / SKU copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const filename = productName ? `${productName.toLowerCase().replace(/\s+/g, '-')}-barcode` : `barcode-${value}`;
    downloadBarcodeImage(value, filename, {
      height: 60,
      barWidth: 2,
      includeText: true,
      margin: 16,
    });
    notifySuccess('Barcode downloaded as PNG');
  };

  const escapeHtmlStr = (raw: string) =>
    String(raw || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeSvg = String(svgContent || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=450,height=300,noopener,noreferrer');
    if (!printWindow) return;

    const safeTitle = escapeHtmlStr(value);
    const safeProduct = productName ? escapeHtmlStr(productName) : '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print Barcode - ${safeTitle}</title>
          <style>
            body {
              font-family: system-ui, -apple-system, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              padding: 24px;
              margin: 0;
            }
            .title {
              font-size: 14px;
              font-weight: bold;
              margin-bottom: 8px;
            }
            .barcode-box {
              border: 1px solid #ddd;
              padding: 12px;
              border-radius: 8px;
              display: inline-block;
              background: #fff;
            }
          </style>
        </head>
        <body>
          ${safeProduct ? `<div class="title">${safeProduct}</div>` : ''}
          <div class="barcode-box">
            ${safeSvg}
          </div>
          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() { window.close(); }
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className={`flex flex-col items-center bg-white dark:bg-card border border-border/70 rounded-xl p-3 shadow-2xs ${className}`}>
      <div
        className="w-full flex items-center justify-center overflow-x-auto p-1 bg-white rounded-lg"
        dangerouslySetInnerHTML={{ __html: safeSvg }}
      />
      {showActions && (
        <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-border/40 w-full justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            title="Copy SKU code"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-600 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDownload}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            title="Download PNG Barcode"
          >
            <Download className="h-3 w-3 mr-1" />
            Download
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handlePrint}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            title="Print Barcode Label"
          >
            <Printer className="h-3 w-3 mr-1" />
            Print
          </Button>
        </div>
      )}
    </div>
  );
}
