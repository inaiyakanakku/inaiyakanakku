import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { generateBarcodeDataUrl } from '../src/lib/barcodeGenerator';

let db;
let app;
let ownerToken;

async function request(app, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );

  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...normalizedHeaders },
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  let responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Product Image & Barcode Generation Integration', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. generates a valid SVG Data URL with barcode patterns and text', () => {
    const code = '8901030999999';
    const svgDataUrl = generateBarcodeDataUrl(code, {
      height: 60,
      includeText: true,
      text: code,
    });

    expect(svgDataUrl).toBeDefined();
    expect(svgDataUrl.startsWith('data:image/svg+xml;utf8,')).toBe(true);
    const decoded = decodeURIComponent(svgDataUrl);
    expect(decoded).toContain('<svg');
    expect(decoded).toContain('<rect');
    expect(decoded).toContain(code);
  });

  it('2. creates a product with image_url and barcode_image_url via POST /api/v1/products', async () => {
    const testSku = `BARCODE-${Date.now().toString().slice(-6)}`;
    const barcodeSvg = generateBarcodeDataUrl(testSku, { height: 50 });
    const sampleImageUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const createRes = await request(app, 'POST', '/api/v1/products', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Organic Sesame Laddu',
        sku: testSku,
        taxRate: 5,
        saleStatus: 'AVAILABLE',
        measurementType: 'QUANTITY',
        imageUrl: sampleImageUrl,
        barcodeImageUrl: barcodeSvg,
        pricingProfile: {
          sellingMode: 'UNIT_RATE',
          unitRate: 150.00,
          unitLabel: 'BOX',
        },
      },
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toBeDefined();
    expect(createRes.body.data.name).toBe('Organic Sesame Laddu');
    expect(createRes.body.data.sku).toBe(testSku);
    expect(createRes.body.data.imageUrl).toBe(sampleImageUrl);
    expect(createRes.body.data.barcodeImageUrl).toBe(barcodeSvg);

    const productId = createRes.body.data.id;

    // Verify GET list includes image_url and barcode_image_url
    const listRes = await request(app, 'GET', '/api/v1/products', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(listRes.status).toBe(200);
    const found = listRes.body.data.find((p) => p.id === productId);
    expect(found).toBeDefined();
    expect(found.image_url).toBe(sampleImageUrl);
    expect(found.barcode_image_url).toBe(barcodeSvg);
  });

  it('3. updates product image_url and barcode_image_url via PATCH /api/v1/products/:id', async () => {
    const testSku = `PATCH-SKU-${Date.now().toString().slice(-6)}`;
    const createRes = await request(app, 'POST', '/api/v1/products', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Cashew Halwa',
        sku: testSku,
        measurementType: 'QUANTITY',
        pricingProfile: {
          sellingMode: 'UNIT_RATE',
          unitRate: 200.00,
        },
      },
    });

    expect(createRes.status).toBe(201);
    const productId = createRes.body.data.id;

    const updatedImage = 'https://example.com/cashew-halwa.png';
    const updatedBarcodeSvg = generateBarcodeDataUrl(testSku, { height: 40 });

    const patchRes = await request(app, 'PATCH', `/api/v1/products/${productId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Premium Cashew Halwa',
        imageUrl: updatedImage,
        barcodeImageUrl: updatedBarcodeSvg,
      },
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.name).toBe('Premium Cashew Halwa');
    expect(patchRes.body.data.imageUrl).toBe(updatedImage);
    expect(patchRes.body.data.barcodeImageUrl).toBe(updatedBarcodeSvg);
  });

  it('4. updates product image via PUT /api/v1/products/:id', async () => {
    const testSku = `PUT-SKU-${Date.now().toString().slice(-6)}`;
    const createRes = await request(app, 'POST', '/api/v1/products', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Almond Chikki',
        sku: testSku,
        measurementType: 'QUANTITY',
        pricingProfile: {
          sellingMode: 'UNIT_RATE',
          unitRate: 90.00,
        },
      },
    });

    expect(createRes.status).toBe(201);
    const productId = createRes.body.data.id;

    const newPhoto = 'data:image/jpeg;base64,mockphotodata';
    const putRes = await request(app, 'PUT', `/api/v1/products/${productId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Crispy Almond Chikki',
        sellingPrice: 95.0,
        taxPercent: 5,
        sku: testSku,
        imageUrl: newPhoto,
      },
    });

    expect(putRes.status).toBe(200);
    expect(putRes.body.data.name).toBe('Crispy Almond Chikki');
    expect(putRes.body.data.image_url).toBe(newPhoto);
  });
});
