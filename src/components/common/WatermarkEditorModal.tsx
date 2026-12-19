import React, { useState, useEffect } from 'react';
import {
  X,
  Stamp,
  Type,
  Image as ImageIcon,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DocumentWatermarkConfig,
  WatermarkPosition,
  DocumentWatermarkDisplay,
  resolveWatermarkConfig,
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

  // Extract pure number for width %
  const widthPercentNum = typeof config.watermarkWidth === 'number'
    ? config.watermarkWidth
    : parseFloat(String(config.watermarkWidth)) || 60;

  // Extract display string for height %
  const heightDisplay = String(config.watermarkHeight || 'auto').toLowerCase() === 'auto'
    ? 'Auto'
    : String(config.watermarkHeight).replace(/%/g, '');

  return (
    <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden text-foreground animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60">
              <Stamp className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <span>Document Watermark</span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Transparent Overlay
                </span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Places transparent watermark behind document content on printouts &amp; PDFs.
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
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Master Enable/Disable Bar */}
          <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
            <div>
              <div className="text-xs font-bold text-foreground">Enable Watermark</div>
              <div className="text-[11px] text-muted-foreground">
                Always rendered transparent behind invoice content.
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
            <div className="space-y-4 animate-in fade-in-50 duration-150">
              {/* Type Switcher: Text vs Image */}
              <div className="flex items-center justify-between pb-2 border-b border-border">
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
                    <span>Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, watermarkType: 'image' }))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                      config.watermarkType === 'image'
                        ? 'bg-indigo-600 text-white shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>Image</span>
                  </button>
                </div>
              </div>

              {/* Mode A: Text Options */}
              {config.watermarkType === 'text' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Watermark Text</label>
                    <Input
                      value={config.watermarkText}
                      onChange={(e) => setConfig((prev) => ({ ...prev, watermarkText: e.target.value }))}
                      placeholder="e.g. ORIGINAL, PAID, DRAFT"
                      className="h-9 text-xs bg-background uppercase font-bold tracking-wider"
                    />
                    <div className="flex items-center gap-1 flex-wrap pt-1">
                      {['ORIGINAL', 'PAID', 'DRAFT', 'COPY', 'CANCELLED'].map((txt) => (
                        <button
                          key={txt}
                          type="button"
                          onClick={() => handlePresetText(txt)}
                          className={`px-2 py-0.5 rounded text-[10.5px] font-bold border transition-colors cursor-pointer ${
                            config.watermarkText.toUpperCase() === txt
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-muted/50 border-border text-foreground hover:bg-muted'
                          }`}
                        >
                          {txt}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Color Palette */}
                  <div className="space-y-1.5 pt-1">
                    <label className="text-[11px] font-semibold text-foreground">Color</label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { color: '#64748b', name: 'Slate' },
                        { color: '#2563eb', name: 'Blue' },
                        { color: '#059669', name: 'Green' },
                        { color: '#dc2626', name: 'Red' },
                        { color: '#d97706', name: 'Amber' },
                        { color: '#7c3aed', name: 'Purple' },
                      ].map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          title={c.name}
                          onClick={() => setConfig((prev) => ({ ...prev, watermarkColor: c.color }))}
                          className={`h-6 px-2 rounded-md border text-[10px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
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

              {/* Mode B: Image Options */}
              {config.watermarkType === 'image' && (
                <div className="space-y-3">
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
                        placeholder="Image URL or upload a file"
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

                  <div className="pt-1">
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
              )}

              {/* Placement: Mid vs Top 10%, 20%, 30% */}
              <div className="space-y-1.5 pt-2 border-t border-border">
                <label className="text-[11px] font-semibold text-foreground">Placement (Vertical Position)</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'mid', label: 'Mid (50%)' },
                    { id: '10%', label: 'Top: 10%' },
                    { id: '20%', label: 'Top: 20%' },
                    { id: '30%', label: 'Top: 30%' },
                  ].map((p) => {
                    const rawPos = String(config.watermarkPosition || 'mid').toLowerCase().trim();
                    let curPos = 'mid';
                    if (rawPos === '10%' || rawPos === '10' || rawPos === 'top-10') curPos = '10%';
                    else if (rawPos === '20%' || rawPos === '20' || rawPos === 'top-20' || rawPos === 'top-center' || rawPos === 'top') curPos = '20%';
                    else if (rawPos === '30%' || rawPos === '30' || rawPos === 'top-30') curPos = '30%';
                    else curPos = 'mid';

                    const isSel = curPos === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, watermarkPosition: p.id as WatermarkPosition }))}
                        className={`py-1.5 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                          isSel
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs font-bold'
                            : 'bg-card border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Size: % of Width and Height */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                {/* Width (%) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-foreground">Width (% of Page)</label>
                    <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                      {widthPercentNum}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={10}
                      max={100}
                      value={widthPercentNum}
                      onChange={(e) => {
                        const val = Math.max(10, Math.min(100, Number(e.target.value) || 60));
                        setConfig((prev) => ({
                          ...prev,
                          watermarkWidth: `${val}%`,
                          watermarkImageWidth: `${val}%`,
                        }));
                      }}
                      className="h-7 text-xs font-mono bg-background"
                    />
                    <span className="text-xs font-mono text-muted-foreground">%</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[40, 60, 80, 100].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            watermarkWidth: `${w}%`,
                            watermarkImageWidth: `${w}%`,
                          }))
                        }
                        className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                          widthPercentNum === w
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                            : 'bg-card border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        {w}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* Height (%) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-foreground">Height (% of Page)</label>
                    <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                      {heightDisplay === 'Auto' ? 'Auto' : `${heightDisplay}%`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      value={heightDisplay === 'Auto' ? '' : heightDisplay}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        setConfig((prev) => ({
                          ...prev,
                          watermarkHeight: val === '' ? 'auto' : `${Math.max(10, Math.min(100, Number(val) || 50))}%`,
                          watermarkImageHeight: val === '' ? 'auto' : `${Math.max(10, Math.min(100, Number(val) || 50))}%`,
                        }));
                      }}
                      placeholder="Auto"
                      className="h-7 text-xs font-mono bg-background"
                    />
                    <span className="text-xs font-mono text-muted-foreground">%</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { val: 'auto', label: 'Auto' },
                      { val: '30%', label: '30%' },
                      { val: '50%', label: '50%' },
                      { val: '80%', label: '80%' },
                    ].map((h) => {
                      const isSel = (heightDisplay === 'Auto' && h.val === 'auto') || `${heightDisplay}%` === h.val;
                      return (
                        <button
                          key={h.val}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              watermarkHeight: h.val,
                              watermarkImageHeight: h.val,
                            }))
                          }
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

              {/* Minimal Rotation */}
              <div className="space-y-1.5 pt-2 border-t border-border">
                <label className="text-[11px] font-semibold text-foreground">Rotation</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: -35, label: 'Diagonal (-35°)' },
                    { val: 0, label: 'Horizontal (0°)' },
                    { val: -45, label: 'Slanted (-45°)' },
                  ].map((r) => {
                    const isSel = config.watermarkRotation === r.val;
                    return (
                      <button
                        key={r.val}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, watermarkRotation: r.val }))}
                        className={`py-1 text-[10.5px] font-medium rounded-lg border text-center transition-all cursor-pointer ${
                          isSel
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                            : 'bg-card border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opacity (0% - 100%) */}
              <div className="space-y-1.5 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-foreground">Transparency / Opacity</label>
                  <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                    {config.watermarkOpacity}%
                  </span>
                </div>
                <div className="flex items-center gap-3">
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
                <div className="grid grid-cols-4 gap-1 pt-0.5">
                  {[
                    { val: 10, label: '10% Faint' },
                    { val: 18, label: '18% Standard' },
                    { val: 30, label: '30% Medium' },
                    { val: 50, label: '50% Bold' },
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

              {/* Live Preview Sheet */}
              <div className="pt-2 border-t border-border">
                <label className="text-[11px] font-semibold text-foreground block mb-1">Live Document Preview</label>
                <div className="h-32 rounded-xl border border-border bg-white dark:bg-slate-900 relative overflow-hidden shadow-inner flex items-center justify-center select-none">
                  <div className="absolute inset-0 p-3 space-y-2 opacity-20 pointer-events-none">
                    <div className="flex justify-between items-center border-b pb-1">
                      <div className="h-2.5 w-16 bg-slate-400 rounded-xs" />
                      <div className="h-2.5 w-10 bg-slate-400 rounded-xs" />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="h-6 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                      <div className="h-6 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                      <div className="h-6 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                    </div>
                  </div>

                  {/* Interactive Live Watermark Display */}
                  <DocumentWatermarkDisplay config={config} scale={0.25} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-border bg-slate-50/50 dark:bg-slate-900/50">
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
