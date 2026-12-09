import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db: any;
let server: any;
let baseUrl = '';

async function api(
  path: string,
  {
    method = 'GET',
    body,
    token,
    companyId,
  }: {
    method?: string;
    body?: any;
    token?: string;
    companyId?: string;
  } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, data: json?.data ?? json };
}

describe('Line-item Product Catalog Update (PUT /api/v1/products/:id)', () => {
  let token = '';
  let companyId = '';

  beforeAll(async () => {
    db = new PGlite();
    await runMigrations(db);
    const app = createApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        email: 'prod-edit-test@example.com',
        password: 'Password123!',
        displayName: 'Catalog Owner',
        companyName: 'Catalog Test Co',
        baseCurrency: 'INR',
      },
    });
    token = reg.data.token;
    companyId = reg.data.activeCompany.id;
  });

  afterAll(async () => {
    if (server) await new Promise((r) => server.close(r));
    if (db) await db.close();
  });

  it('persists updated name, price, tax, unit, HSN, category name, description, and empty SKU across catalog reads', async () => {
    const p1 = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Millet Malt 250g',
        sellingPrice: 120,
        taxRate: 5,
        isTaxInclusive: false,
        unitOfMeasure: 'PAC',
        hsnSac: '1901',
        description: 'Initial desc',
      },
    });
    expect(p1.status).toBe(201);

    const p2 = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Ragi Biscuit',
        sellingPrice: 80,
        taxRate: 5,
        unitOfMeasure: 'PAC',
      },
    });
    expect(p2.status).toBe(201);

    // Update p1 with empty SKU, category name, updated rate, inclusive tax, unit, HSN, and description
    const upd1 = await api(`/products/${p1.data.id}`, {
      method: 'PUT',
      token,
      companyId,
      body: {
        name: 'Millet Malt 500g',
        productName: 'Millet Malt 500g',
        sellingPrice: 245,
        unitPrice: 245,
        taxRate: 12,
        taxPercent: 12,
        isTaxInclusive: true,
        unitOfMeasure: 'BOX',
        unit: 'BOX',
        hsnSac: '1904',
        hsnCode: '1904',
        sku: '',
        category: 'Beverages',
        description: 'Updated chocolate millet drink',
      },
    });
    expect(upd1.status).toBe(200);
    expect(upd1.data.name).toBe('Millet Malt 500g');
    expect(Number(upd1.data.selling_price)).toBe(245);
    expect(Number(upd1.data.tax_rate)).toBe(12);
    expect(upd1.data.is_tax_inclusive).toBe(true);
    expect(upd1.data.unit_of_measure).toBe('BOX');
    expect(upd1.data.hsn_sac).toBe('1904');
    expect(upd1.data.category_name).toBe('Beverages');
    expect(upd1.data.description).toBe('Updated chocolate millet drink');
    expect(upd1.data.sku).toBeNull();

    // Updating a second product with empty SKU must not hit unique constraint on (company_id, sku)
    const upd2 = await api(`/products/${p2.data.id}`, {
      method: 'PUT',
      token,
      companyId,
      body: {
        name: 'Ragi Biscuit Pack',
        sellingPrice: 95,
        taxRate: 5,
        unitOfMeasure: 'BOX',
        sku: '',
        category: 'Bakery',
      },
    });
    expect(upd2.status).toBe(200);
    expect(upd2.data.category_name).toBe('Bakery');

    // Verify GET /products returns all persisted updates
    const listRes = await api('/products', { token, companyId });
    expect(listRes.status).toBe(200);
    const saved1 = (listRes.data || []).find((p: any) => p.id === p1.data.id);
    expect(saved1).toBeTruthy();
    expect(saved1.name).toBe('Millet Malt 500g');
    expect(Number(saved1.selling_price)).toBe(245);
    expect(Number(saved1.tax_rate)).toBe(12);
    expect(saved1.is_tax_inclusive).toBe(true);
    expect(saved1.unit_of_measure).toBe('BOX');
    expect(saved1.hsn_sac).toBe('1904');
    expect(saved1.category_name).toBe('Beverages');
    expect(saved1.description).toBe('Updated chocolate millet drink');
  });

  it('upserts pricing profile if a legacy product row lacks one', async () => {
    const prod = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Legacy Loose Grain',
        sellingPrice: 60,
        unitOfMeasure: 'KG',
      },
    });
    expect(prod.status).toBe(201);

    await db.query(`DELETE FROM product_pricing_profiles WHERE product_id = $1;`, [prod.data.id]);

    const upd = await api(`/products/${prod.data.id}`, {
      method: 'PUT',
      token,
      companyId,
      body: {
        name: 'Organic Loose Grain',
        sellingPrice: 135,
        unitOfMeasure: 'KG',
      },
    });
    expect(upd.status).toBe(200);
    expect(Number(upd.data.selling_price)).toBe(135);

    const listRes = await api('/products', { token, companyId });
    const fetched = (listRes.data || []).find((p: any) => p.id === prod.data.id);
    expect(Number(fetched.selling_price)).toBe(135);
    expect(fetched.name).toBe('Organic Loose Grain');
  });

  it('filterProductsList handles products with null/undefined SKU or HSN without throwing on search', async () => {
    const { filterProductsList } = await import('../src/components/views/ProductsView');
    const items: any[] = [
      { id: '1', name: 'Foxtail Millet', sku: null, hsn_sac: null, category_id: 'cat-1', category_name: 'Millets', measurement_type: 'WEIGHT', sale_status: 'AVAILABLE', tax_rate: 5 },
      { id: '2', name: 'Barnyard Millet', sku: undefined, hsn_sac: '1008', category_id: 'cat-2', category_name: 'Grains', measurement_type: 'WEIGHT', sale_status: 'AVAILABLE', tax_rate: 5 },
      { id: '3', name: null, sku: 'MIL-003', hsn_sac: null, category_id: 'cat-1', measurement_type: 'QUANTITY', sale_status: 'AVAILABLE', tax_rate: 0 },
    ];

    expect(() => filterProductsList(items, 'barnyard')).not.toThrow();
    expect(filterProductsList(items, 'barnyard').map((p) => p.id)).toEqual(['2']);
    expect(filterProductsList(items, 'MIL-003').map((p) => p.id)).toEqual(['3']);
    expect(filterProductsList(items, '1008').map((p) => p.id)).toEqual(['2']);
    expect(filterProductsList(items, 'millets').map((p) => p.id)).toEqual(['1']);
    expect(filterProductsList(items, 'missing')).toEqual([]);
  });

  it('supports PCS, G, SET, ML, MTR, SQF, HRS and updates measurement_type cleanly via API', async () => {
    const {
      PRODUCT_UNIT_OPTIONS,
      resolveMeasurementTypeFromUnit,
      buildSelectUnitOptions,
    } = await import('../src/lib/productUnits');

    const values = PRODUCT_UNIT_OPTIONS.map((u) => u.value);
    expect(values).toEqual(expect.arrayContaining(['PCS', 'G', 'SET', 'DOZ', 'PRS', 'BAG', 'ML', 'BTL', 'MTR', 'SQF', 'HRS']));
    expect(resolveMeasurementTypeFromUnit('PCS')).toBe('QUANTITY');
    expect(resolveMeasurementTypeFromUnit('SET')).toBe('QUANTITY');
    expect(resolveMeasurementTypeFromUnit('G')).toBe('WEIGHT');
    expect(resolveMeasurementTypeFromUnit('GM')).toBe('WEIGHT');
    expect(resolveMeasurementTypeFromUnit('ML')).toBe('VOLUME');
    expect(resolveMeasurementTypeFromUnit('SQF')).toBe('QUANTITY');
    expect(buildSelectUnitOptions('GM').some((u) => u.value === 'GM')).toBe(true);

    const created = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Gift Combo Hamper',
        sellingPrice: 350,
        unitOfMeasure: 'SET',
        pricingProfile: { sellingMode: 'UNIT_RATE', unitRate: 350, unitLabel: 'SET' },
      },
    });
    expect(created.status).toBe(201);
    expect(created.data.measurement_type).toBe('QUANTITY');

    const updated = await api(`/products/${created.data.id}`, {
      method: 'PUT',
      token,
      companyId,
      body: {
        name: 'Loose Millet Pouch',
        sellingPrice: 80,
        unitOfMeasure: 'G',
      },
    });
    expect(updated.status).toBe(200);
    expect(updated.data.unit_label).toBe('G');
    expect(updated.data.measurement_type).toBe('WEIGHT');
  });
});
