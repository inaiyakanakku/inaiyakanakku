import { describe, it, expect } from 'vitest';
import { MODULE_THEMES, getModuleTheme } from '../src/lib/moduleTheme';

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
});
