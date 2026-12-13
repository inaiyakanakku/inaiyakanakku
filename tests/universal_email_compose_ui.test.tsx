// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { UniversalEmailCompose, UniversalEmailComposerHost } from '../src/components/common/UniversalEmailCompose';
import { openEmailCompose, EMAIL_SENT_EVENT } from '../src/lib/emailCompose';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function makeJsonResponse(data: unknown, ok = true) {
  return Promise.resolve({
    ok,
    status: ok ? 200 : 400,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
  });
}

async function flushMicrotasks() {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

describe('UniversalEmailCompose & UniversalEmailComposerHost UI', () => {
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
    vi.restoreAllMocks();
  });

  const sampleContext = {
    moduleApiName: 'invoices',
    sourceType: 'INVOICE',
    recordLabel: 'INV-1001 · Acme Textiles',
    recipientEmail: 'billing@acmetextiles.in',
    recipientName: 'Acme Textiles',
    customerId: 'cust-1',
    senderAccounts: [
      {
        email: 'hello@company.com',
        name: 'Business Team',
        label: 'Business Team • hello@company.com',
        isDefault: true,
      },
    ],
    templates: [
      {
        id: 'tpl-1',
        source: 'communication_templates',
        templateKey: 'INVOICE_FOLLOW_UP',
        name: 'Invoice Follow-up',
        subject: 'Friendly Reminder: Invoice ${Invoice.invoice_number} – Payment Due',
        bodyHtml: '<p>Dear ${Customer.customer_name},</p><p>Total ${Invoice.total_amount}</p>',
        moduleApiName: 'invoices',
      },
    ],
    mergeFieldGroups: [
      {
        group: 'Invoice Fields',
        tokens: [
          { token: '${Invoice.invoice_number}', label: 'Invoice Number' },
          { token: '${Invoice.payment_url}', label: 'Invoice Portal Payment Link' },
        ],
      },
    ],
    signatures: [{ id: 'sig-1', title: 'Founder', signer_name: 'Kanakku Team' }],
    customModules: [],
    recipientSuggestions: ['billing@acmetextiles.in', 'cfo@acmetextiles.in'],
    resolvedValues: {
      'invoice.invoice_number': 'INV-1001',
      'invoice.payment_url': 'https://app.inaiyakanakku.com/portal/invoice/tok-1',
      'customer.customer_name': 'Acme Textiles',
    },
  };

  it('1. Renders light-theme compose dialog via UniversalEmailComposerHost, keeps CC/BCC collapsed initially, and loads context cleanly', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/compose/context')) return makeJsonResponse({ data: sampleContext });
      if (url.includes('/drafts')) return makeJsonResponse({ data: [] });
      return makeJsonResponse({ data: {} });
    });
    vi.stubGlobal('fetch', fetchSpy);

    await act(async () => {
      root.render(<UniversalEmailComposerHost token="tok-1" companyId="comp-1" />);
    });
    expect(container.querySelector('[aria-label="New Email"]')).toBeNull();

    await act(async () => {
      openEmailCompose({
        entrySource: 'record',
        moduleApiName: 'invoices',
        sourceType: 'INVOICE',
        sourceId: 'inv-1',
      });
      await flushMicrotasks();
    });

    const dialog = document.body.querySelector('[aria-label="New Email"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.className).toContain('bg-white');
    expect(dialog?.textContent).toContain('New Email');
    expect(dialog?.textContent).toContain('Use template');
    expect(dialog?.textContent).toContain('Attach file');
    expect(dialog?.textContent).toContain('Insert Field');
    expect(dialog?.textContent).toContain('Preview');
    expect(dialog?.textContent).toContain('Save draft');
    expect(dialog?.textContent).toContain('Send');

    // CC & BCC should be collapsed by default
    expect(document.body.querySelector('[aria-label="Hide CC"]')).toBeNull();
    expect(document.body.querySelector('[aria-label="Hide BCC"]')).toBeNull();

    // Expand CC toggle
    const ccBtn = Array.from(dialog?.querySelectorAll('button') || []).find(
      (b) => b.textContent?.trim() === 'CC'
    );
    expect(ccBtn).toBeTruthy();
    await act(async () => {
      ccBtn?.click();
      await flushMicrotasks();
    });
    expect(document.body.querySelector('[aria-label="Hide CC"]')).not.toBeNull();
  });

  it('2. Confirms before replacing existing content when switching templates, warns on unresolved tokens, and sends email', async () => {
    const sentEvents: unknown[] = [];
    window.addEventListener(EMAIL_SENT_EVENT, (ev: Event) => {
      sentEvents.push((ev as CustomEvent).detail);
    });

    const fetchSpy = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/compose/context')) return makeJsonResponse({ data: sampleContext });
      if (url.includes('/drafts')) return makeJsonResponse({ data: [], id: 'draft-1' });
      if (url.includes('/compose/resolve-template')) {
        return makeJsonResponse({
          data: {
            subject: 'Friendly Reminder: Invoice INV-1001 – Payment Due',
            bodyHtml: '<p>Dear Acme Textiles,</p><p>Missing ${Customer.missing_tax_id}</p>',
            bodyText: 'Dear Acme Textiles, Missing ${Customer.missing_tax_id}',
            unresolvedTokens: ['${Customer.missing_tax_id}'],
          },
        });
      }
      if (url.includes('/communications/send') && init?.method === 'POST') {
        return makeJsonResponse({
          data: { id: 'disp-1', dispatch_number: 'MSG-20261214-0001', status: 'DELIVERED' },
          emailSent: true,
        });
      }
      return makeJsonResponse({ data: {} });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <UniversalEmailCompose
          open
          token="tok-1"
          companyId="comp-1"
          options={{
            entrySource: 'record',
            moduleApiName: 'invoices',
            sourceType: 'INVOICE',
            sourceId: 'inv-1',
            defaultSubject: 'Already typed subject',
          }}
          onClose={onClose}
        />
      );
      await flushMicrotasks();
    });

    // Trigger "Use template" picker & click Invoice Follow-up -> should prompt replace confirmation
    const useTemplateBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Use template')
    );
    await act(async () => {
      useTemplateBtn?.click();
      await flushMicrotasks();
    });

    const tplItemBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Invoice Follow-up')
    );
    await act(async () => {
      tplItemBtn?.click();
      await flushMicrotasks();
    });

    expect(document.body.textContent).toContain('Replace current email content?');

    const replaceBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Replace Content'
    );
    await act(async () => {
      replaceBtn?.click();
      await flushMicrotasks();
    });

    // Unresolved token banner should be visible
    expect(document.body.textContent).toContain('${Customer.missing_tax_id}');

    // Click Send -> should warn about unresolved placeholders -> click Send Anyway
    const sendBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Send'
    );
    await act(async () => {
      sendBtn?.click();
      await flushMicrotasks();
    });
    expect(document.body.textContent).toContain('Unresolved placeholders detected');

    const sendAnywayBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Send Anyway'
    );
    await act(async () => {
      sendAnywayBtn?.click();
      await flushMicrotasks();
    });

    const sendCalls = fetchSpy.mock.calls.filter(([u]) => String(u).includes('/communications/send'));
    expect(sendCalls.length).toBe(1);
    const bodySent = JSON.parse(String(sendCalls[0][1]?.body));
    expect(bodySent.to).toContain('billing@acmetextiles.in');
    expect(bodySent.subject).toBe('Friendly Reminder: Invoice INV-1001 – Payment Due');
    expect(sentEvents.length).toBe(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
