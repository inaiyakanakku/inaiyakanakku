// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getPublicLegalPageFromLocation } from '../src/lib/publicRoutes';
import { PublicLegalView } from '../src/components/views/PublicLegalView';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('Public Contact Us Page & Routing', () => {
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
    window.history.replaceState(null, '', '/');
    vi.restoreAllMocks();
  });

  it('resolves /contact, /contact-us, #/contact, and #/contact-us to contact page', () => {
    window.history.replaceState(null, '', '/contact');
    expect(getPublicLegalPageFromLocation()).toBe('contact');

    window.history.replaceState(null, '', '/contact-us');
    expect(getPublicLegalPageFromLocation()).toBe('contact');

    window.history.replaceState(null, '', '/#/contact');
    expect(getPublicLegalPageFromLocation()).toBe('contact');

    window.history.replaceState(null, '', '/#/contact-us');
    expect(getPublicLegalPageFromLocation()).toBe('contact');
  });

  it('renders AK Millet Snacks contact details and semantic landmarks cleanly', async () => {
    const onNavigatePage = vi.fn();

    await act(async () => {
      root.render(
        <PublicLegalView
          page="contact"
          logoSrc="/logo.png"
          token={null}
          user={null}
          onNavigatePage={onNavigatePage}
          onAccountDeleted={() => {}}
        />
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('AK Millet Snacks');
    expect(text).toContain('33BYVPA5417R1ZT');
    expect(text).toContain('No : 2, Mailai Ramamurthy street, Vembuli Nagar, Sembakkam, Chengalpattu - 600073');
    expect(text).toContain('inaiyakanakku@gmail.com');
    expect(text).toContain('8939308053');
    expect(text).toContain('Monday – Saturday: 9:30 AM – 6:30 PM IST');

    const mainEls = container.querySelectorAll('main');
    expect(mainEls).toHaveLength(1);
    const h1Els = container.querySelectorAll('h1');
    expect(h1Els).toHaveLength(1);

    const mailLink = container.querySelector('a[href="mailto:inaiyakanakku@gmail.com"]');
    expect(mailLink).not.toBeNull();
    const telLink = container.querySelector('a[href="tel:8939308053"]');
    expect(telLink).not.toBeNull();
  });
});
