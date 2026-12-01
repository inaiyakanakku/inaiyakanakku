import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  ListPaginationBar,
  PAGE_SIZE_OPTIONS,
  slicePageItems,
} from '../src/components/common/ListPaginationBar.tsx';

let db;
let app;
let adminToken;
let companyId;

async function request(appInstance, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: normalizedHeaders,
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  const responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      getHeader(k) { return responseHeaders[k.toLowerCase()]; },
      removeHeader(k) { delete responseHeaders[k.toLowerCase()]; },
      status(code) { statusCode = code; return this; },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    appInstance.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('List View Pagination & Backend Limit Support', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(login.status).toBe(200);
    adminToken = login.body.data.token;
    const compRes = await db.query('SELECT id FROM companies LIMIT 1');
    companyId = compRes.rows[0].id;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('slices records accurately across pages, clamps out-of-range pages, and honors pageSize choices', () => {
    const items = Array.from({ length: 63 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }));

    const page1 = slicePageItems(items, 1, 25);
    expect(page1.page).toBe(1);
    expect(page1.pageCount).toBe(3);
    expect(page1.total).toBe(63);
    expect(page1.paginatedItems.length).toBe(25);
    expect(page1.paginatedItems[0].id).toBe(1);
    expect(page1.paginatedItems[24].id).toBe(25);

    const page2 = slicePageItems(items, 2, 25);
    expect(page2.page).toBe(2);
    expect(page2.paginatedItems.length).toBe(25);
    expect(page2.paginatedItems[0].id).toBe(26);
    expect(page2.paginatedItems[24].id).toBe(50);

    const page3 = slicePageItems(items, 3, 25);
    expect(page3.page).toBe(3);
    expect(page3.paginatedItems.length).toBe(13);
    expect(page3.paginatedItems[0].id).toBe(51);
    expect(page3.paginatedItems[12].id).toBe(63);

    // Clamps when filter shrinks dataset below requested page
    const filteredShrink = slicePageItems(items.slice(0, 12), 5, 10);
    expect(filteredShrink.page).toBe(2);
    expect(filteredShrink.pageCount).toBe(2);
    expect(filteredShrink.paginatedItems.map((r) => r.id)).toEqual([11, 12]);

    // Falls back to default 25 for unsupported pageSize values
    const invalidSize = slicePageItems(items, 1, 999);
    expect(invalidSize.pageSize).toBe(25);
    expect(invalidSize.pageCount).toBe(3);
  });

  it('renders ListPaginationBar with current page indicator, range counts, page-size selector, and Next/Prev controls', () => {
    const html = renderToStaticMarkup(
      React.createElement(ListPaginationBar, {
        page: 2,
        pageCount: 5,
        total: 112,
        pageSize: 25,
        onPageChange: () => {},
        onPageSizeChange: () => {},
        entityLabel: 'customers',
      })
    );

    expect(html).toContain('Page 2 of 5');
    expect(html).toContain('26–50');
    expect(html).toContain('112');
    expect(html).toContain('customers');
    expect(html).toContain('Records per page:');
    for (const opt of PAGE_SIZE_OPTIONS) {
      expect(html).toContain(`value="${opt}"`);
    }
    expect(html).toContain('Previous page');
    expect(html).toContain('Next page');

    // Empty dataset renders nothing
    const emptyHtml = renderToStaticMarkup(
      React.createElement(ListPaginationBar, {
        page: 1,
        pageCount: 1,
        total: 0,
        pageSize: 25,
        onPageChange: () => {},
        onPageSizeChange: () => {},
        entityLabel: 'customers',
      })
    );
    expect(emptyHtml).toBe('');
  });

  it('returns more than 50 records when ?limit=1000 is requested on customers and supports server ?limit & ?offset', async () => {
    const baseRes = await request(app, 'GET', '/api/v1/customers?limit=1000', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(baseRes.status).toBe(200);
    const existingCount = baseRes.body.data.length;

    const needed = Math.max(0, 62 - existingCount);
    for (let i = 0; i < needed; i++) {
      await db.query(
        `INSERT INTO customers (company_id, customer_code, display_name, customer_type, status)
         VALUES ($1, $2, $3, 'RETAIL', 'ACTIVE')`,
        [companyId, `PG-CUST-${i + 1}`, `Pagination Customer ${i + 1}`]
      );
    }

    const fullRes = await request(app, 'GET', '/api/v1/customers?limit=1000', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(fullRes.status).toBe(200);
    expect(fullRes.body.data.length).toBeGreaterThanOrEqual(62);
    expect(fullRes.body.pagination.total).toBeGreaterThanOrEqual(62);

    const page2Res = await request(app, 'GET', '/api/v1/customers?limit=25&offset=25', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(page2Res.status).toBe(200);
    expect(page2Res.body.data.length).toBe(25);
    expect(page2Res.body.pagination.limit).toBe(25);
    expect(page2Res.body.pagination.offset).toBe(25);
  });
});
