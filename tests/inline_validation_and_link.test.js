import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Create Product as Link & Inline Validation Errors', () => {
  const createInvoicePath = path.resolve(__dirname, '../src/components/views/CreateInvoiceView.tsx');
  const productsViewPath = path.resolve(__dirname, '../src/components/views/ProductsView.tsx');
  const customersViewPath = path.resolve(__dirname, '../src/components/views/CustomersView.tsx');
  const accountsViewPath = path.resolve(__dirname, '../src/components/views/AccountsView.tsx');
  const inlineErrorPath = path.resolve(__dirname, '../src/components/ui/inline-error.tsx');

  it('1. Create Product option is placed at the top of the product search dropdown', () => {
    const content = fs.readFileSync(createInvoicePath, 'utf8');

    expect(content).toContain('{productDropdownOpen && (');
    expect(content).toContain('setProductDrawerOpen(true)');
    expect(content).toContain('<span>Create Product</span>');

    const dropdownIdx = content.indexOf('{productDropdownOpen && (');
    const createProductIdx = content.indexOf('<span>Create Product</span>');
    const productListIdx = content.indexOf('{filteredProducts.map((p) => {');
    expect(dropdownIdx).toBeGreaterThan(-1);
    expect(createProductIdx).toBeGreaterThan(dropdownIdx);
    expect(productListIdx).toBeGreaterThan(createProductIdx);
  });

  it('2. InlineError component exists and has proper styling and accessibility role', () => {
    const content = fs.readFileSync(inlineErrorPath, 'utf8');
    expect(content).toContain('role="alert"');
    expect(content).toContain('text-destructive');
    expect(content).toContain('AlertCircle');
  });

  it('3. CreateInvoiceView implements inline error display and clears on change', () => {
    const content = fs.readFileSync(createInvoicePath, 'utf8');

    // Error states and clear helpers
    expect(content).toContain('const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});');
    expect(content).toContain('clearFieldError');
    expect(content).toContain('clearNewCustomerError');
    expect(content).toContain('clearNewItemError');
    expect(content).toContain('clearEditProductError');

    // Customer search error
    expect(content).toContain('<InlineError message={fieldErrors.customer} />');
    expect(content).toContain("clearFieldError('customer')");

    // Dates errors
    expect(content).toContain('<InlineError message={fieldErrors.invoiceDate} />');
    expect(content).toContain("clearFieldError('invoiceDate')");
    expect(content).toContain('<InlineError message={fieldErrors.dueDate} />');
    expect(content).toContain("clearFieldError('dueDate')");

    // Line items error
    expect(content).toContain('<InlineError message={fieldErrors.items} />');
    expect(content).toContain("clearFieldError('items')");
  });

  it('4. ProductsView, CustomersView, and AccountsView display inline errors and clear on change', () => {
    const prodContent = fs.readFileSync(productsViewPath, 'utf8');
    expect(prodContent).toContain('<InlineError message={fieldErrors.itemName} />');
    expect(prodContent).toContain('<InlineError message={fieldErrors.itemSellingPrice} />');
    expect(prodContent).toContain("clearFieldError('itemName')");
    expect(prodContent).toContain("clearFieldError('itemSellingPrice')");

    const custContent = fs.readFileSync(customersViewPath, 'utf8');
    expect(custContent).toContain('<InlineError message={fieldErrors.displayName} />');
    expect(custContent).toContain('<InlineError message={fieldErrors.phone} />');
    expect(custContent).toContain("clearFieldError('displayName')");
    expect(custContent).toContain("clearFieldError('phone')");

    const accContent = fs.readFileSync(accountsViewPath, 'utf8');
    expect(accContent).toContain('<InlineError message={fieldErrors.newCode} />');
    expect(accContent).toContain('<InlineError message={fieldErrors.newName} />');
    expect(accContent).toContain("clearFieldError('newCode')");
    expect(accContent).toContain("clearFieldError('newName')");
  });

  it('5. App.tsx displays inline errors for team invite and clears on input change', () => {
    const appPath = path.resolve(__dirname, '../src/App.tsx');
    const appContent = fs.readFileSync(appPath, 'utf8');

    expect(appContent).toContain('const [inviteErrors, setInviteErrors] = useState<Record<string, string>>({});');
    expect(appContent).toContain('clearInviteError');
    expect(appContent).toContain('<InlineError message={inviteErrors.name} />');
    expect(appContent).toContain('<InlineError message={inviteErrors.email} />');
    expect(appContent).toContain("clearInviteError('name')");
    expect(appContent).toContain("clearInviteError('email')");
  });
});
