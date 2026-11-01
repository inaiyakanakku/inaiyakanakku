import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  PenTool,
  Upload,
  X,
  RotateCcw,
  Trash2,
  Check,
  CheckCircle2,
  FileSignature,
  Building2,
  Sparkles,
  Info,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  color: string;
  width: number;
}

export interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    signerName: string;
    signerDesignation: string;
    imageData: string;
    isDefault: boolean;
  }) => Promise<void>;
  initialTab?: 'draw' | 'upload';
  companyName?: string;
}

const INK_COLORS = [
  { label: 'Executive Navy', value: '#1e3a8a' },
  { label: 'Midnight Black', value: '#0f172a' },
  { label: 'Royal Blue', value: '#2563eb' },
  { label: 'Forest Green', value: '#047857' },
];

const PEN_WIDTHS = [
  { label: 'Fine', value: 1.5 },
  { label: 'Medium', value: 2.5 },
  { label: 'Bold', value: 4.0 },
];

const DESIGNATION_SUGGESTIONS = [
  'Authorized Signatory',
  'Managing Director',
  'Proprietor',
  'Partner',
  'Chief Executive Officer',
  'Finance Manager',
];

export const SignatureModal: React.FC<SignatureModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialTab = 'draw',
  companyName = 'Company',
}) => {
  const [activeTab, setActiveTab] = useState<'draw' | 'upload'>(initialTab);
  const [signerName, setSignerName] = useState('');
  const [signerDesignation, setSignerDesignation] = useState('Authorized Signatory');
  const [title, setTitle] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Drawing Pad State
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [currentStroke, setCurrentStroke] = useState<Point[] | null>(null);
  const [inkColor, setInkColor] = useState('#1e3a8a');
  const [penWidth, setPenWidth] = useState(2.5);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // Upload State
  const [uploadedImageData, setUploadedImageData] = useState<string | null>(null);
  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reset tab on open
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setErrorMsg('');
    }
  }, [isOpen, initialTab]);

  // Set default title based on name & designation
  useEffect(() => {
    if (signerName && !title) {
      setTitle(`${signerName} (${signerDesignation || 'Signature'})`);
    }
  }, [signerName, signerDesignation, title]);

  // Redraw canvas whenever strokes change
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear whole canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw all strokes
    strokes.forEach((stroke) => {
      if (stroke.points.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        const xc = (stroke.points[i].x + stroke.points[i - 1].x) / 2;
        const yc = (stroke.points[i].y + stroke.points[i - 1].y) / 2;
        ctx.quadraticCurveTo(stroke.points[i - 1].x, stroke.points[i - 1].y, xc, yc);
      }
      ctx.stroke();
    });

    // Draw active stroke in progress
    if (currentStroke && currentStroke.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = penWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.moveTo(currentStroke[0].x, currentStroke[0].y);
      for (let i = 1; i < currentStroke.length; i++) {
        const xc = (currentStroke[i].x + currentStroke[i - 1].x) / 2;
        const yc = (currentStroke[i].y + currentStroke[i - 1].y) / 2;
        ctx.quadraticCurveTo(currentStroke[i - 1].x, currentStroke[i - 1].y, xc, yc);
      }
      ctx.stroke();
    }
  }, [strokes, currentStroke, inkColor, penWidth]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  // Canvas pointer events
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (e.currentTarget.setPointerCapture) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const pt = getCanvasCoords(e);
    setIsDrawing(true);
    setCurrentStroke([pt]);
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentStroke) return;
    e.preventDefault();
    const pt = getCanvasCoords(e);
    setCurrentStroke((prev) => (prev ? [...prev, pt] : [pt]));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    setIsDrawing(false);
    if (currentStroke && currentStroke.length > 1) {
      setStrokes((prev) => [...prev, { points: currentStroke, color: inkColor, width: penWidth }]);
    }
    setCurrentStroke(null);
  };

  const handleUndo = () => {
    setStrokes((prev) => {
      const updated = prev.slice(0, -1);
      if (updated.length === 0) setHasDrawn(false);
      return updated;
    });
  };

  const handleClear = () => {
    setStrokes([]);
    setCurrentStroke(null);
    setHasDrawn(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  // Crop non-transparent canvas pixels for optimal document embedding
  const cropCanvasToDataURL = (): string | null => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) return null;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const alpha = data[(y * w + x) * 4 + 3];
        if (alpha > 15) {
          found = true;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!found) return null;

    // Add safe padding
    const pad = 12;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(w - cropX, maxX - minX + pad * 2);
    const cropH = Math.min(h - cropY, maxY - minY + pad * 2);

    const croppedCanvas = document.createElement('canvas');
    croppedCanvas.width = cropW;
    croppedCanvas.height = cropH;
    const croppedCtx = croppedCanvas.getContext('2d');
    if (!croppedCtx) return canvas.toDataURL('image/png');

    croppedCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    return croppedCanvas.toDataURL('image/png');
  };

  // File Upload Handlers
  const handleFileProcess = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, SVG, WEBP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Image size must be less than 5MB.');
      return;
    }

    setErrorMsg('');
    setUploadFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setUploadedImageData(result);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  // Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!signerName.trim()) {
      setErrorMsg('Signer full name is required.');
      return;
    }

    let finalImageData: string | null = null;
    if (activeTab === 'draw') {
      finalImageData = cropCanvasToDataURL();
      if (!finalImageData) {
        setErrorMsg('Please draw your signature on the notepad before saving.');
        return;
      }
    } else {
      if (!uploadedImageData) {
        setErrorMsg('Please upload a signature image file before saving.');
        return;
      }
      finalImageData = uploadedImageData;
    }

    setSaving(true);
    try {
      await onSave({
        title: title.trim() || `${signerName.trim()} (${signerDesignation.trim() || 'Signatory'})`,
        signerName: signerName.trim(),
        signerDesignation: signerDesignation.trim() || 'Authorized Signatory',
        imageData: finalImageData,
        isDefault,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save signature asset.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-5 animate-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between border-b border-border pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-primary/10 text-primary rounded-lg">
              <FileSignature className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground">Register Commercial Signature</h3>
              <p className="text-xs text-muted-foreground">
                Create a digital signature pad or upload an image stamp for tax invoices and receipts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground cursor-pointer p-1.5 rounded-lg hover:bg-muted/50 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* TAB BUTTONS: DRAW NOTEPAD VS UPLOAD FILE */}
        <div className="flex items-center gap-2 border-b border-border pb-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('draw')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              activeTab === 'draw'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>Draw on Notepad</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              activeTab === 'upload'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Signature Image</span>
          </button>
        </div>

        {/* ERROR NOTIFICATION */}
        {errorMsg && (
          <div className="shrink-0 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-lg font-medium flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* SCROLLABLE BODY */}
        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto pr-1 flex-1">
          {activeTab === 'draw' ? (
            /* TAB 1: DRAW SIGNATURE NOTEPAD */
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <PenTool className="h-3.5 w-3.5 text-primary" />
                  Digital Signature Notepad
                </span>
                <span className="text-[11px]">Use mouse, trackpad, or touch stylus</span>
              </div>

              {/* DRAWING CANVAS NOTEPAD CONTAINER */}
              <div className="relative border-2 border-border/80 rounded-xl bg-card overflow-hidden shadow-inner select-none">
                {/* Visual Notepad Paper Guideline */}
                <div className="absolute inset-0 pointer-events-none opacity-20 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:16px_16px]" />

                {/* Signature Base Rule Line */}
                <div className="absolute bottom-10 left-6 right-6 border-b border-primary/20 pointer-events-none flex items-center justify-between text-[10px] text-muted-foreground/60 select-none">
                  <span>Sign above this line (X)</span>
                  <span>Legal Signature Zone</span>
                </div>

                <canvas
                  ref={canvasRef}
                  width={600}
                  height={200}
                  className="w-full h-[180px] sm:h-[200px] cursor-crosshair touch-none bg-transparent relative z-10"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                />

                {!hasDrawn && strokes.length === 0 && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0 text-muted-foreground/40 text-xs">
                    <PenTool className="h-6 w-6 mb-1 opacity-50" />
                    <span>Scribble or draw your signature here</span>
                  </div>
                )}
              </div>

              {/* NOTEPAD CONTROLS BAR: COLORS, WIDTH, UNDO, CLEAR */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 bg-muted/30 border border-border/70 rounded-xl">
                {/* Pen Colors */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground mr-1">Ink:</span>
                  {INK_COLORS.map((col) => (
                    <button
                      key={col.value}
                      type="button"
                      onClick={() => setInkColor(col.value)}
                      title={col.label}
                      className={`h-6 w-6 rounded-full border-2 transition-transform cursor-pointer flex items-center justify-center ${
                        inkColor === col.value ? 'scale-110 border-primary ring-2 ring-primary/30' : 'border-background/80 hover:scale-105'
                      }`}
                      style={{ backgroundColor: col.value }}
                    >
                      {inkColor === col.value && <Check className="h-3 w-3 text-white" />}
                    </button>
                  ))}
                </div>

                {/* Pen Width */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-muted-foreground mr-1">Thickness:</span>
                  {PEN_WIDTHS.map((pw) => (
                    <button
                      key={pw.label}
                      type="button"
                      onClick={() => setPenWidth(pw.value)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                        penWidth === pw.value
                          ? 'bg-primary text-primary-foreground font-bold'
                          : 'bg-card text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {pw.label}
                    </button>
                  ))}
                </div>

                {/* Undo & Clear */}
                <div className="flex items-center gap-1.5 ml-auto">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleUndo}
                    disabled={strokes.length === 0}
                    className="h-7 text-[11px] px-2.5 gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Undo</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClear}
                    disabled={strokes.length === 0 && !hasDrawn}
                    className="h-7 text-[11px] px-2.5 gap-1 text-destructive hover:text-destructive cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Clear</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            /* TAB 2: UPLOAD SIGNATURE IMAGE */
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <Upload className="h-3.5 w-3.5 text-primary" />
                  Upload Image or Scanned Stamp
                </span>
                <span className="text-[11px]">PNG, JPEG, WEBP or SVG (Max 5MB)</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileProcess(e.target.files[0]);
                  }
                }}
              />

              {uploadedImageData ? (
                /* PREVIEW UPLOADED SIGNATURE */
                <div className="border border-border rounded-xl p-4 bg-muted/10 space-y-3">
                  <div className="h-32 bg-card border border-border/80 rounded-lg flex items-center justify-center p-3 relative group">
                    <img
                      src={uploadedImageData}
                      alt="Uploaded signature preview"
                      className="max-h-28 max-w-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-mono truncate max-w-xs">{uploadFileName}</span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-7 text-xs cursor-pointer"
                      >
                        Change File
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setUploadedImageData(null);
                          setUploadFileName('');
                        }}
                        className="h-7 text-xs text-destructive hover:text-destructive cursor-pointer"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                /* DROPZONE */
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 ${
                    isDragOver
                      ? 'border-primary bg-primary/5 scale-[0.99]'
                      : 'border-border hover:border-primary/60 hover:bg-muted/20'
                  }`}
                >
                  <div className="p-3 bg-primary/10 text-primary rounded-full">
                    <Upload className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">Click to upload or drag & drop</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Transparent PNG or high-contrast image recommended
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SIGNATORY METADATA FORM */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Signer Full Name <span className="text-destructive">*</span>
              </label>
              <Input
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="e.g. Sundaresan K"
                required
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Designation / Role</label>
              <Input
                value={signerDesignation}
                onChange={(e) => setSignerDesignation(e.target.value)}
                placeholder="e.g. Managing Director"
                className="text-xs"
              />
            </div>
          </div>

          {/* QUICK DESIGNATION SUGGESTIONS */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-muted-foreground font-medium">Quick suggestions:</span>
            {DESIGNATION_SUGGESTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSignerDesignation(d)}
                className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                  signerDesignation === d
                    ? 'bg-primary/10 border-primary/30 text-primary font-semibold'
                    : 'bg-card border-border text-muted-foreground hover:bg-muted'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Asset Title / Label</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Primary Company Stamp"
              className="text-xs"
            />
          </div>

          {/* DEFAULT SIGNATURE TOGGLE */}
          <div className="flex items-center gap-2 p-3 bg-muted/20 border border-border/60 rounded-xl">
            <input
              type="checkbox"
              id="modalDefaultSig"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="rounded text-primary cursor-pointer h-4 w-4"
            />
            <label htmlFor="modalDefaultSig" className="text-xs text-foreground cursor-pointer font-medium select-none">
              Set as primary default signature on all newly generated commercial invoices
            </label>
          </div>

          {/* LIVE DOCUMENT STAMP PREVIEW */}
          {(hasDrawn || uploadedImageData) && signerName && (
            <div className="p-3 bg-muted/30 border border-border rounded-xl space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-primary" /> Live Document Stamp Preview
              </span>
              <div className="max-w-xs bg-card border border-border/80 rounded-lg p-3 text-right space-y-1 shadow-2xs ml-auto">
                <p className="text-[10px] text-muted-foreground">For {companyName}</p>
                <div className="h-14 flex items-center justify-end">
                  {activeTab === 'draw' ? (
                    <span className="text-[11px] font-serif italic text-primary font-bold">
                      [Digital Signature: {signerName}]
                    </span>
                  ) : (
                    <img
                      src={uploadedImageData || ''}
                      alt="Stamp"
                      className="max-h-12 max-w-[140px] object-contain ml-auto"
                    />
                  )}
                </div>
                <div className="border-t border-border pt-1">
                  <p className="text-xs font-bold text-foreground leading-tight">{signerName}</p>
                  <p className="text-[10px] text-muted-foreground leading-tight">
                    {signerDesignation || 'Authorized Signatory'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* MODAL ACTIONS */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={saving}
              className="cursor-pointer text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={saving}
              disabled={saving}
              className="btn-save text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{saving ? 'Registering...' : 'Save Signature Asset'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

