import React from 'react';
import {
  SlidersHorizontal,
  Check,
  Sparkles,
  Layout,
  X,
  Palette,
  Eye,
  Columns,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ModuleOrderOrganizer } from '@/components/common/ModuleOrderOrganizer';
import {
  DEFAULT_MODULE_NAV_CONFIG,
  type CustomModuleSummary,
  type ModuleNavigationConfig,
} from '@/lib/modulesConfig';
import {
  type SidebarActiveStyle,
  type SidebarHoverStyle,
  type SidebarIconStyle,
  type SidebarHeaderStyle,
  SIDEBAR_ACTIVE_STYLE_OPTIONS,
  SIDEBAR_HOVER_STYLE_OPTIONS,
} from '@/components/ui/sidebar';

interface SidebarCustomizerModalProps {
  open: boolean;
  onClose: () => void;
  sidebarStyle: string;
  setSidebarStyle: (style: string) => void;
  sidebarActiveStyle: SidebarActiveStyle;
  setSidebarActiveStyle: (style: SidebarActiveStyle) => void;
  sidebarHoverStyle?: SidebarHoverStyle;
  setSidebarHoverStyle?: (style: SidebarHoverStyle) => void;
  sidebarHoverColor?: string;
  setSidebarHoverColor?: (color: string) => void;
  sidebarIconStyle: SidebarIconStyle;
  setSidebarIconStyle: (style: SidebarIconStyle) => void;
  sidebarWidthPreset: 'compact' | 'balanced' | 'spacious';
  setSidebarWidthPreset: (preset: 'compact' | 'balanced' | 'spacious') => void;
  sidebarShowGroupLabels: boolean;
  setSidebarShowGroupLabels: (show: boolean) => void;
  sidebarHeaderStyle?: SidebarHeaderStyle;
  setSidebarHeaderStyle?: (style: SidebarHeaderStyle) => void;
  moduleNavigationConfig?: ModuleNavigationConfig;
  onUpdateModuleNavigationConfig?: (config: ModuleNavigationConfig) => void;
  customModules?: CustomModuleSummary[];
  onPermanentDeleteCustomModule?: (mod: CustomModuleSummary) => Promise<void> | void;
}

