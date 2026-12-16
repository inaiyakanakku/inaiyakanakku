import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  normalizeListLayoutToViewColumns,
  buildOrderedFieldsPayload,
  INVOICE_FIELD_TO_VIEW_KEY,
  INVOICE_VIEW_KEY_TO_FIELD,
  ENTITY_FIELD_TO_VIEW_ALIASES,
} from '../src/lib/listViewLayout';

describe('List View Column Persistence & UX Fixes', () => {
  const viewsDir = path.resolve(__dirname, '../src/components/views');

  it('1. normalizeListLayoutToViewColumns preserves custom column order, visibility, and Invoice aliases', () => {
    const allInvoiceKeys = [
      'amount',
      'status',
      'mode',
      'bill_no',
      'customer',
      'date',
      'due_date',
      'amount_paid',
      'subtotal',
      'tax',
      'balance',
      'place_of_supply',
      'sales_person',
      'actions',
    ];
    const defaultVisible = ['amount', 'status', 'mode', 'bill_no', 'customer', 'date', 'actions'];

    const savedFields = [
      { key: 'customer_name', label: 'Customer', order: 0, visible: true },
      { key: 'total_amount', label: 'Amount', order: 1, visible: true },
      { key: 'invoice_number', label: 'Bill #', order: 2, visible: true },
      { key: 'issue_date', label: 'Date', order: 3, visible: false },
      { key: 'balance_due', label: 'Balance', order: 4, visible: true },
    ];

    const result = normalizeListLayoutToViewColumns(
      savedFields,
      allInvoiceKeys,
      defaultVisible,
      INVOICE_FIELD_TO_VIEW_KEY
    );

    expect(result.columnOrder.slice(0, 5)).toEqual([
      'customer',
      'amount',
      'bill_no',
      'date',
      'balance',
    ]);
    expect(result.visibleColumns).toContain('customer');
    expect(result.visibleColumns).toContain('amount');
    expect(result.visibleColumns).toContain('bill_no');
    expect(result.visibleColumns).toContain('balance');
    // Explicitly hidden in saved fields
    expect(result.visibleColumns).not.toContain('date');
    // All remaining keys preserved at the end
    expect(result.columnOrder).toHaveLength(allInvoiceKeys.length);
  });

  it('2. buildOrderedFieldsPayload maps Invoice view keys back to canonical backend keys cleanly', () => {
    const columns = [
      { key: 'customer', label: 'Customer' },
      { key: 'bill_no', label: 'Bill #' },
      { key: 'amount', label: 'Amount' },
      { key: 'actions', label: 'Actions' },
    ];
    const fields = buildOrderedFieldsPayload(
      columns,
      ['customer', 'amount', 'bill_no', 'actions'],
      ['customer', 'bill_no', 'actions'],
      INVOICE_VIEW_KEY_TO_FIELD
    );

    expect(fields.map((f) => f.key)).toEqual(['customer_name', 'total_amount', 'invoice_number']);
    expect(fields.map((f) => f.visible)).toEqual([true, false, true]);
    expect(fields.map((f) => f.order)).toEqual([0, 1, 2]);
    expect(ENTITY_FIELD_TO_VIEW_ALIASES.ORDERS).toEqual({ fulfillment_status: 'status' });
  });

  it('3. Invoices list removes promotional GSTR-1 banner', () => {
    const content = fs.readFileSync(path.join(viewsDir, 'InvoicesView.tsx'), 'utf8');
    expect(content).not.toContain('Get GSTR-1, Sales, P&amp;L and 40+ Reports');
    expect(content).not.toContain('Get GSTR-1, Sales, P&L and 40+ Reports');
  });

  it('4. CreateInvoiceView stages selected product, uses Add to Bill, keeps +Create Product inside dropdown, and uses sticky header', () => {
    const content = fs.readFileSync(path.join(viewsDir, 'CreateInvoiceView.tsx'), 'utf8');
    expect(content).toContain('const [stagedProduct, setStagedProduct] = useState<any | null>(null);');
    expect(content).toContain('addItemFromProduct(stagedProduct)');
    expect(content).toContain('+ Add to Bill');
    expect(content).toContain('sticky top-[52px]');
    expect(content).toContain('title="Back to Invoices"');
  });

  it('5. All major module table views render columns dynamically in orderedVisibleColumns order', () => {
    const dynamicColumnViews = [
      'InvoicesView.tsx',
      'CustomersView.tsx',
      'OrdersView.tsx',
      'QuotationsView.tsx',
      'PaymentsView.tsx',
      'ExpensesView.tsx',
      'AccountsView.tsx',
      'WorkflowsView.tsx',
      'InventoryView.tsx',
    ];

    for (const file of dynamicColumnViews) {
      const content = fs.readFileSync(path.join(viewsDir, file), 'utf8');
      expect(content, `${file} should map orderedVisibleColumns`).toContain('orderedVisibleColumns.map');
    }

    const productsContent = fs.readFileSync(path.join(viewsDir, 'ProductsView.tsx'), 'utf8');
    expect(productsContent).toContain('useListViewColumns');
    expect(productsContent).toContain('activeVisibleColumns.map');
  });

  it('6. Back buttons across modules replace hash back to list view instead of calling history.back()', () => {
    const viewFiles = [
      'InvoicesView.tsx',
      'CustomersView.tsx',
      'ProductsView.tsx',
      'OrdersView.tsx',
      'QuotationsView.tsx',
      'PaymentsView.tsx',
      'ExpensesView.tsx',
      'AccountsView.tsx',
      'TasksView.tsx',
      'VendorsView.tsx',
      'WorkflowsView.tsx',
      'CustomRecordsView.tsx',
    ];

    for (const file of viewFiles) {
      const content = fs.readFileSync(path.join(viewsDir, file), 'utf8');
      expect(content, `${file} must not rely on window.history.back()`).not.toContain('window.history.back()');
    }
  });

  it('7. Organise Modules is kept inside Module Settings only (removed from left sidebar footer and SidebarCustomizerModal)', () => {
    const appPath = path.resolve(__dirname, '../src/App.tsx');
    const customizerPath = path.resolve(__dirname, '../src/components/common/SidebarCustomizerModal.tsx');
    const moduleBuilderPath = path.resolve(__dirname, '../src/components/views/ModuleBuilderView.tsx');

    const appContent = fs.readFileSync(appPath, 'utf8');
    const customizerContent = fs.readFileSync(customizerPath, 'utf8');
    const moduleBuilderContent = fs.readFileSync(moduleBuilderPath, 'utf8');

    expect(customizerContent).not.toContain('ModuleOrderOrganizer');
    expect(appContent).not.toContain('Order &amp; Remove Modules');
    expect(moduleBuilderContent).toContain('ModuleOrderOrganizer');
    expect(moduleBuilderContent).toContain('Order & Remove Modules');
  });

  it('8. notify() deduplicates rapid duplicate notifications and InvoicesView avoids double toast on create/update', () => {
    const notifyPath = path.resolve(__dirname, '../src/lib/notify.ts');
    const notifyContent = fs.readFileSync(notifyPath, 'utf8');
    expect(notifyContent).toContain('dedupKey === lastDispatchedKey');

    const invoicesContent = fs.readFileSync(path.join(viewsDir, 'InvoicesView.tsx'), 'utf8');
    const onCreatedBlock = invoicesContent.slice(
      invoicesContent.indexOf('onCreated={(inv) => {'),
      invoicesContent.indexOf('if (editingInvoice)')
    );
    const onUpdatedBlock = invoicesContent.slice(
      invoicesContent.indexOf('onUpdated={(updatedInv) => {'),
      invoicesContent.indexOf('if (selectedInvoice)')
    );
    expect(onCreatedBlock).not.toContain('notifySuccess');
    expect(onUpdatedBlock).not.toContain('notifySuccess');
  });

  it('9. Product-wide source code never invokes native browser alert(), confirm(), or prompt()', () => {
    const srcDir = path.resolve(__dirname, '../src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) files.push(full);
      }
    };
    walk(srcDir);

    const nativePattern = /(^|[^a-zA-Z0-9_$.])(window\.)?(alert|confirm|prompt)\s*\(/;
    const offenders: string[] = [];
    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (/^\s*(\/\/|\*)/.test(line)) return;
        if (nativePattern.test(line)) {
          offenders.push(`${path.relative(srcDir, file)}:${idx + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('10. CreateInvoiceView does not auto-add a default product when creating a new invoice', () => {
    const content = fs.readFileSync(path.join(viewsDir, 'CreateInvoiceView.tsx'), 'utf8');
    expect(content).not.toContain("id: 'item-1'");
    expect(content).toContain('No items added yet. Use the search bar above to add products to this bill.');
  });

  it('11. CustomersView exposes all available Customer fields in CUSTOMER_COLUMNS and layouts defaults', () => {
    const customersContent = fs.readFileSync(path.join(viewsDir, 'CustomersView.tsx'), 'utf8');
    const layoutsContent = fs.readFileSync(
      path.resolve(__dirname, '../server/routes/layouts.js'),
      'utf8'
    );
    const expectedKeys = [
      'image',
      'customer_code',
      'display_name',
      'legal_name',
      'phone',
      'email',
      'customer_type',
      'default_discount_percent',
      'gstin',
      'gst_registration_status',
      'billing_address',
      'billing_address_line1',
      'billing_address_line2',
      'billing_city',
      'billing_state',
      'billing_pincode',
      'billing_country',
      'shipping_address',
      'shipping_address_line1',
      'shipping_address_line2',
      'shipping_city',
      'shipping_state',
      'shipping_pincode',
      'shipping_country',
      'notes',
      'created_at',
      'updated_at',
      'org_record_id',
      'status',
      'actions',
    ];
    for (const key of expectedKeys) {
      expect(customersContent, `CustomersView missing column ${key}`).toContain(`key: '${key}'`);
      expect(layoutsContent, `layouts.js CUSTOMERS missing column ${key}`).toContain(`key: '${key}'`);
    }
  });
});
