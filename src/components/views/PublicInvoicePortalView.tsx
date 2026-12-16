import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  QrCode,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getCurrencySymbol } from '@/lib/utils';
import { getPortalInvoiceTokenFromLocation } from '@/lib/publicRoutes';
import { consumeCashfreeReturnOrderId, openCashfreeCheckout } from '@/lib/cashfreeCheckout';

export { getPortalInvoiceTokenFromLocation };

interface PortalPayload {
  invoice: {
    id: string;
    invoiceNumber: string;
    status: string;
    issueDate: string;
    dueDate: string | null;
    placeOfSupply: string | null;
    subtotal: number;
    taxTotal: number;
    grandTotal: number;
    amountPaid: number;
    balanceDue: number;
    notes: string;
    currency: string;
  };
  company: {
    displayName: string;
    legalName: string;
    gstin: string | null;
    address: string;
    contactEmail: string | null;
    contactPhone: string | null;
    logoUrl: string | null;
  };
  customer: {
    name: string;
    email: string | null;
    phone: string | null;
    gstin: string | null;
    billingAddress: string | null;
  };
  items: Array<{
    productName: string;
    description?: string | null;
    hsnCode?: string | null;
    quantity: number;
    uom: string;
    unitPrice: number;
    taxRate: number;
    taxAmount: number;
    lineTotal: number;
  }>;
  payment: {
    amountDue: number;
    upiId: string | null;
    upiUri: string | null;
    qrDataUrl: string | null;
    bankName: string | null;
    accountHolder: string | null;
    accountNumberMasked: string | null;
    ifsc: string | null;
    branch: string | null;
    cashfree?: {
      enabled: boolean;
      mode: 'sandbox' | 'production';
    };
  };
  portal: {
    token: string;
    allowPaymentClaim: boolean;
    expiresAt: string | null;
    viewCount: number;
    paymentClaimedAt: string | null;
    claimedUtr: string | null;
    claimedAmount: number | null;
    claimedMethod: string | null;
    claimedNote: string | null;
  };
}

interface PublicInvoicePortalViewProps {
  token: string;
}