export function SidebarCustomizerModal({
  open,
  onClose,
  sidebarStyle,
  setSidebarStyle,
  sidebarActiveStyle,
  setSidebarActiveStyle,
  sidebarHoverStyle = 'theme',
  setSidebarHoverStyle,
  sidebarHoverColor = '#4f46e5',
  setSidebarHoverColor,
  sidebarIconStyle,
  setSidebarIconStyle,
  sidebarWidthPreset,
  setSidebarWidthPreset,
  sidebarShowGroupLabels,
  setSidebarShowGroupLabels,
  sidebarHeaderStyle = 'line',
  setSidebarHeaderStyle,
  moduleNavigationConfig = DEFAULT_MODULE_NAV_CONFIG,
  onUpdateModuleNavigationConfig,
  customModules = [],
  onPermanentDeleteCustomModule,
}: SidebarCustomizerModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-float p-5 sm:p-6 space-y-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-foreground">Customize Left Navigation Panel</h3>
              <p className="text-xs text-muted-foreground">Tailor the panel surface, active pills, icons, and layout density.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Panel Surface Theme */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-primary" /> Panel Surface Theme (Always Light &amp; Clean)
            </label>
            <span className="text-[11px] text-muted-foreground font-mono">
              {sidebarStyle === 'lyte-canvas'
                ? 'Lyte Canvas (Default)'
                : sidebarStyle === 'lyte-tint'
                ? 'Lyte Harmony (4% Tint)'
                : sidebarStyle === 'lyte-brand'
                ? 'Lyte Brand (8% Tint)'
                : sidebarStyle === 'lyte-glass'
                ? 'Lyte Frosted Glass'
                : 'Dark Slate'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                id: 'lyte-canvas',
                name: 'Lyte Canvas',
                tag: 'Layro Pro Default',
                desc: 'Crisp card surface with subtle hairlines. Completely light and airy.',
                colorBox: '#ffffff',
              },
              {
                id: 'lyte-tint',
                name: 'Lyte Harmony',
                tag: 'Soft 4% Wash',
                desc: 'Gentle 4% pastel wash of your active theme color. Never oversaturated.',
                colorBox: 'color-mix(in srgb, var(--primary) 8%, #ffffff)',
              },
              {
                id: 'lyte-brand',
                name: 'Lyte Brand',
                tag: 'Pastel Presence',
                desc: 'Refined 8% brand pastel presence for clear visual identity with high contrast.',
                colorBox: 'color-mix(in srgb, var(--primary) 15%, #ffffff)',
              },
              {
                id: 'lyte-glass',
                name: 'Lyte Glass',
                tag: 'Translucent',
                desc: 'Frosted glass with backdrop-blur for a floating, ultra-modern feel.',
                colorBox: 'rgba(255, 255, 255, 0.75)',
              },
              {
                id: 'contrast',
                name: 'Dark Slate',
                tag: 'High Contrast',
                desc: 'Deep obsidian surface with crisp white typography and glowing active pill.',
                colorBox: '#0f172a',
              },
            ].map((s) => {
              const isSelected = sidebarStyle === s.id;
              return (
                <div
                  key={s.id}
                  onClick={() => setSidebarStyle(s.id)}
                  className={`p-3 border rounded-xl cursor-pointer text-left transition-all ${
                    isSelected
                      ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                      : 'border-border/70 hover:border-border hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-xs text-foreground">{s.name}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                  </div>
                  <div className="flex items-center gap-1.5 my-1.5">
                    <div
                      className="w-4 h-4 rounded-sm border border-border/80 shrink-0"
                      style={{ backgroundColor: s.colorBox }}
                    />
                    <span className="text-[10px] text-muted-foreground font-mono truncate">{s.tag}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Active Item Indicator Style */}
        <div className="space-y-2.5">
          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> Active Module Item Style
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {SIDEBAR_ACTIVE_STYLE_OPTIONS.map((a) => {
              const isSelected = sidebarActiveStyle === a.id;
              return (
                <div
                  key={a.id}
                  onClick={() => {
                    setSidebarActiveStyle(a.id);
                    setSidebarHoverStyle && setSidebarHoverStyle(a.id);
                  }}
                  className={`p-2.5 border rounded-xl cursor-pointer text-left transition-all ${
                    isSelected
                      ? 'border-primary ring-1 ring-primary bg-primary/5'
                      : 'border-border/70 hover:border-border hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-xs text-foreground">{a.name}</span>
                    {isSelected && <Check className="h-3 w-3 text-primary" />}
                  </div>
                  <div className={`px-2 py-1.5 rounded-[7px] text-[11px] text-center truncate ${a.preview}`}>
                    Active Module
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-1.5 block text-center truncate">
                    {a.sub}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Module Hover Highlight Style */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-primary" /> Module Hover Highlight
            </label>
            <span className="text-[11px] text-muted-foreground font-mono">
              {sidebarHoverStyle === 'left-curve-gradient'
                ? 'Left Curve Highlight in Gradient Mode'
                : sidebarHoverStyle === 'gradient-curved-bar'
                ? 'Theme Gradient Bar with Curved edge bar'
                : sidebarHoverStyle === 'theme'
                ? 'Theme Matched (Default)'
                : sidebarHoverStyle === 'subtle'
                ? 'Subtle Neutral'
                : sidebarHoverStyle === 'bordered'
                ? 'Left Accent Line'
                : sidebarHoverStyle === 'glow'
                ? 'Soft Glow'
                : 'Custom Accent'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {SIDEBAR_HOVER_STYLE_OPTIONS.map((h) => {
              const isSelected = sidebarHoverStyle === h.id;
              return (
                <div
                  key={h.id}
                  onClick={() => setSidebarHoverStyle && setSidebarHoverStyle(h.id)}
                  className={`p-2.5 border rounded-xl cursor-pointer text-left transition-all ${
                    isSelected
                      ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                      : 'border-border/70 hover:border-border hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-xs text-foreground">{h.name}</span>
                    {isSelected && <Check className="h-3 w-3 text-primary" />}
                  </div>
                  <span className="text-[10px] text-muted-foreground block line-clamp-2 leading-relaxed">
                    {h.sub}
                  </span>
                </div>
              );
            })}
          </div>

          {sidebarHoverStyle === 'custom' && (
            <div className="p-3 bg-muted/20 border border-border/70 rounded-xl space-y-2 animate-in fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Custom Hover Accent Color</span>
                <span className="text-xs font-mono text-muted-foreground">{sidebarHoverColor}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {['#4f46e5', '#2563eb', '#0d9488', '#059669', '#d97706', '#7c3aed', '#db2777', '#0284c7'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSidebarHoverColor && setSidebarHoverColor(c)}
                    className={`w-6 h-6 rounded-full border transition-transform ${
                      sidebarHoverColor === c ? 'scale-110 ring-2 ring-primary ring-offset-2' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
                <input
                  type="color"
                  value={sidebarHoverColor}
                  onChange={(e) => setSidebarHoverColor && setSidebarHoverColor(e.target.value)}
                  className="w-7 h-7 rounded border border-border cursor-pointer bg-transparent p-0.5"
                  title="Pick custom hover color"
                />
              </div>
            </div>
          )}
        </div>

        {/* 4. Icon Styling & Panel Width */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Icon Color Style */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-primary" /> Icon Color Style
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'themed' as SidebarIconStyle, label: 'Themed', sub: 'Matches theme' },
                { id: 'semantic' as SidebarIconStyle, label: 'Semantic', sub: 'Category colors' },
                { id: 'monochrome' as SidebarIconStyle, label: 'Minimal', sub: 'Neutral slate' },
              ].map((ic) => {
                const isSelected = sidebarIconStyle === ic.id;
                return (
                  <div
                    key={ic.id}
                    onClick={() => setSidebarIconStyle(ic.id)}
                    className={`p-2 border rounded-xl cursor-pointer text-center transition-all ${
                      isSelected
                        ? 'border-primary ring-1 ring-primary bg-primary/5'
                        : 'border-border/70 hover:border-border hover:bg-muted/30'
                    }`}
                  >
                    <span className="font-semibold text-xs block text-foreground">{ic.label}</span>
                    <span className="text-[10px] text-muted-foreground block truncate">{ic.sub}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Width Preset */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Columns className="h-3.5 w-3.5 text-primary" /> Panel Width
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'compact' as const, label: 'Compact', px: '220px' },
                { id: 'balanced' as const, label: 'Balanced', px: '250px' },
                { id: 'spacious' as const, label: 'Spacious', px: '280px' },
              ].map((w) => {
                const isSelected = sidebarWidthPreset === w.id;
                return (
                  <div
                    key={w.id}
                    onClick={() => setSidebarWidthPreset(w.id)}
                    className={`p-2 border rounded-xl cursor-pointer text-center transition-all ${
                      isSelected
                        ? 'border-primary ring-1 ring-primary bg-primary/5'
                        : 'border-border/70 hover:border-border hover:bg-muted/30'
                    }`}
                  >
                    <span className="font-semibold text-xs block text-foreground">{w.label}</span>
                    <span className="text-[10px] text-muted-foreground font-mono block">{w.px}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4. Section Headers & Style */}
        <div className="space-y-3 p-3.5 rounded-xl border border-border/70 bg-muted/20">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-foreground block">Section Headers</span>
              <span className="text-[11px] text-muted-foreground">
                Display category headers (WORKSPACE, SYSTEM MODULES, etc.) above item groups.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarShowGroupLabels(!sidebarShowGroupLabels)}
              className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                sidebarShowGroupLabels ? 'bg-primary' : 'bg-muted-foreground/30'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform absolute top-1 left-1 ${
                  sidebarShowGroupLabels ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {sidebarShowGroupLabels && setSidebarHeaderStyle && (
            <div className="pt-2.5 border-t border-border/40 space-y-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Header Style &amp; Visual Differentiation
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'line' as const, label: 'Accent Line', desc: '• TITLE ────' },
                  { id: 'badge' as const, label: 'Pill Badge', desc: '[ • TITLE ] ──' },
                  { id: 'card' as const, label: 'Card Banner', desc: '[ • TITLE ]' },
                  { id: 'subtle' as const, label: 'Subtle Minimal', desc: 'TITLE' },
                ].map((s) => {
                  const isSelected = sidebarHeaderStyle === s.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => setSidebarHeaderStyle(s.id)}
                      className={`p-2 rounded-lg border cursor-pointer text-center transition-all ${
                        isSelected
                          ? 'border-primary ring-1 ring-primary bg-card shadow-xs'
                          : 'border-border/60 hover:border-border hover:bg-card/50'
                      }`}
                    >
                      <span className="text-xs font-semibold text-foreground block">{s.label}</span>
                      <span className="text-[10px] text-muted-foreground font-mono block mt-0.5">{s.desc}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 5. Form Modules Order & Removal */}
        {onUpdateModuleNavigationConfig && (
          <div className="p-3.5 rounded-xl border border-border/70 bg-muted/20">
            <ModuleOrderOrganizer
              config={moduleNavigationConfig}
              onChange={onUpdateModuleNavigationConfig}
              customModules={customModules}
              onPermanentDeleteCustomModule={onPermanentDeleteCustomModule}
              compact
            />
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
          <Button variant="outline" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
