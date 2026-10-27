import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let token;
let companyId;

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

describe('Customer Detailed Address Lines (1-5), Pincode Lookup, and City/State', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  describe('Pincode Resolution API', () => {
    it('returns city and state for valid 6-digit Indian pincode 600001 (Chennai)', async () => {
      const res = await request(app, 'GET', '/api/v1/customers/pincode/600001', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.pincode).toBe('600001');
      expect(res.body.data.city).toBe('Chennai');
      expect(res.body.data.state).toBe('Tamil Nadu');
    });

    it('returns city and state for Bangalore pincode 560001', async () => {
      const res = await request(app, 'GET', '/api/v1/customers/pincode/560001', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      expect(res.body.data.city).toBe('Bengaluru');
      expect(res.body.data.state).toBe('Karnataka');
    });

    it('returns city and state for Mumbai pincode 400001', async () => {
      const res = await request(app, 'GET', '/api/v1/customers/pincode/400001', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      expect(res.body.data.city).toBe('Mumbai');
      expect(res.body.data.state).toBe('Maharashtra');
    });

    it('returns 400 for invalid pincode format', async () => {
      const res = await request(app, 'GET', '/api/v1/customers/pincode/1234', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(400);
    });
  });

  describe('Customer Creation with Address Lines 1-5, Pincode, City, State', () => {
    it('creates customer with full 5 lines of billing and shipping address', async () => {
      const res = await request(app, 'POST', '/api/v1/customers', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          displayName: 'Sundar Industrial Logistics Ltd',
          phone: '+91 98401 23456',
          email: 'logistics@sundarcorp.com',
          customerType: 'WHOLESALE',
          // Billing Address (Lines 1 to 5)
          billingAddressLine1: 'Door No. 101, Tech Park Towers',
          billingAddressLine2: 'Road No. 4, Guindy Industrial Estate',
          billingAddressLine3: 'Phase 2 Extension',
          billingAddressLine4: 'Near Ekkattuthangal Metro',
          billingAddressLine5: 'Dock Bay 12',
          billingPincode: '600032',
          billingCity: 'Chennai',
          billingState: 'Tamil Nadu',
          // Shipping Address (Lines 1 to 5)
          shippingAddressLine1: 'Central Warehouse #7',
          shippingAddressLine2: 'Outer Ring Road, Poonamallee High Road',
          shippingAddressLine3: 'Cargo Logistics Hub',
          shippingAddressLine4: 'Gate 3 Receiving Ramp',
          shippingAddressLine5: 'Landmark: Opposite Dry Port Terminal',
          shippingPincode: '600056',
          shippingCity: 'Chennai',
          shippingState: 'Tamil Nadu',
        },
      });

      expect(res.status).toBe(201);
      const cust = res.body.data;
      expect(cust.id).toBeDefined();
      expect(cust.display_name).toBe('Sundar Industrial Logistics Ltd');
      expect(cust.billing_address_line1).toBe('Door No. 101, Tech Park Towers');
      expect(cust.billing_address_line2).toBe('Road No. 4, Guindy Industrial Estate');
      expect(cust.billing_address_line3).toBe('Phase 2 Extension');
      expect(cust.billing_address_line4).toBe('Near Ekkattuthangal Metro');
      expect(cust.billing_address_line5).toBe('Dock Bay 12');
      expect(cust.billing_pincode).toBe('600032');
      expect(cust.billing_city).toBe('Chennai');
      expect(cust.billing_state).toBe('Tamil Nadu');

      expect(cust.shipping_address_line1).toBe('Central Warehouse #7');
      expect(cust.shipping_address_line2).toBe('Outer Ring Road, Poonamallee High Road');
      expect(cust.shipping_address_line3).toBe('Cargo Logistics Hub');
      expect(cust.shipping_address_line4).toBe('Gate 3 Receiving Ramp');
      expect(cust.shipping_address_line5).toBe('Landmark: Opposite Dry Port Terminal');
      expect(cust.shipping_pincode).toBe('600056');
      expect(cust.shipping_city).toBe('Chennai');
      expect(cust.shipping_state).toBe('Tamil Nadu');

      // Check formatted composite address strings
      expect(cust.billing_address).toContain('Door No. 101, Tech Park Towers');
      expect(cust.billing_address).toContain('Chennai Tamil Nadu - 600032');
      expect(cust.shipping_address).toContain('Central Warehouse #7');
      expect(cust.shipping_address).toContain('Chennai Tamil Nadu - 600056');
    });

    it('persists user-edited city and state overrides', async () => {
      // User entered pincode 600002, but custom edited city to "Chennai Central"
      const res = await request(app, 'POST', '/api/v1/customers', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          displayName: 'Custom Edited City Customer',
          phone: '+91 99999 11111',
          billingAddressLine1: 'Flat 4B, Emerald Court',
          billingAddressLine2: 'Anna Salai',
          billingPincode: '600002',
          billingCity: 'Chennai Central Custom City',
          billingState: 'Tamil Nadu (South)',
        },
      });

      expect(res.status).toBe(201);
      const cust = res.body.data;
      expect(cust.billing_city).toBe('Chennai Central Custom City');
      expect(cust.billing_state).toBe('Tamil Nadu (South)');
      expect(cust.billing_pincode).toBe('600002');
      expect(cust.billing_address).toContain('Chennai Central Custom City');
    });

    it('retrieves detailed address fields via GET /api/v1/customers/:id', async () => {
      // Create a customer
      const createRes = await request(app, 'POST', '/api/v1/customers', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          displayName: 'Test Fetch Customer',
          phone: '+91 94444 22222',
          billingAddressLine1: 'Line 1 Test',
          billingAddressLine2: 'Line 2 Test',
          billingAddressLine3: 'Line 3 Test',
          billingPincode: '600001',
          billingCity: 'Chennai',
          billingState: 'Tamil Nadu',
        },
      });
      const customerId = createRes.body.data.id;

      // Fetch customer
      const fetchRes = await request(app, 'GET', `/api/v1/customers/${customerId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(fetchRes.status).toBe(200);
      const cust = fetchRes.body.data;
      expect(cust.billing_address_line1).toBe('Line 1 Test');
      expect(cust.billing_address_line2).toBe('Line 2 Test');
      expect(cust.billing_address_line3).toBe('Line 3 Test');
      expect(cust.billing_address_line4).toBeNull();
      expect(cust.billing_address_line5).toBeNull();
      expect(cust.billing_pincode).toBe('600001');
      expect(cust.billing_city).toBe('Chennai');
      expect(cust.billing_state).toBe('Tamil Nadu');
    });

    it('updates customer address fields via PATCH /api/v1/customers/:id', async () => {
      // Create customer
      const createRes = await request(app, 'POST', '/api/v1/customers', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          displayName: 'Customer To Update',
          phone: '+91 95555 33333',
          billingAddressLine1: 'Old Line 1',
          billingAddressLine2: 'Old Line 2',
          billingPincode: '600001',
          billingCity: 'Chennai',
          billingState: 'Tamil Nadu',
        },
      });
      const customerId = createRes.body.data.id;

      // Update with new address lines 1-4 and new pincode
      const updateRes = await request(app, 'PATCH', `/api/v1/customers/${customerId}`, {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          billingAddressLine1: 'Updated Suite 500',
          billingAddressLine2: 'Updated Corporate Blvd',
          billingAddressLine3: 'Updated Tower B',
          billingAddressLine4: 'Updated Floor 8',
          billingPincode: '560001',
          billingCity: 'Bengaluru',
          billingState: 'Karnataka',
        },
      });

      expect(updateRes.status).toBe(200);
      const updated = updateRes.body.data;
      expect(updated.billing_address_line1).toBe('Updated Suite 500');
      expect(updated.billing_address_line2).toBe('Updated Corporate Blvd');
      expect(updated.billing_address_line3).toBe('Updated Tower B');
      expect(updated.billing_address_line4).toBe('Updated Floor 8');
      expect(updated.billing_pincode).toBe('560001');
      expect(updated.billing_city).toBe('Bengaluru');
      expect(updated.billing_state).toBe('Karnataka');
      expect(updated.billing_address).toContain('Updated Suite 500');
      expect(updated.billing_address).toContain('Bengaluru Karnataka - 560001');
    });
  });
});
