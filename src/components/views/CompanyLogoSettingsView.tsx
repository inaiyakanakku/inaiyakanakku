import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { appConfirm } from '@/lib/appDialog';
import {
  Upload,
  Image as ImageIcon,
  Crop,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  ZoomIn,
  ZoomOut,
  Sun,
  Contrast,
  Sliders,
  Sparkles,
  Check,
  X,
  Trash2,
  Eye,
  Layout,
  FileText,
  Receipt,
  RefreshCw,
  Building2,
  CheckCircle2,
  AlertCircle,
  Maximize2,
  Moon,
  Info,
  Palette,
  Save,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';

export interface CompanyLogoSettingsViewProps {
  activeCompany: { id: string; displayName: string; legalName?: string; role?: string };
  token: string;
  companyProfile?: any;
  onLogoUpdated?: (newLogoUrl: string | null, settings?: any) => void;
  onCancel?: () => void;
}

export type AspectRatioType = '1:1' | '4:1' | '3:2' | '16:9' | 'original';
export type LogoShapeType = 'square' | 'rounded' | 'squircle' | 'circle';
export type PreviewContextType = 'header' | 'invoice' | 'thermal' | 'avatar';

export interface LogoEditState {
  aspectRatio: AspectRatioType;
  zoom: number;
  rotation: number; // 0, 90, 180, 270
  flipH: boolean;
  flipV: boolean;
  brightness: number; // -50 to 50
  contrast: number; // -50 to 50
  grayscale: boolean;
  invert: boolean;
  backgroundColor: 'transparent' | '#ffffff' | '#0f172a';
  shape: LogoShapeType;
}

const DEFAULT_EDIT_STATE: LogoEditState = {
  aspectRatio: '1:1',
  zoom: 1,
  rotation: 0,
  flipH: false,
  flipV: false,
  brightness: 0,
  contrast: 0,
  grayscale: false,
  invert: false,
  backgroundColor: 'transparent',
  shape: 'rounded',
};

// Preset Sample Logos so users can test immediately without external files
const SAMPLE_PRESET_LOGOS = [
  {
    id: 'millet',
    name: '🌾 AK Millets Organic',
    description: 'Emerald & Gold Millet emblem',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#064E3B" />
          <stop offset="100%" stop-color="#047857" />
        </linearGradient>
        <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FCD34D" />
          <stop offset="100%" stop-color="#F59E0B" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" rx="80" fill="url(#bgGrad)"/>
      <circle cx="200" cy="180" r="100" fill="none" stroke="url(#goldGrad)" stroke-width="8" stroke-dasharray="16 10"/>
      <!-- Stalk of Millets -->
      <path d="M 200,260 Q 195,190 200,100" stroke="url(#goldGrad)" stroke-width="10" stroke-linecap="round"/>
      <ellipse cx="175" cy="130" rx="18" ry="32" transform="rotate(-30 175 130)" fill="url(#goldGrad)"/>
      <ellipse cx="225" cy="130" rx="18" ry="32" transform="rotate(30 225 130)" fill="url(#goldGrad)"/>
      <ellipse cx="165" cy="185" rx="18" ry="32" transform="rotate(-35 165 185)" fill="url(#goldGrad)"/>
      <ellipse cx="235" cy="185" rx="18" ry="32" transform="rotate(35 235 185)" fill="url(#goldGrad)"/>
      <ellipse cx="200" cy="95" rx="16" ry="28" fill="url(#goldGrad)"/>
      <text x="200" y="325" font-family="system-ui, -apple-system, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF" text-anchor="middle" letter-spacing="4">AK MILLETS</text>
      <text x="200" y="355" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600" fill="#FCD34D" text-anchor="middle" letter-spacing="3">ORGANIC FOODS</text>
    </svg>`,
  },
  {
    id: 'apex',
    name: '⚡ Apex Tech Labs',
    description: 'Electric Indigo & Cyan Hexagon Monogram',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <defs>
        <linearGradient id="apexGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#4F46E5" />
          <stop offset="50%" stop-color="#2563EB" />
          <stop offset="100%" stop-color="#06B6D4" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" rx="80" fill="#0F172A"/>
      <polygon points="200,60 330,135 330,285 200,360 70,285 70,135" fill="none" stroke="url(#apexGrad)" stroke-width="12"/>
      <polygon points="200,105 295,160 295,270 200,325 105,270 105,160" fill="url(#apexGrad)" opacity="0.15"/>
      <path d="M 140,260 L 200,120 L 260,260 M 165,215 L 235,215" stroke="#FFFFFF" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <circle cx="200" cy="120" r="12" fill="#06B6D4"/>
    </svg>`,
  },
  {
    id: 'roasters',
    name: '☕ Royal Cafe Roasters',
    description: 'Artisanal Warm Amber Badge',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <defs>
        <linearGradient id="coffeeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#78350F" />
          <stop offset="100%" stop-color="#B45309" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" rx="80" fill="#FEF3C7"/>
      <circle cx="200" cy="200" r="160" fill="none" stroke="url(#coffeeGrad)" stroke-width="10"/>
      <circle cx="200" cy="200" r="142" fill="none" stroke="url(#coffeeGrad)" stroke-width="3" stroke-dasharray="6 6"/>
      <path d="M 130,190 C 130,240 180,250 200,250 C 220,250 270,240 270,190 L 130,190 Z" fill="url(#coffeeGrad)"/>
      <path d="M 270,195 C 295,195 305,215 295,230 C 285,240 265,240 260,235" fill="none" stroke="url(#coffeeGrad)" stroke-width="8" stroke-linecap="round"/>
      <path d="M 160,165 Q 170,135 160,115 M 200,165 Q 210,135 200,115 M 240,165 Q 250,135 240,115" fill="none" stroke="#D97706" stroke-width="6" stroke-linecap="round"/>
      <text x="200" y="295" font-family="Georgia, serif" font-size="28" font-weight="bold" fill="#78350F" text-anchor="middle">ROYAL ROASTERS</text>
    </svg>`,
  },
];

export const CompanyLogoSettingsView: React.FC<CompanyLogoSettingsViewProps> = ({
  activeCompany,
  token,
  companyProfile,
  onLogoUpdated,
  onCancel,
}) => {
  // Current active server logo
  const currentSavedLogo = companyProfile?.logo_file_id || null;

  // Unprocessed source image (original upload before edits)
  const [sourceImage, setSourceImage] = useState<string | null>(currentSavedLogo);
  const [sourceMeta, setSourceMeta] = useState<{ width: number; height: number; name: string } | null>(null);

  // Editable transformation parameters
  const [editState, setEditState] = useState<LogoEditState>(DEFAULT_EDIT_STATE);

  // Snapshot of saved state to detect isDirty
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => {
    return JSON.stringify({
      logo: currentSavedLogo,
      editState: DEFAULT_EDIT_STATE,
    });
  });

  // Final processed image (output of HTML5 canvas)
  const [processedImage, setProcessedImage] = useState<string | null>(currentSavedLogo);

  // Preview context tabs: header, invoice, thermal, avatar
  const [previewContext, setPreviewContext] = useState<PreviewContextType>('invoice');
  const [previewDarkBg, setPreviewDarkBg] = useState<boolean>(false);

  // UI state
  const [saving, setSaving] = useState<boolean>(false);
  const [removing, setRemoving] = useState<boolean>(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Check if form has unsaved modifications
  const currentSnapshot = useMemo(() => {
    return JSON.stringify({
      logo: processedImage,
      editState,
    });
  }, [processedImage, editState]);

  const isDirty = useMemo(() => {
    return currentSnapshot !== savedSnapshot;
  }, [currentSnapshot, savedSnapshot]);

  // Load initial logo from backend if available
  useEffect(() => {
    if (currentSavedLogo) {
      setSourceImage(currentSavedLogo);
      setProcessedImage(currentSavedLogo);
      setSavedSnapshot(
        JSON.stringify({
          logo: currentSavedLogo,
          editState: DEFAULT_EDIT_STATE,
        })
      );
    }
  }, [currentSavedLogo]);

  // -------------------------------------------------------------
  // HTML5 CANVAS PROCESSING ENGINE: APPLIES ALL BASIC EDITS
  // -------------------------------------------------------------
  const renderProcessedCanvas = useCallback(() => {
    if (!sourceImage) {
      setProcessedImage(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setSourceMeta({ width: img.naturalWidth, height: img.naturalHeight, name: 'logo.png' });

      // Determine canvas dimensions based on chosen aspect ratio
      let targetW = 600;
      let targetH = 600;

      switch (editState.aspectRatio) {
        case '1:1':
          targetW = 600;
          targetH = 600;
          break;
        case '4:1':
          targetW = 800;
          targetH = 200;
          break;
        case '3:2':
          targetW = 600;
          targetH = 400;
          break;
        case '16:9':
          targetW = 640;
          targetH = 360;
          break;
        case 'original':
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            const maxDim = 600;
            const ratio = img.naturalWidth / img.naturalHeight;
            if (ratio >= 1) {
              targetW = maxDim;
              targetH = Math.round(maxDim / ratio);
            } else {
              targetH = maxDim;
              targetW = Math.round(maxDim * ratio);
            }
          }
          break;
      }

      const canvas = canvasRef.current || document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Clear background
      ctx.clearRect(0, 0, targetW, targetH);
      if (editState.backgroundColor !== 'transparent') {
        ctx.fillStyle = editState.backgroundColor;
        ctx.fillRect(0, 0, targetW, targetH);
      }

      ctx.save();

      // 2. Shape clipping
      if (editState.shape === 'circle') {
        const radius = Math.min(targetW, targetH) / 2;
        ctx.beginPath();
        ctx.arc(targetW / 2, targetH / 2, radius, 0, Math.PI * 2);
        ctx.clip();
      } else if (editState.shape === 'squircle') {
        const r = Math.min(targetW, targetH) * 0.22;
        ctx.beginPath();
        ctx.roundRect(0, 0, targetW, targetH, r);
        ctx.clip();
      } else if (editState.shape === 'rounded') {
        const r = Math.min(targetW, targetH) * 0.1;
        ctx.beginPath();
        ctx.roundRect(0, 0, targetW, targetH, r);
        ctx.clip();
      }

      // 3. Translate to center for rotation, scale, flip
      ctx.translate(targetW / 2, targetH / 2);

      // Rotation
      ctx.rotate((editState.rotation * Math.PI) / 180);

      // Scale & Flip
      const scaleX = (editState.flipH ? -1 : 1) * editState.zoom;
      const scaleY = (editState.flipV ? -1 : 1) * editState.zoom;
      ctx.scale(scaleX, scaleY);

      // 4. Filters: Brightness, Contrast, Grayscale, Invert
      const bPct = 100 + editState.brightness;
      const cPct = 100 + editState.contrast;
      const gray = editState.grayscale ? 'grayscale(100%)' : '';
      const inv = editState.invert ? 'invert(100%)' : '';
      ctx.filter = `brightness(${bPct}%) contrast(${cPct}%) ${gray} ${inv}`.trim();

      // 5. Draw image centered
      // Compute fit sizing
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const containerRatio = targetW / targetH;
      let drawW = targetW;
      let drawH = targetH;

      if (imgRatio > containerRatio) {
        drawW = targetW;
        drawH = targetW / imgRatio;
      } else {
        drawH = targetH;
        drawW = targetH * imgRatio;
      }

      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // 6. Export to high-res data URL
      const dataUrl = canvas.toDataURL('image/png', 0.95);
      setProcessedImage(dataUrl);
    };

    img.src = sourceImage;
  }, [sourceImage, editState]);

  // Re-render canvas whenever source image or edit controls change
  useEffect(() => {
    renderProcessedCanvas();
  }, [renderProcessedCanvas]);

  // -------------------------------------------------------------
  // FILE UPLOAD & PRESET HANDLERS
  // -------------------------------------------------------------
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadLocalFile(file);
  };

  const loadLocalFile = (file: File) => {
    setErrorNotice(null);
    if (!file.type.startsWith('image/')) {
      setErrorNotice('Please upload a valid image file (PNG, JPG, SVG, WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorNotice('File size exceeds the 10MB limit. Please upload a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setSourceImage(result);
      setEditState(DEFAULT_EDIT_STATE);
      setSuccessNotice(`Uploaded "${file.name}" (${(file.size / 1024).toFixed(1)} KB)`);
      setTimeout(() => setSuccessNotice(null), 3500);
    };
    reader.onerror = () => {
      setErrorNotice('Failed to read the image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSelectPreset = (preset: typeof SAMPLE_PRESET_LOGOS[0]) => {
    const base64 = `data:image/svg+xml;utf8,${encodeURIComponent(preset.svg)}`;
    setSourceImage(base64);
    setEditState(DEFAULT_EDIT_STATE);
    setSuccessNotice(`Loaded sample template: ${preset.name}`);
    setTimeout(() => setSuccessNotice(null), 3000);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadLocalFile(file);
  };

  // -------------------------------------------------------------
  // SAVING & PERSISTENCE
  // -------------------------------------------------------------
  const handleSaveLogo = async () => {
    if (!token || !activeCompany || !processedImage) return;
    setSaving(true);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/logo`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          logoData: processedImage,
          logoSettings: editState,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to save company logo.');

      // Update snapshot to mark clean
      setSavedSnapshot(currentSnapshot);
      setSuccessNotice('Company logo and branding configurations saved successfully!');
      setTimeout(() => setSuccessNotice(null), 4000);

      if (onLogoUpdated) {
        onLogoUpdated(processedImage, editState);
      }
    } catch (err: any) {
      setErrorNotice(err.message || 'Error occurred while saving company logo.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelChanges = () => {
    try {
      const saved = JSON.parse(savedSnapshot);
      setProcessedImage(saved.logo);
      setSourceImage(saved.logo);
      setEditState(saved.editState || DEFAULT_EDIT_STATE);
      setErrorNotice(null);
      if (onCancel) onCancel();
    } catch {
      setEditState(DEFAULT_EDIT_STATE);
    }
  };

  const handleRemoveLogo = async () => {
    if (!(await appConfirm({ title: 'Remove Company Logo', message: 'Are you sure you want to remove the company logo? This will revert back to the default icon across invoices and navigation.', confirmLabel: 'Remove Logo' }))) {
      return;
    }

    setRemoving(true);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/logo`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error?.message || 'Failed to remove company logo.');
      }

      setSourceImage(null);
      setProcessedImage(null);
      setEditState(DEFAULT_EDIT_STATE);
      setSavedSnapshot(
        JSON.stringify({
          logo: null,
          editState: DEFAULT_EDIT_STATE,
        })
      );
      setSuccessNotice('Company logo removed successfully.');
      setTimeout(() => setSuccessNotice(null), 4000);

      if (onLogoUpdated) {
        onLogoUpdated(null, null);
      }
    } catch (err: any) {
      setErrorNotice(err.message || 'Error removing logo.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-background overflow-hidden">
      {/* Hidden processing canvas */}
      <canvas ref={canvasRef} className="hidden" />

      {/* FIXED HEADER: Matches Company Details canonical design */}
      <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg">
                <ImageIcon className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">Company Logo &amp; Branding Studio</h1>
              <Badge tone="outline" className="font-mono text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200/60 dark:border-blue-800/40">
                Brand Customizer
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Upload your official brand mark, apply in-browser edits (crop, rotation, zoom, brightness, grayscale), and preview across invoices and navigation.
            </p>
          </div>

          {/* Action Button Cluster: Save is First, Cancel is Next */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {isDirty && (
              <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
                Unsaved changes
              </span>
            )}
            <Button
              type="button"
              variant="save"
              size="sm"
              onClick={handleSaveLogo}
              disabled={saving || !isDirty || !processedImage}
              className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCancelChanges}
              disabled={saving || !isDirty}
              className="h-8 text-xs gap-1.5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </Button>

            {currentSavedLogo && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRemoveLogo}
                disabled={removing || saving}
                className="h-8 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 gap-1.5 cursor-pointer"
                title="Remove existing logo"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{removing ? 'Removing...' : 'Delete Logo'}</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* INDEPENDENT SCROLLABLE BODY */}
      <div className="flex-1 min-w-0 overflow-y-auto bg-background">
        <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
          {/* Notifications */}
      {successNotice && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 animate-in fade-in duration-150">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-800 dark:text-rose-300 flex items-center gap-2 animate-in fade-in duration-150">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* Grid: Left Column (Upload & Studio Controls) vs Right Column (Interactive Live Previews) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* ============================================================== */}
        {/* LEFT COLUMN: UPLOAD & EDITING CONTROLS (7 Cols) */}
        {/* ============================================================== */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Upload Dropzone Card */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Upload className="h-4 w-4 text-primary" /> Upload Image File
              </h3>
              <span className="text-[11px] text-muted-foreground font-mono">PNG, JPG, SVG, WebP (Max 10MB)</span>
            </div>

            {/* Drop Zone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                isDragOver
                  ? 'border-primary bg-primary/10 scale-[1.01]'
                  : 'border-border/80 hover:border-primary/60 hover:bg-muted/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                <Upload className="h-6 w-6" />
              </div>
              <p className="text-xs font-semibold text-foreground">
                Click to browse or drag and drop your logo file here
              </p>
              <p className="text-[11px] text-muted-foreground mt-1">
                Transparent PNG or crisp SVG formats provide the best printing results.
              </p>
            </div>

            {/* Quick Test Presets */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Or pick a sample brand logo to test:
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SAMPLE_PRESET_LOGOS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p)}
                    className="p-2.5 rounded-lg border border-border/70 hover:border-primary/60 bg-muted/20 hover:bg-muted/60 text-left text-xs transition-all flex items-center gap-2.5 cursor-pointer"
                  >
                    <div
                      className="w-8 h-8 rounded-md shrink-0 bg-white/90 dark:bg-black/40 p-0.5 border border-border flex items-center justify-center overflow-hidden"
                      dangerouslySetInnerHTML={{ __html: p.svg }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground truncate">{p.name}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{p.description}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Image Editing Studio Card */}
          {sourceImage && (
            <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-5 animate-in slide-in-from-top-2 duration-150">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold text-foreground">Basic Image Edits &amp; Adjustments</h3>
                  {isDirty && (
                    <Badge tone="warning" size="sm" className="text-[10px] py-0 px-1.5">
                      Edits Unsaved
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditState(DEFAULT_EDIT_STATE)}
                  className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reset Edits
                </Button>
              </div>

              {/* Aspect Ratio Cropping */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Crop className="h-3.5 w-3.5 text-muted-foreground" /> Aspect Ratio Cropping
                  </span>
                  <span className="text-[11px] text-muted-foreground font-mono">Current: {editState.aspectRatio}</span>
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { id: '1:1', label: '1:1 Square', desc: 'Avatar / Icon' },
                    { id: '4:1', label: '4:1 Banner', desc: 'Wide Header' },
                    { id: '3:2', label: '3:2 Classic', desc: 'Standard' },
                    { id: '16:9', label: '16:9 Wide', desc: 'Letterhead' },
                    { id: 'original', label: 'Original', desc: 'Uncropped' },
                  ].map((ratio) => (
                    <button
                      key={ratio.id}
                      type="button"
                      onClick={() => setEditState({ ...editState, aspectRatio: ratio.id as AspectRatioType })}
                      className={`p-2 rounded-lg border text-center transition-all cursor-pointer ${
                        editState.aspectRatio === ratio.id
                          ? 'border-primary bg-primary/10 text-primary font-semibold shadow-2xs'
                          : 'border-border/70 hover:border-border hover:bg-muted/40 text-muted-foreground'
                      }`}
                    >
                      <div className="text-xs">{ratio.label}</div>
                      <div className="text-[9px] opacity-70 truncate">{ratio.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Rotation & Flip Controls */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <RotateCw className="h-3.5 w-3.5 text-muted-foreground" /> Rotation &amp; Orientation
                  </span>
                  <span className="text-[11px] text-muted-foreground font-mono">{editState.rotation}°</span>
                </label>
                <div className="grid grid-cols-4 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditState({ ...editState, rotation: (editState.rotation + 90) % 360 })}
                    className="text-xs gap-1.5 h-8.5"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Rotate 90°</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditState({ ...editState, rotation: (editState.rotation + 270) % 360 })}
                    className="text-xs gap-1.5 h-8.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Rotate -90°</span>
                  </Button>
                  <Button
                    type="button"
                    variant={editState.flipH ? 'save' : 'outline'}
                    size="sm"
                    onClick={() => setEditState({ ...editState, flipH: !editState.flipH })}
                    className="text-xs gap-1.5 h-8.5"
                  >
                    <FlipHorizontal className="h-3.5 w-3.5" />
                    <span>Flip H</span>
                  </Button>
                  <Button
                    type="button"
                    variant={editState.flipV ? 'save' : 'outline'}
                    size="sm"
                    onClick={() => setEditState({ ...editState, flipV: !editState.flipV })}
                    className="text-xs gap-1.5 h-8.5"
                  >
                    <FlipVertical className="h-3.5 w-3.5" />
                    <span>Flip V</span>
                  </Button>
                </div>
              </div>

              {/* Zoom & Scaling Slider */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Maximize2 className="h-3.5 w-3.5 text-muted-foreground" /> Zoom / Scaling
                  </span>
                  <span className="font-mono text-muted-foreground">{Math.round(editState.zoom * 100)}%</span>
                </div>
                <div className="flex items-center gap-3">
                  <ZoomOut className="h-4 w-4 text-muted-foreground" />
                  <input
                    type="range"
                    min="0.5"
                    max="2.5"
                    step="0.05"
                    value={editState.zoom}
                    onChange={(e) => setEditState({ ...editState, zoom: parseFloat(e.target.value) })}
                    className="w-full accent-primary h-1.5 bg-muted rounded-lg cursor-pointer"
                  />
                  <ZoomIn className="h-4 w-4 text-muted-foreground" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditState({ ...editState, zoom: 1 })}
                    className="h-6 text-[10px] px-1.5"
                  >
                    100%
                  </Button>
                </div>
              </div>

              {/* Brightness & Contrast Sliders */}
              <div className="grid sm:grid-cols-2 gap-4 pt-1">
                {/* Brightness */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground flex items-center gap-1">
                      <Sun className="h-3.5 w-3.5 text-amber-500" /> Brightness
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">{editState.brightness > 0 ? `+${editState.brightness}` : editState.brightness}</span>
                  </div>
                  <input
                    type="range"
                    min="-50"
                    max="50"
                    step="5"
                    value={editState.brightness}
                    onChange={(e) => setEditState({ ...editState, brightness: parseInt(e.target.value, 10) })}
                    className="w-full accent-primary h-1.5 bg-muted rounded-lg cursor-pointer"
                  />
                </div>

                {/* Contrast */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground flex items-center gap-1">
                      <Contrast className="h-3.5 w-3.5 text-indigo-500" /> Contrast
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">{editState.contrast > 0 ? `+${editState.contrast}` : editState.contrast}</span>
                  </div>
                  <input
                    type="range"
                    min="-50"
                    max="50"
                    step="5"
                    value={editState.contrast}
                    onChange={(e) => setEditState({ ...editState, contrast: parseInt(e.target.value, 10) })}
                    className="w-full accent-primary h-1.5 bg-muted rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              {/* Filter Toggles: Monochrome & Dark Mode Invert */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border/80 hover:bg-muted/30 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={editState.grayscale}
                    onChange={(e) => setEditState({ ...editState, grayscale: e.target.checked })}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <div>
                    <span className="font-semibold text-foreground block">Thermal / Monochrome Mode</span>
                    <span className="text-[10px] text-muted-foreground">High-contrast B&amp;W for POS receipt printers</span>
                  </div>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border/80 hover:bg-muted/30 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={editState.invert}
                    onChange={(e) => setEditState({ ...editState, invert: e.target.checked })}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <div>
                    <span className="font-semibold text-foreground block">Invert Color Values</span>
                    <span className="text-[10px] text-muted-foreground">Makes dark logos pop on deep dark backgrounds</span>
                  </div>
                </label>
              </div>

              {/* Shape / Border Radius Selection */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-muted-foreground" /> Display Shape Geometry
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: 'rounded', label: 'Rounded Rect', shapeClass: 'rounded-lg' },
                    { id: 'squircle', label: 'Squircle', shapeClass: 'rounded-2xl' },
                    { id: 'circle', label: 'Full Circle', shapeClass: 'rounded-full' },
                    { id: 'square', label: 'Sharp Square', shapeClass: 'rounded-none' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setEditState({ ...editState, shape: s.id as LogoShapeType })}
                      className={`p-2 rounded-lg border text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        editState.shape === s.id
                          ? 'border-primary bg-primary/10 text-primary font-semibold shadow-2xs'
                          : 'border-border/70 hover:border-border hover:bg-muted/40 text-muted-foreground'
                      }`}
                    >
                      <div className={`w-3.5 h-3.5 border-2 border-current ${s.shapeClass}`} />
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Background Color Fill */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-muted-foreground" /> Canvas Background Fill
                </label>
                <div className="flex items-center gap-3">
                  {[
                    { id: 'transparent', label: 'Transparent (Alpha)' },
                    { id: '#ffffff', label: 'Solid White (#FFF)' },
                    { id: '#0f172a', label: 'Solid Slate Dark (#0F172A)' },
                  ].map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setEditState({ ...editState, backgroundColor: bg.id as any })}
                      className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-2 cursor-pointer transition-all ${
                        editState.backgroundColor === bg.id
                          ? 'border-primary bg-primary/10 text-primary font-semibold shadow-2xs'
                          : 'border-border/70 hover:border-border hover:bg-muted/40 text-muted-foreground'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-border shrink-0"
                        style={{
                          backgroundColor: bg.id === 'transparent' ? 'transparent' : bg.id,
                          backgroundImage:
                            bg.id === 'transparent'
                              ? 'repeating-conic-gradient(#808080 0% 25%, #ffffff 0% 50%) 50% / 8px 8px'
                              : 'none',
                        }}
                      />
                      <span>{bg.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ============================================================== */}
        {/* RIGHT COLUMN: MULTI-CONTEXT LIVE PREVIEWS (5 Cols) */}
        {/* ============================================================== */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4 sticky top-4">
            {/* Preview Card Header with Context Selector */}
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">Live Context Previews</h3>
              </div>
              {/* Dark mode background preview toggle */}
              <button
                type="button"
                onClick={() => setPreviewDarkBg(!previewDarkBg)}
                className={`p-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  previewDarkBg
                    ? 'border-indigo-500 bg-indigo-500/10 text-indigo-400'
                    : 'border-border text-muted-foreground hover:text-foreground'
                }`}
                title="Toggle preview contrast mode"
              >
                <Moon className="h-3.5 w-3.5" />
                <span className="text-[10px] font-mono">{previewDarkBg ? 'Dark BG' : 'Light BG'}</span>
              </button>
            </div>

            {/* Context Switcher Buttons */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-muted/40 rounded-xl border border-border/60">
              <button
                type="button"
                onClick={() => setPreviewContext('invoice')}
                className={`py-1.5 text-xs rounded-lg font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  previewContext === 'invoice'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <FileText className="h-3 w-3" /> Invoice
              </button>
              <button
                type="button"
                onClick={() => setPreviewContext('header')}
                className={`py-1.5 text-xs rounded-lg font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  previewContext === 'header'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Layout className="h-3 w-3" /> Navigation
              </button>
              <button
                type="button"
                onClick={() => setPreviewContext('thermal')}
                className={`py-1.5 text-xs rounded-lg font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  previewContext === 'thermal'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Receipt className="h-3 w-3" /> POS 80mm
              </button>
              <button
                type="button"
                onClick={() => setPreviewContext('avatar')}
                className={`py-1.5 text-xs rounded-lg font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  previewContext === 'avatar'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Eye className="h-3 w-3" /> Icons
              </button>
            </div>

            {/* PREVIEW CONTAINER */}
            <div
              className={`rounded-xl border p-4 transition-all duration-200 min-h-[300px] flex flex-col justify-center ${
                previewDarkBg
                  ? 'bg-slate-950 text-slate-100 border-slate-800'
                  : 'bg-white text-slate-900 border-slate-200 shadow-inner'
              }`}
            >
              {processedImage ? (
                <>
                  {/* CONTEXT 1: INVOICE DOCUMENT HEADER */}
                  {previewContext === 'invoice' && (
                    <div className="space-y-4 animate-in fade-in duration-150">
                      <div className="flex items-start justify-between border-b pb-4 border-border">
                        {/* Company Logo in Invoice Header */}
                        <div className="space-y-2">
                          <img
                            src={processedImage}
                            alt="Company Logo Preview"
                            className="max-h-16 max-w-[180px] object-contain drop-shadow-xs"
                          />
                          <div className="text-xs font-bold leading-tight">
                            {activeCompany.legalName || activeCompany.displayName || 'AK Enterprises Pvt Ltd'}
                          </div>
                          <div className="text-[10px] text-muted-foreground space-y-0.5">
                            <div>GSTIN: 33AAACA1234A1Z5</div>
                            <div>124 Millet Harvest Lane, Chennai, TN - 600017</div>
                            <div>Phone: +91 98401 23456</div>
                          </div>
                        </div>

                        {/* Invoice Metadata */}
                        <div className="text-right space-y-1">
                          <div className="text-base font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                            TAX INVOICE
                          </div>
                          <div className="font-mono text-xs font-semibold">INV-2026-0089</div>
                          <div className="text-[10px] text-muted-foreground">Date: 26 Oct 2026</div>
                          <div className="text-[10px] text-muted-foreground">Place of Supply: 33-Tamil Nadu</div>
                        </div>
                      </div>

                      {/* Billed To Mock */}
                      <div className="grid grid-cols-2 gap-4 text-[10px] p-2.5 rounded-lg bg-muted border border-border">
                        <div>
                          <span className="font-bold text-slate-400 block mb-0.5">BILLED TO:</span>
                          <span className="font-semibold block">Madurai Wholesale Supermarket</span>
                          <span className="text-muted-foreground block">GSTIN: 33BBAAC9988C1Z2</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-slate-400 block mb-0.5">TOTAL DUE:</span>
                          <span className="font-mono font-extrabold text-sm text-emerald-600 dark:text-emerald-400">
                            ₹28,450.00
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CONTEXT 2: APP NAVIGATION SIDEBAR / HEADER */}
                  {previewContext === 'header' && (
                    <div className="space-y-4 animate-in fade-in duration-150">
                      <div className="p-3 rounded-xl bg-muted border border-border space-y-3">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Application Sidebar Header
                        </div>
                        <div className="flex items-center gap-3 p-2 rounded-lg bg-card border border-border shadow-2xs">
                          <img
                            src={processedImage}
                            alt="Logo"
                            className="w-9 h-9 object-contain rounded-lg shrink-0 border border-border bg-white/40 dark:bg-black/20"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold truncate text-foreground">
                              Billing + CRM
                            </div>
                            <div className="text-[10px] text-muted-foreground flex items-center gap-1 truncate font-medium">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                              {activeCompany.displayName}
                            </div>
                          </div>
                        </div>

                        {/* Breadcrumb Header Preview */}
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pt-2">
                          Workspace Top Breadcrumb
                        </div>
                        <div className="flex items-center gap-2 p-2 rounded-lg bg-card border border-border text-xs font-medium">
                          <img src={processedImage} alt="Logo" className="w-5 h-5 object-contain rounded shrink-0" />
                          <span className="text-slate-400">/</span>
                          <span className="font-semibold text-foreground">{activeCompany.displayName}</span>
                          <span className="text-slate-400">/</span>
                          <span className="text-slate-500">Invoices</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CONTEXT 3: THERMAL POS RECEIPT (MONOCHROME) */}
                  {previewContext === 'thermal' && (
                    <div className="flex justify-center animate-in fade-in duration-150">
                      <div className="w-[240px] bg-white text-black p-4 rounded shadow-md border font-mono text-[11px] leading-tight space-y-2">
                        <div className="text-center space-y-1">
                          <img
                            src={processedImage}
                            alt="Thermal Logo"
                            className="max-h-12 max-w-[140px] mx-auto object-contain filter grayscale contrast-150"
                          />
                          <div className="font-extrabold text-xs uppercase">{activeCompany.displayName}</div>
                          <div className="text-[9px]">Madurai Central Branch</div>
                          <div className="text-[9px]">TEL: +91 98401 23456</div>
                        </div>
                        <div className="border-t border-dashed border-black pt-1">
                          <div className="flex justify-between text-[10px]">
                            <span>Bill: #T-9921</span>
                            <span>26/10/26 14:32</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-black pt-1 text-[10px] space-y-1">
                          <div className="flex justify-between">
                            <span>Millet Cookies 200g</span>
                            <span>₹120.00</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Barnyard Flour 1kg</span>
                            <span>₹185.00</span>
                          </div>
                        </div>
                        <div className="border-t border-black pt-1 flex justify-between font-bold text-xs">
                          <span>TOTAL PAID</span>
                          <span>₹305.00</span>
                        </div>
                        <div className="text-center text-[9px] pt-1 border-t border-dashed border-black">
                          * Thank you for your visit *
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CONTEXT 4: AVATAR & BROWSER ICON SIZES */}
                  {previewContext === 'avatar' && (
                    <div className="space-y-4 animate-in fade-in duration-150 py-2">
                      <div className="text-xs font-semibold text-center text-slate-500 mb-2">
                        Icon &amp; Favicon Display Multi-Sizes
                      </div>
                      <div className="flex items-center justify-center gap-6">
                        {/* 64x64 */}
                        <div className="text-center space-y-1">
                          <img
                            src={processedImage}
                            alt="64x64"
                            className="w-16 h-16 object-contain rounded-2xl mx-auto border border-border p-1 shadow-xs"
                          />
                          <span className="text-[10px] font-mono text-slate-400 block">64×64</span>
                        </div>

                        {/* 40x40 */}
                        <div className="text-center space-y-1">
                          <img
                            src={processedImage}
                            alt="40x40"
                            className="w-10 h-10 object-contain rounded-xl mx-auto border border-border p-0.5 shadow-xs"
                          />
                          <span className="text-[10px] font-mono text-slate-400 block">40×40</span>
                        </div>

                        {/* 24x24 */}
                        <div className="text-center space-y-1">
                          <img
                            src={processedImage}
                            alt="24x24"
                            className="w-6 h-6 object-contain rounded-md mx-auto border border-border p-0.5"
                          />
                          <span className="text-[10px] font-mono text-slate-400 block">24×24</span>
                        </div>

                        {/* 16x16 Favicon */}
                        <div className="text-center space-y-1">
                          <img
                            src={processedImage}
                            alt="16x16"
                            className="w-4 h-4 object-contain rounded-xs mx-auto border border-border"
                          />
                          <span className="text-[10px] font-mono text-slate-400 block">16×16</span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-12 text-slate-400 dark:text-slate-600 space-y-2">
                  <ImageIcon className="h-10 w-10 mx-auto opacity-40" />
                  <p className="text-xs font-medium">No company logo uploaded yet</p>
                  <p className="text-[11px] max-w-xs mx-auto">
                    Upload an image or select a sample preset on the left to see instant live rendering across invoices and navigation.
                  </p>
                </div>
              )}
            </div>

            {/* Bottom info banner */}
            <div className="p-3 bg-muted/30 border border-border/60 rounded-xl text-[11px] text-muted-foreground flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Saving updates your logo globally across PDF invoice generators, estimates, and customer-facing email templates.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  </div>
  );
};
