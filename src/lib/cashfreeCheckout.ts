import type { CashfreeCheckoutResult, CashfreeInstance } from '@cashfreepayments/cashfree-js';

const instanceByMode: Partial<Record<'sandbox' | 'production', Promise<CashfreeInstance | null>>> = {};

export async function getCashfreeInstance(mode: 'sandbox' | 'production' = 'sandbox'): Promise<CashfreeInstance> {
  if (!instanceByMode[mode]) {
    instanceByMode[mode] = (async () => {
      const { load } = await import('@cashfreepayments/cashfree-js');
      return load({ mode });
    })();
  }
  const instance = await instanceByMode[mode];
  if (!instance) {
    delete instanceByMode[mode];
    throw new Error('Cashfree Checkout SDK failed to initialize in this browser.');
  }
  return instance;
}

export async function openCashfreeCheckout({
  paymentSessionId,
  mode = 'sandbox',
  redirectTarget = '_modal',
}: {
  paymentSessionId: string;
  mode?: 'sandbox' | 'production';
  redirectTarget?: '_modal' | '_self' | '_top' | '_blank';
}): Promise<CashfreeCheckoutResult> {
  const cashfree = await getCashfreeInstance(mode);
  return cashfree.checkout({
    paymentSessionId,
    redirectTarget,
  });
}

export function consumeCashfreeReturnOrderId(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const orderId = params.get('order_id');
  if (!orderId) return null;
  params.delete('order_id');
  params.delete('order_token');
  const qs = params.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
  window.history.replaceState(window.history.state, '', nextUrl);
  return orderId.trim() || null;
}
