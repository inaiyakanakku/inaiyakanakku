import { describe, it, expect } from 'vitest';
import { MODULE_THEMES, getModuleTheme } from '../src/lib/moduleTheme';
import {
  SIDEBAR_ACTIVE_STYLE_OPTIONS,
  SIDEBAR_HOVER_STYLE_OPTIONS,
} from '../src/components/ui/sidebar';

describe('Module Theme Uniformity Registry', () => {
  it('defines consistent theme tokens for all primary modules', () => {
    const coreModules = [
      'overview',
      'reports',
      'customers',
      'products',
      'invoices',
      'quotations',
      'payments',
      'expenses',
      'inventory',
      'accounts',
      'orders',
      'workflows',
      'communications',
      'module-builder',
      'template-builder',
      'vendors',
      'settings',
    ];

    for (const modId of coreModules) {
      const theme = MODULE_THEMES[modId];
      expect(theme, `Module theme for ${modId} must exist`).toBeDefined();
      expect(theme.icon, `Module icon for ${modId} must be defined`).toBeDefined();
      expect(theme.iconColor, `Module iconColor for ${modId} must be defined`).toBeTruthy();
      expect(theme.iconBg, `Module iconBg for ${modId} must be defined`).toBeTruthy();
      expect(theme.badgeBg, `Module badgeBg for ${modId} must be defined`).toBeTruthy();
    }
  });

  it('guarantees Payment module is uniformly violet across sidebar and header', () => {
    const paymentTheme = getModuleTheme('payments');
    expect(paymentTheme.id).toBe('payments');
    expect(paymentTheme.iconColor).toContain('violet');
    expect(paymentTheme.iconBg).toContain('violet-500/10');
    expect(paymentTheme.badgeBg).toContain('violet');

    // Also supports uppercase entityType key 'PAYMENTS'
    const paymentByKey = getModuleTheme('PAYMENTS');
    expect(paymentByKey.id).toBe('payments');
    expect(paymentByKey.iconColor).toContain('violet');
  });

  it('guarantees Products module is uniformly amber across sidebar and header', () => {
    const productsTheme = getModuleTheme('products');
    expect(productsTheme.id).toBe('products');
    expect(productsTheme.iconColor).toContain('amber');
    expect(productsTheme.iconBg).toContain('amber-500/10');
  });

  it('guarantees Invoices module is uniformly blue across sidebar and header', () => {
    const invoicesTheme = getModuleTheme('invoices');
    expect(invoicesTheme.id).toBe('invoices');
    expect(invoicesTheme.iconColor).toContain('blue');
    expect(invoicesTheme.iconBg).toContain('blue-500/10');
  });

  it('guarantees Expenses module is uniformly rose across sidebar and header', () => {
    const expensesTheme = getModuleTheme('expenses');
    expect(expensesTheme.id).toBe('expenses');
    expect(expensesTheme.iconColor).toContain('rose');
    expect(expensesTheme.iconBg).toContain('rose-500/10');
  });

  it('guarantees Workflows module is uniformly amber across sidebar and header', () => {
    const workflowsTheme = getModuleTheme('workflows');
    expect(workflowsTheme.id).toBe('workflows');
    expect(workflowsTheme.iconColor).toContain('amber');
    expect(workflowsTheme.iconBg).toContain('amber-500/10');
  });

  it('falls back gracefully to overview for unknown modules', () => {
    const fallback = getModuleTheme('nonexistent_module_xyz');
    expect(fallback.id).toBe('overview');
  });

  it('provides "Theme Gradient Bar with Curved edge bar" in active highlight and hover styles', () => {
    const activeCurved = SIDEBAR_ACTIVE_STYLE_OPTIONS.find(
      (opt) => opt.id === 'gradient-curved-bar'
    );
    expect(activeCurved).toBeDefined();
    expect(activeCurved?.name).toBe('Theme Gradient Bar with Curved edge bar');
    expect(activeCurved?.preview).toContain('before:rounded-full');
    expect(activeCurved?.preview).toContain('bg-gradient-to-r');

    const hoverCurved = SIDEBAR_HOVER_STYLE_OPTIONS.find(
      (opt) => opt.id === 'gradient-curved-bar'
    );
    expect(hoverCurved).toBeDefined();
    expect(hoverCurved?.name).toBe('Theme Gradient Bar with Curved edge bar');
  });

  it('provides "Left Curve Highlight in Gradient Mode" in active highlight and hover styles', () => {
    const activeLeftCurveGradient = SIDEBAR_ACTIVE_STYLE_OPTIONS.find(
      (opt) => opt.id === 'left-curve-gradient'
    );
    expect(activeLeftCurveGradient).toBeDefined();
    expect(activeLeftCurveGradient?.name).toBe('Left Curve Highlight in Gradient Mode');
    expect(activeLeftCurveGradient?.preview).toContain('border-l-[3.5px]');
    expect(activeLeftCurveGradient?.preview).toContain('border-primary');
    expect(activeLeftCurveGradient?.preview).toContain('bg-gradient-to-r');

    const hoverLeftCurveGradient = SIDEBAR_HOVER_STYLE_OPTIONS.find(
      (opt) => opt.id === 'left-curve-gradient'
    );
    expect(hoverLeftCurveGradient).toBeDefined();
    expect(hoverLeftCurveGradient?.name).toBe('Left Curve Highlight in Gradient Mode');
  });

  it('verifies selected option highlights across filter and segmented pills use unified theme class', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const filesToCheck = [
      'src/components/views/ModuleBuilderView.tsx',
      'src/components/views/TemplateBuilderView.tsx',
      'src/components/views/OverviewDashboardView.tsx',
      'src/components/views/ReportsView.tsx',
      'src/components/views/CompanyLogoSettingsView.tsx',
    ];

    for (const relPath of filesToCheck) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, 'utf8');
      expect(
        content.includes('pill-active-theme'),
        `Expected ${relPath} to use unified pill-active-theme class for selected option highlights`
      ).toBe(true);
    }
  });
});

