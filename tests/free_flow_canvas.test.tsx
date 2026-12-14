// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  FreeFlowCanvasEditor,
  FreeFlowCanvasRenderer,
  createStarterCanvasView,
  migrateLegacyRowsToCanvasView,
  type FreeFlowCanvasViewDef,
} from '../src/components/common/FreeFlowCanvasEditor';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function request(appInstance: any, method: string, url: string, { body, headers = {} }: any = {}) {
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
  let responseData: any = null;
  return new Promise<any>((resolve, reject) => {
    const res = {
      setHeader() {},
      status(code: number) { statusCode = code; return this; },
      json(data: any) { responseData = data; resolve({ status: statusCode, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, body: responseData }); },
    };
    appInstance.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, body: { error: 'Not Found' } });
    });
  });
}

describe('Free-Flow 2D Canvas View Editor, Migration & Persistence', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('1. Persists and retrieves CANVAS_VIEW layout cleanly via /api/v1/layouts (V064)', async () => {
    const db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    const app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.token;

    const sampleFields = [
      { id: 'f-1', api_name: 'deal_name', label: 'Deal Name', field_type: 'SINGLE_LINE' },
      { id: 'f-2', api_name: 'deal_value', label: 'Deal Value', field_type: 'CURRENCY' },
    ];
    const starter = createStarterCanvasView('Executive 360 View', sampleFields, 'Deal');

    const saveRes = await request(app, 'POST', '/api/v1/layouts', {
      headers: { authorization: `Bearer ${token}` },
      body: {
        entityType: 'DEALS',
        layoutType: 'CANVAS_VIEW',
        name: 'Deals Canvas Views',
        fields: [],
        sections: [],
        settings: {
          canvasViews: [starter],
          activeCanvasViewId: starter.id,
        },
      },
    });
    expect(saveRes.status).toBe(200);

    const getRes = await request(app, 'GET', '/api/v1/layouts?entityType=DEALS&layoutType=CANVAS_VIEW', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.settings.canvasViews).toHaveLength(1);
    expect(getRes.body.data.settings.canvasViews[0].name).toBe('Executive 360 View');
    await db.close();
  });

  it('2. Places widgets freely, switches to Preview, and renders live record values', async () => {
    const sampleFields = [
      { id: 'f-1', api_name: 'asset_code', label: 'Asset Code', field_type: 'AUTO_NUMBER' },
      { id: 'f-2', api_name: 'purchase_cost', label: 'Purchase Cost', field_type: 'CURRENCY' },
    ];
    const starter = createStarterCanvasView('Asset Board', sampleFields, 'Asset');

    function Harness() {
      const [views, setViews] = useState<FreeFlowCanvasViewDef[]>([starter]);
      const [activeId, setActiveId] = useState(starter.id);
      return (
        <FreeFlowCanvasEditor
          views={views}
          activeViewId={activeId}
          onChangeViews={(nv, nid) => {
            setViews(nv);
            setActiveId(nid);
          }}
          availableFields={sampleFields}
          moduleTitle="Asset"
        />
      );
    }

    await act(async () => {
      root.render(<Harness />);
    });

    const initialCountText = container.textContent || '';
    expect(initialCountText).toContain('4 elements');

    const kpiBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('KPI Card')
    );
    expect(kpiBtn).toBeTruthy();

    await act(async () => {
      kpiBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('5 elements');

    // Render live values through FreeFlowCanvasRenderer
    await act(async () => {
      root.render(
        <FreeFlowCanvasRenderer
          view={starter}
          recordTitle="Forklift #9"
          recordData={{ asset_code: 'AST-0009', purchase_cost: 420000 }}
        />
      );
    });

    expect(container.textContent).toContain('Forklift #9');
    expect(container.textContent).toContain('AST-0009');
    expect(container.textContent).toContain('420000');
  });

  it('3. Migrates legacy row/slot arrays cleanly to 2D canvas coordinates', () => {
    const fields = [{ id: 'f-10', api_name: 'site_name', label: 'Site Name', field_type: 'SINGLE_LINE' }];
    const migrated = migrateLegacyRowsToCanvasView(
      [
        {
          id: 'row-legacy',
          title: 'Row 1',
          slots: [
            { id: 's-1', widget: 'FIELD', fieldId: 'f-10', fieldLabel: 'Site Name', fieldType: 'SINGLE_LINE', widthPercent: 50 },
          ],
        },
      ],
      fields,
      'Sites'
    );
    expect(migrated.items).toHaveLength(1);
    expect(migrated.items[0].x).toBe(24);
    expect(migrated.items[0].y).toBe(24);
    expect(migrated.items[0].width).toBeGreaterThanOrEqual(144);
    expect(migrated.items[0].fieldApiName).toBe('site_name');
  });
});
