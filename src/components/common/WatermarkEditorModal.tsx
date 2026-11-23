import React, { useState, useEffect } from 'react';
import {
  X,
  Stamp,
  Type,
  Image as ImageIcon,
  Upload,
  Check,
  RotateCcw,
  Layers,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DocumentWatermarkConfig,
  WatermarkPosition,
  WatermarkType,
  WatermarkLayer,
  DocumentWatermarkDisplay,
  resolveWatermarkConfig,
  DEFAULT_WATERMARK_CONFIG,
} from '@/lib/watermarkHelper';

export interface WatermarkEditorModalProps {
  isOpen: boolean;
  initialConfig?: DocumentWatermarkConfig;
  onClose: () => void;
  onApply: (config: DocumentWatermarkConfig) => void;
  companyLogoUrl?: string;
}

export function WatermarkEditorModal({
  isOpen,
  initialConfig,
  onClose,
  onApply,
  companyLogoUrl = '/ak-millet-snacks-logo.png',
}: WatermarkEditorModalProps) {
  const [config, setConfig] = useState<Required<DocumentWatermarkConfig>>(() =>
    resolveWatermarkConfig(initialConfig)
  );

  useEffect(() => {
    if (isOpen) {
      setConfig(resolveWatermarkConfig(initialConfig));
    }
  }, [isOpen, initialConfig]);

  if (!isOpen) return null;

  const handlePresetText = (text: string) => {
    setConfig((prev) => ({
      ...prev,
      showWatermark: true,
      watermarkType: 'text',
      watermarkText: text,
    }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setConfig((prev) => ({
          ...prev,
          showWatermark: true,
          watermarkType: 'image',
          watermarkImageUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden text-foreground animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60">
              <Stamp className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <span>Document Watermark Studio</span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Print &amp; PDF Overlay
                </span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Add an image or text watermark with custom style, angle, opacity, and placement.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Master Enable/Disable Bar */}
          <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
            <div>
              <div className="text-xs font-bold text-foreground">Enable Document Watermark</div>
              <div className="text-[11px] text-muted-foreground">
                When enabled, the watermark is displayed on this document, printouts, and PDFs.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.showWatermark}
              onClick={() => setConfig((prev) => ({ ...prev, showWatermark: !prev.showWatermark }))}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                config.showWatermark ? 'bg-indigo-600' : 'bg-muted-foreground/30'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  config.showWatermark ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {config.showWatermark && (
            <div className="space-y-5 animate-in fade-in-50 duration-150">
              {/* Type Switcher: Text vs Image */}
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <span className="text-xs font-bold text-foreground">Watermark Type</span>
                <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, watermarkType: 'text' }))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                      config.watermarkType === 'text'
                        ? 'bg-indigo-600 text-white shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Type className="h-3.5 w-3.5" />
                    <span>Text Watermark</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        watermarkType: 'image',
                        watermarkImageUrl: prev.watermarkImageUrl || companyLogoUrl,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                      config.watermarkType === 'image'
                        ? 'bg-indigo-600 text-white shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>Image Watermark</span>
                  </button>
                </div>
              </div>

              {/* Mode A: Text Settings */}
              {config.watermarkType === 'text' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-foreground">Watermark Text</label>
                      <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={config.watermarkUppercase}
                          onChange={(e) => setConfig((prev) => ({ ...prev, watermarkUppercase: e.target.checked }))}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Force Uppercase</span>
                      </label>
                    </div>
                    <Input
                      value={config.watermarkText}
                      onChange={(e) => setConfig((prev) => ({ ...prev, watermarkText: e.target.value }))}
                      placeholder="e.g. PAID, ORIGINAL, DRAFT, CONFIDENTIAL"
                      className="h-9 text-xs font-mono font-bold tracking-wider uppercase bg-background"
                    />
                  </div>

                  {/* Quick Presets */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">Quick Presets:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'ORIGINAL', color: 'border-slate-300 dark:border-slate-700' },
                        { label: 'DUPLICATE', color: 'border-slate-300 dark:border-slate-700' },
                        { label: 'PAID', color: 'border-emerald-300 text-emerald-700 dark:text-emerald-300' },
                        { label: 'TAX INVOICE', color: 'border-blue-300 text-blue-700 dark:text-blue-300' },
                        { label: 'COPY', color: 'border-slate-300 dark:border-slate-700' },
                        { label: 'CANCELLED', color: 'border-red-300 text-red-700 dark:text-red-300' },
                        { label: 'SAMPLE', color: 'border-amber-300 text-amber-700 dark:text-amber-300' },
                        { label: 'CONFIDENTIAL', color: 'border-purple-300 text-purple-700 dark:text-purple-300' },
                        { label: 'DRAFT', color: 'border-slate-300 dark:border-slate-700' },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handlePresetText(preset.label)}
                          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold font-mono border bg-card hover:bg-muted transition-all cursor-pointer shadow-2xs ${
                            config.watermarkText.toUpperCase() === preset.label
                              ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 border-indigo-400'
                              : preset.color
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Typography: Font Style, Font Size, and Color */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-foreground">Font Style</label>
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { id: 'monospace', label: 'Mono' },
                          { id: 'sans-serif', label: 'Sans' },
                          { id: 'serif', label: 'Serif' },
                          { id: 'Impact, sans-serif', label: 'Display' },
                        ].map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, watermarkFontFamily: f.id }))}
                            className={`py-1 text-[10.5px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                              config.watermarkFontFamily === f.id
                                ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                : 'bg-card border-border text-foreground hover:bg-muted'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-foreground">Font Size</label>
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { size: 54, label: 'Small' },
                          { size: 80, label: 'Medium' },
                          { size: 110, label: 'Large' },
                          { size: 140, label: 'Huge' },
                        ].map((sz) => (
                          <button
                            key={sz.size}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, watermarkFontSize: sz.size }))}
                            className={`py-1 text-[10.5px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                              config.watermarkFontSize === sz.size
                                ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                : 'bg-card border-border text-foreground hover:bg-muted'
                            }`}
                          >
                            {sz.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Text Container Box Dimensions (Width & Height) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-foreground">Watermark Width</label>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {typeof config.watermarkWidth === 'number' ? `${config.watermarkWidth}px` : config.watermarkWidth}
                        </span>
                      </div>
                      <Input
                        value={config.watermarkWidth === 'auto' ? '' : (config.watermarkWidth ?? '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          const num = parseFloat(val);
                          setConfig((prev) => ({
                            ...prev,
                            watermarkWidth: val === '' ? 'auto' : (isNaN(num) || val.endsWith('%') ? val : num),
                          }));
                        }}
                        placeholder="Auto (Single-line)"
                        className="h-7 text-xs font-mono bg-background"
                      />
                      <div className="grid grid-cols-5 gap-1">
                        {[
                          { width: 'auto', label: 'Auto' },
                          { width: 340, label: '340px' },
                          { width: 520, label: '520px' },
                          { width: 700, label: '700px' },
                          { width: '100%', label: '100%' },
                        ].map((w) => {
                          const isSel = String(config.watermarkWidth) === String(w.width);
                          return (
                            <button
                              key={String(w.width)}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, watermarkWidth: w.width }))}
                              className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                isSel
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-card border-border text-foreground hover:bg-muted'
                              }`}
                            >
                              {w.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-foreground">Watermark Height</label>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {typeof config.watermarkHeight === 'number' ? `${config.watermarkHeight}px` : config.watermarkHeight}
                        </span>
                      </div>
                      <Input
                        value={config.watermarkHeight === 'auto' ? '' : (config.watermarkHeight ?? '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          const num = parseFloat(val);
                          setConfig((prev) => ({
                            ...prev,
                            watermarkHeight: val === '' ? 'auto' : (isNaN(num) || val.endsWith('%') ? val : num),
                          }));
                        }}
                        placeholder="Auto"
                        className="h-7 text-xs font-mono bg-background"
                      />
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { height: 'auto', label: 'Auto' },
                          { height: 160, label: '160px' },
                          { height: 280, label: '280px' },
                          { height: 400, label: '400px' },
                        ].map((h) => {
                          const isSel = String(config.watermarkHeight) === String(h.height);
                          return (
                            <button
                              key={String(h.height)}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, watermarkHeight: h.height }))}
                              className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                isSel
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-card border-border text-foreground hover:bg-muted'
                              }`}
                            >
                              {h.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Color Palette */}
                  <div className="space-y-1.5 pt-1">
                    <label className="text-[11px] font-semibold text-foreground">Color Tone</label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { color: '#64748b', name: 'Slate' },
                        { color: '#2563eb', name: 'Blue' },
                        { color: '#059669', name: 'Emerald' },
                        { color: '#e11d48', name: 'Rose' },
                        { color: '#d97706', name: 'Amber' },
                        { color: '#7c3aed', name: 'Purple' },
                        { color: '#dc2626', name: 'Crimson' },
                      ].map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          title={c.name}
                          onClick={() => setConfig((prev) => ({ ...prev, watermarkColor: c.color }))}
                          className={`h-7 px-2 rounded-md border text-[10.5px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                            config.watermarkColor === c.color
                              ? 'ring-2 ring-indigo-500 border-indigo-500 bg-card font-bold'
                              : 'border-border bg-card opacity-80 hover:opacity-100'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                          <span>{c.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Mode B: Image Settings */}
              {config.watermarkType === 'image' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-foreground">Watermark Image</label>
                      <button
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, watermarkImageUrl: companyLogoUrl }))}
                        className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                      >
                        Use Company Logo
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={config.watermarkImageUrl || ''}
                        onChange={(e) => setConfig((prev) => ({ ...prev, watermarkImageUrl: e.target.value }))}
                        placeholder="Image URL or upload file"
                        className="h-9 text-xs bg-background"
                      />
                      <label className="h-9 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleFileUpload}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Image Width, Height & Fit Settings */}
                  <div className="space-y-3 pt-2 border-t border-border">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Image Width */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-foreground">Image Width</label>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {typeof config.watermarkImageWidth === 'number' ? `${config.watermarkImageWidth}px` : config.watermarkImageWidth}
                          </span>
                        </div>
                        <Input
                          value={config.watermarkImageWidth ?? 280}
                          onChange={(e) => {
                            const val = e.target.value;
                            const num = parseFloat(val);
                            setConfig((prev) => ({
                              ...prev,
                              watermarkImageWidth: isNaN(num) || val.endsWith('%') ? val : num,
                            }));
                          }}
                          placeholder="e.g. 280 or 100%"
                          className="h-7 text-xs font-mono bg-background"
                        />
                        <div className="grid grid-cols-5 gap-1">
                          {[
                            { width: 140, label: '140px' },
                            { width: 260, label: '260px' },
                            { width: 380, label: '380px' },
                            { width: 520, label: '520px' },
                            { width: '100%', label: 'Full' },
                          ].map((w) => {
                            const isSel = String(config.watermarkImageWidth) === String(w.width);
                            return (
                              <button
                                key={String(w.width)}
                                type="button"
                                onClick={() => setConfig((prev) => ({ ...prev, watermarkImageWidth: w.width }))}
                                className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                  isSel
                                    ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                    : 'bg-card border-border text-foreground hover:bg-muted'
                                }`}
                              >
                                {w.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Image Height */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-foreground">Image Height</label>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {typeof config.watermarkImageHeight === 'number' ? `${config.watermarkImageHeight}px` : config.watermarkImageHeight}
                          </span>
                        </div>
                        <Input
                          value={config.watermarkImageHeight === 'auto' ? '' : (config.watermarkImageHeight ?? '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            const num = parseFloat(val);
                            setConfig((prev) => ({
                              ...prev,
                              watermarkImageHeight: val === '' ? 'auto' : (isNaN(num) || val.endsWith('%') ? val : num),
                            }));
                          }}
                          placeholder="Auto (Aspect Ratio)"
                          className="h-7 text-xs font-mono bg-background"
                        />
                        <div className="grid grid-cols-5 gap-1">
                          {[
                            { height: 'auto', label: 'Auto' },
                            { height: 140, label: '140px' },
                            { height: 260, label: '260px' },
                            { height: 380, label: '380px' },
                            { height: '100%', label: 'Full' },
                          ].map((h) => {
                            const isSel = String(config.watermarkImageHeight) === String(h.height);
                            return (
                              <button
                                key={String(h.height)}
                                type="button"
                                onClick={() => setConfig((prev) => ({ ...prev, watermarkImageHeight: h.height }))}
                                className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                  isSel
                                    ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                    : 'bg-card border-border text-foreground hover:bg-muted'
                                }`}
                              >
                                {h.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Fit Mode & Grayscale Checkbox */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-foreground">Image Fit Mode</label>
                        <div className="grid grid-cols-4 gap-1">
                          {[
                            { id: 'contain', label: 'Contain' },
                            { id: 'cover', label: 'Cover' },
                            { id: 'fill', label: 'Stretch' },
                            { id: 'scale-down', label: 'Scale' },
                          ].map((fit) => (
                            <button
                              key={fit.id}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, watermarkObjectFit: fit.id as any }))}
                              className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                (config.watermarkObjectFit || 'contain') === fit.id
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-card border-border text-foreground hover:bg-muted'
                              }`}
                            >
                              {fit.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5 flex flex-col justify-end pb-1">
                        <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={config.watermarkGrayscale}
                            onChange={(e) => setConfig((prev) => ({ ...prev, watermarkGrayscale: e.target.checked }))}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Grayscale / Monochrome Filter</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Common Style: Opacity (0-100) & Rotation */}
              <div className="space-y-3 pt-3 border-t border-border">
                {/* Opacity Slider & Presets (0-100) */}
                <div className="space-y-1.5 p-3 rounded-xl border border-border bg-muted/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-[11px] font-semibold text-foreground">Density / Opacity (0% - 100%)</label>
                      <p className="text-[10px] text-muted-foreground">Watermark transparency from completely invisible (0%) to fully opaque (100%).</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={config.watermarkOpacity}
                        onChange={(e) => {
                          const val = e.target.value === '' ? 0 : Number(e.target.value);
                          setConfig((prev) => ({ ...prev, watermarkOpacity: Math.max(0, Math.min(100, val)) }));
                        }}
                        className="h-6 w-14 text-center font-mono text-xs font-bold px-1 bg-background"
                      />
                      <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">%</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-[10px] font-mono text-muted-foreground">0%</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={config.watermarkOpacity}
                      onChange={(e) => setConfig((prev) => ({ ...prev, watermarkOpacity: Number(e.target.value) }))}
                      className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                    <span className="text-[10px] font-mono text-muted-foreground">100%</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1 pt-1">
                    {[
                      { val: 0, label: '0% None' },
                      { val: 15, label: '15% Faint' },
                      { val: 25, label: '25% Soft' },
                      { val: 50, label: '50% Medium' },
                      { val: 75, label: '75% Bold' },
                      { val: 100, label: '100% Solid' },
                    ].map((op) => (
                      <button
                        key={op.val}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, watermarkOpacity: op.val }))}
                        className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                          config.watermarkOpacity === op.val
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                            : 'bg-card border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rotation */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-foreground">Rotation Angle</label>
                    <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                      {config.watermarkRotation}°
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">-180°</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={5}
                      value={config.watermarkRotation}
                      onChange={(e) => setConfig((prev) => ({ ...prev, watermarkRotation: Number(e.target.value) }))}
                      className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                    <span className="text-[10px] font-mono text-muted-foreground">180°</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[
                      { val: -45, label: '-45°' },
                      { val: -35, label: '-35°' },
                      { val: 0, label: '0°' },
                      { val: 45, label: '45°' },
                      { val: 90, label: '90°' },
                    ].map((rot) => (
                      <button
                        key={rot.val}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, watermarkRotation: rot.val }))}
                        className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                          config.watermarkRotation === rot.val
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                            : 'bg-card border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        {rot.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Placement & Layer Depth */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-border">
                {/* Placement Positions */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-foreground">Placement on Page</label>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { pos: 'top-left', label: 'Top Left' },
                      { pos: 'top-center', label: 'Top Center' },
                      { pos: 'top-right', label: 'Top Right' },
                      { pos: 'center-left', label: 'Mid Left' },
                      { pos: 'center', label: 'Center' },
                      { pos: 'center-right', label: 'Mid Right' },
                      { pos: 'bottom-left', label: 'Btm Left' },
                      { pos: 'bottom-center', label: 'Btm Center' },
                      { pos: 'bottom-right', label: 'Btm Right' },
                    ].map((p) => (
                      <button
                        key={p.pos}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, watermarkPosition: p.pos as WatermarkPosition }))}
                        className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                          config.watermarkPosition === p.pos
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                            : 'bg-card border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, watermarkPosition: 'tiled' }))}
                    className={`w-full py-1 text-[10.5px] font-medium rounded-md border text-center transition-colors cursor-pointer mt-1 ${
                      config.watermarkPosition === 'tiled'
                        ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                        : 'bg-card border-border text-foreground hover:bg-muted'
                    }`}
                  >
                    ✦ Tiled Repeating Pattern Across Entire Sheet
                  </button>
                </div>

                {/* Layer Depth */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-foreground">Layer Order</label>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, watermarkLayer: 'behind' }))}
                      className={`w-full p-2 text-left rounded-lg border text-xs transition-all cursor-pointer ${
                        config.watermarkLayer === 'behind'
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-bold ring-1 ring-indigo-600'
                          : 'border-border bg-card text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      <div className="font-semibold text-[11px]">Behind Document Content</div>
                      <div className="text-[10px] text-muted-foreground">Watermark sits below tables and text</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, watermarkLayer: 'in-front' }))}
                      className={`w-full p-2 text-left rounded-lg border text-xs transition-all cursor-pointer ${
                        config.watermarkLayer !== 'behind'
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-bold ring-1 ring-indigo-600'
                          : 'border-border bg-card text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      <div className="font-semibold text-[11px]">Overlay Stamp (In Front)</div>
                      <div className="text-[10px] text-muted-foreground">Watermark floats above with transparency</div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Preview Box */}
              <div className="pt-2 border-t border-border">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Live Document Sheet Preview
                </div>
                <div className="relative h-36 w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg shadow-inner overflow-hidden select-none">
                  {/* Document Skeleton Lines */}
                  <div className="absolute inset-0 p-3 space-y-2 opacity-25 pointer-events-none">
                    <div className="flex justify-between items-center border-b pb-1">
                      <div className="h-3 w-20 bg-slate-400 rounded-xs" />
                      <div className="h-3 w-12 bg-slate-400 rounded-xs" />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                      <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                      <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                    </div>
                    <div className="space-y-1 pt-1">
                      <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-xs" />
                      <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-xs" />
                      <div className="h-2 w-3/4 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                    </div>
                  </div>

                  {/* Interactive Live Watermark Display */}
                  <DocumentWatermarkDisplay config={config} scale={0.3} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-border bg-slate-50/50 dark:bg-slate-900/50">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 text-xs cursor-pointer"
          >
            Cancel
          </Button>
          <div className="flex items-center gap-2">
            {config.showWatermark && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const disabled = { ...config, showWatermark: false };
                  setConfig(disabled);
                  onApply(disabled);
                }}
                className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 cursor-pointer"
              >
                Disable Watermark
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => onApply(config)}
              className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 cursor-pointer"
            >
              Apply Watermark
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