function formatMoney(amount: number, currency = 'INR'): string {
  const sym = getCurrencySymbol(currency || 'INR');
  return `${sym}${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(raw: string | null | undefined): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const PublicInvoicePortalView: React.FC<PublicInvoicePortalViewProps> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PortalPayload | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [claimOpen, setClaimOpen] = useState(false);
  const [utrReference, setUtrReference] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [claimNote, setClaimNote] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [cashfreeBusy, setCashfreeBusy] = useState(false);
  const [cashfreeMessage, setCashfreeMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const verifyCashfreePortalOrder = async (orderId: string) => {
    const res = await fetch(`/api/v1/public/portal/invoice/${encodeURIComponent(token)}/cashfree-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error?.message || 'Unable to verify Cashfree payment.');
    }
    if (body?.data?.portal) {
      setData(body.data.portal);
    }
    if (body?.data?.paid) {
      setCashfreeMessage({ text: 'Payment verified and recorded against this invoice.' });
    } else {
      setCashfreeMessage({
        text: `Payment status: ${body?.data?.status || 'PENDING'}. Please retry if checkout was interrupted.`,
        isError: true,
      });
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const returnOrderId = consumeCashfreeReturnOrderId();

    fetch(`/api/v1/public/portal/invoice/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body?.error?.message || 'Invoice link could not be loaded.');
        }
        return body as PortalPayload;
      })
      .then(async (payload) => {
        if (cancelled) return;
        setData(payload);
        setAmountPaid(String(payload.invoice.balanceDue || payload.invoice.grandTotal || ''));
        setLoading(false);
        if (returnOrderId && returnOrderId.startsWith('CFINV-')) {
          setCashfreeBusy(true);
          try {
            await verifyCashfreePortalOrder(returnOrderId);
          } catch (err: any) {
            if (!cancelled) {
              setCashfreeMessage({ text: err?.message || 'Unable to verify Cashfree payment.', isError: true });
            }
          } finally {
            if (!cancelled) setCashfreeBusy(false);
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'This invoice link is unavailable or expired.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handlePayWithCashfree = async () => {
    if (!data) return;
    setCashfreeBusy(true);
    setCashfreeMessage(null);
    try {
      const orderRes = await fetch(`/api/v1/public/portal/invoice/${encodeURIComponent(token)}/cashfree-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: data.invoice.balanceDue }),
      });
      const orderJson = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok) {
        throw new Error(orderJson?.error?.message || 'Unable to start Cashfree payment.');
      }
      const checkoutResult = await openCashfreeCheckout({
        paymentSessionId: orderJson.data.paymentSessionId,
        mode: orderJson.data.mode || data.payment.cashfree?.mode || 'sandbox',
        redirectTarget: '_modal',
      });
      if (checkoutResult.error) {
        setCashfreeMessage({ text: 'Payment was not completed. You can retry anytime.' });
        return;
      }
      if (checkoutResult.redirect) {
        return;
      }
      if (checkoutResult.paymentDetails) {
        await verifyCashfreePortalOrder(orderJson.data.orderId);
      }
    } catch (err: any) {
      setCashfreeMessage({ text: err?.message || 'Unable to process Cashfree payment.', isError: true });
    } finally {
      setCashfreeBusy(false);
    }
  };

  const handleCopyUpi = () => {
    if (!data?.payment?.upiId || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(data.payment.upiId).then(() => {
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    }).catch(() => {});
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSubmittingClaim(true);
    setClaimError(null);
    try {
      const res = await fetch(`/api/v1/public/portal/invoice/${encodeURIComponent(token)}/claim-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utrReference: utrReference.trim(),
          amountPaid: Number(amountPaid || data.invoice.balanceDue),
          paymentMethod,
          note: claimNote.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.error?.message || 'Unable to submit payment reference.');
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              portal: {
                ...prev.portal,
                paymentClaimedAt: body.paymentClaimedAt || new Date().toISOString(),
                claimedUtr: body.claimedUtr || utrReference.trim(),
                claimedAmount: body.claimedAmount ?? Number(amountPaid),
                claimedMethod: body.claimedMethod || paymentMethod,
                claimedNote: body.claimedNote ?? (claimNote.trim() || null),
              },
            }
          : prev
      );
      setClaimOpen(false);
    } catch (err: any) {
      setClaimError(err?.message || 'Unable to submit payment reference.');
    } finally {
      setSubmittingClaim(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 rounded-full border-2 border-teal-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-500">Loading invoice...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 p-6 text-center space-y-3 shadow-sm">
          <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
          <h1 className="text-lg font-semibold text-slate-900">Invoice Link Unavailable</h1>
          <p className="text-sm text-slate-600">{error || 'This invoice link may have expired or been removed.'}</p>
        </div>
      </div>
    );
  }

  const { invoice, company, customer, items, payment, portal } = data;
  const currency = invoice.currency || 'INR';
  const isPaid = invoice.balanceDue <= 0 || String(invoice.status).toUpperCase() === 'PAID';
  const pdfUrl = `/api/v1/public/portal/invoice/${encodeURIComponent(token)}/pdf`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Header Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            {company.logoUrl ? (
              <img
                src={company.logoUrl}
                alt={company.displayName}
                className="h-11 w-11 rounded-lg object-contain border border-slate-200 bg-white p-1 shrink-0"
              />
            ) : (
              <div className="h-11 w-11 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                <FileText className="h-5 w-5" />
              </div>
            )}
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">{company.displayName}</h1>
              {company.gstin && (
                <p className="text-xs text-slate-500">GSTIN: {company.gstin}</p>
              )}
              {company.address && (
                <p className="text-xs text-slate-500 mt-0.5">{company.address}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                isPaid
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {isPaid ? 'Paid' : invoice.status}
            </span>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </a>
          </div>
        </div>

        {/* Invoice & Customer Summary */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">Billed To</p>
              <p className="text-sm font-semibold text-slate-900">{customer.name}</p>
              {customer.gstin && <p className="text-xs text-slate-500">GSTIN: {customer.gstin}</p>}
              {customer.billingAddress && (
                <p className="text-xs text-slate-500 max-w-sm">{customer.billingAddress}</p>
              )}
            </div>

            <div className="sm:text-right space-y-1 text-xs text-slate-600">
              <p>
                <span className="text-slate-400">Invoice #</span>{' '}
                <span className="font-semibold text-slate-900 text-sm">{invoice.invoiceNumber}</span>
              </p>
              <p>Issued: {formatDate(invoice.issueDate)}</p>
              {invoice.dueDate && <p>Due: {formatDate(invoice.dueDate)}</p>}
              <p className="pt-1 text-sm font-bold text-slate-900">
                {isPaid ? 'Total Paid: ' : 'Balance Due: '}
                {formatMoney(isPaid ? invoice.grandTotal : invoice.balanceDue, currency)}
              </p>
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-xs">
                  <th className="py-2 pr-3 font-medium">Item</th>
                  <th className="py-2 px-2 text-right font-medium">Qty</th>
                  <th className="py-2 px-2 text-right font-medium">Rate</th>
                  <th className="py-2 px-2 text-right font-medium">Tax</th>
                  <th className="py-2 pl-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900">{item.productName}</p>
                      {(item.description || item.hsnCode) && (
                        <p className="text-xs text-slate-500">
                          {item.hsnCode ? `HSN ${item.hsnCode}` : ''}
                          {item.hsnCode && item.description ? ' · ' : ''}
                          {item.description || ''}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap text-slate-600">
                      {item.quantity} {item.uom}
                    </td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap text-slate-600">
                      {formatMoney(item.unitPrice, currency)}
                    </td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap text-slate-600">
                      {item.taxRate ? `${item.taxRate}%` : '—'}
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap font-medium text-slate-900">
                      {formatMoney(item.lineTotal, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex justify-end border-t border-slate-100 pt-4">
            <div className="w-full max-w-xs space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatMoney(invoice.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span>{formatMoney(invoice.taxTotal, currency)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1.5">
                <span>Grand Total</span>
                <span>{formatMoney(invoice.grandTotal, currency)}</span>
              </div>
              {invoice.amountPaid > 0 && !isPaid && (
                <div className="flex justify-between text-emerald-700">
                  <span>Paid</span>
                  <span>-{formatMoney(invoice.amountPaid, currency)}</span>
                </div>
              )}
              {!isPaid && (
                <div className="flex justify-between font-bold text-teal-700 text-sm sm:text-base pt-0.5">
                  <span>Balance Due</span>
                  <span>{formatMoney(invoice.balanceDue, currency)}</span>
                </div>
              )}
            </div>
          </div>

          {invoice.notes && (
            <div className="text-xs text-slate-500 bg-slate-50 rounded-lg p-3">
              {invoice.notes}
            </div>
          )}
        </div>

        {/* Payment & Settlement Card */}
        {isPaid ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex items-center gap-3 text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold">This invoice is paid in full.</p>
              <p className="text-xs text-emerald-700">You can download your PDF copy anytime using the button above.</p>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-slate-900">Pay Online</h2>
                <p className="text-xs text-slate-500">
                  Scan with any UPI app or transfer to the bank details below.
                </p>
              </div>
              <span className="text-sm font-bold text-slate-900">
                {formatMoney(invoice.balanceDue, currency)}
              </span>
            </div>

            {payment.cashfree?.enabled && (
              <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <CreditCard className="h-4 w-4 text-teal-700 shrink-0" />
                    Pay Instantly via Cashfree (UPI, Cards, Netbanking)
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Automatic payment confirmation without needing to enter a UTR manually.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={cashfreeBusy}
                  onClick={handlePayWithCashfree}
                  className="bg-teal-700 hover:bg-teal-800 text-white shrink-0 gap-1.5 cursor-pointer"
                >
                  {cashfreeBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-3.5 w-3.5" />
                      Pay {formatMoney(invoice.balanceDue, currency)}
                    </>
                  )}
                </Button>
              </div>
            )}

            {cashfreeMessage && (
              <div
                role="status"
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  cashfreeMessage.isError
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {cashfreeMessage.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
              {(payment.qrDataUrl || payment.upiId) && (
                <div className="flex items-center gap-4 bg-slate-50 rounded-lg border border-slate-200 p-4">
                  {payment.qrDataUrl ? (
                    <img
                      src={payment.qrDataUrl}
                      alt="UPI Payment QR"
                      className="h-28 w-28 rounded-md bg-white border border-slate-200 p-1 shrink-0"
                    />
                  ) : (
                    <div className="h-24 w-24 rounded-md bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                      <QrCode className="h-10 w-10" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-2">
                    {payment.upiId && (
                      <div className="space-y-1">
                        <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">UPI ID</p>
                        <div className="flex items-center gap-1.5">
                          <code className="text-xs font-medium text-slate-800 truncate">{payment.upiId}</code>
                          <button
                            type="button"
                            onClick={handleCopyUpi}
                            className="p-1 rounded hover:bg-slate-200 text-slate-500"
                            title="Copy UPI ID"
                          >
                            {copiedUpi ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                    )}
                    {payment.upiUri && (
                      <a
                        href={payment.upiUri}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Pay via UPI App
                      </a>
                    )}
                  </div>
                </div>
              )}

              {(payment.bankName || payment.accountNumberMasked || payment.ifsc) && (
                <div className="bg-slate-50 rounded-lg border border-slate-200 p-4 space-y-1.5 text-xs">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium mb-1">Bank Transfer</p>
                  {payment.accountHolder && (
                    <p><span className="text-slate-500">Account Name:</span> <span className="font-medium text-slate-900">{payment.accountHolder}</span></p>
                  )}
                  {payment.bankName && (
                    <p><span className="text-slate-500">Bank:</span> <span className="font-medium text-slate-900">{payment.bankName}</span></p>
                  )}
                  {payment.accountNumberMasked && (
                    <p><span className="text-slate-500">Account:</span> <span className="font-medium text-slate-900">{payment.accountNumberMasked}</span></p>
                  )}
                  {payment.ifsc && (
                    <p><span className="text-slate-500">IFSC:</span> <span className="font-medium text-slate-900">{payment.ifsc}</span></p>
                  )}
                </div>
              )}
            </div>

            {portal.allowPaymentClaim && (
              <div className="border-t border-slate-100 pt-4">
                {portal.paymentClaimedAt && !claimOpen ? (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 text-xs text-emerald-900">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>
                        Payment reference submitted: <strong>{portal.claimedUtr}</strong> ({portal.claimedMethod || 'UPI'},{' '}
                        {formatMoney(portal.claimedAmount ?? invoice.balanceDue, currency)}). Seller notified.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUtrReference(portal.claimedUtr || '');
                        setClaimOpen(true);
                      }}
                      className="text-emerald-700 font-medium underline self-start sm:self-auto"
                    >
                      Update reference
                    </button>
                  </div>
                ) : !claimOpen ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setClaimOpen(true)}
                  >
                    I&apos;ve Paid — Submit UTR / Reference
                  </Button>
                ) : (
                  <form onSubmit={handleClaimSubmit} className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-800">Confirm Payment Reference</p>
                      <button
                        type="button"
                        onClick={() => setClaimOpen(false)}
                        className="text-xs text-slate-500 hover:text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">UTR / Reference *</label>
                        <Input
                          placeholder="e.g. 412345678901"
                          value={utrReference}
                          onChange={(e) => setUtrReference(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Amount Paid</label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={amountPaid}
                          onChange={(e) => setAmountPaid(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                        >
                          <option value="UPI">UPI</option>
                          <option value="NEFT">NEFT / IMPS</option>
                          <option value="BANK_TRANSFER">Bank Transfer</option>
                          <option value="CARD">Card</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Note (optional)</label>
                      <Input
                        placeholder="Paid via GPay / PhonePe"
                        value={claimNote}
                        onChange={(e) => setClaimNote(e.target.value)}
                      />
                    </div>
                    {claimError && <p className="text-xs text-rose-600">{claimError}</p>}
                    <div className="flex justify-end">
                      <Button type="submit" size="sm" variant="save" loading={submittingClaim}>
                        Submit Confirmation
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 pt-2">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Secure invoice portal · Powered by Inaiya Kanakku</span>
        </div>
      </div>
    </div>
  );
};
