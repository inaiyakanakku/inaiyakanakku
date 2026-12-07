import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard } from 'lucide-react';
import { apiRequest, extractArray } from '../../shared/api';
import { ExtensionCompany } from '../../shared/storage';
import { formatMoney, formatShortDate } from '../../shared/themes';

const PAYMENT_METHODS = ['UPI', 'BANK_TRANSFER', 'CASH', 'CARD', 'CHEQUE'] as const;

interface PaymentTabProps {
  company: ExtensionCompany;
  refreshSignal: number;
  prefillInvoice?: any | null;
  onConsumePrefill?: () => void;
  onDataChanged: () => void;
}

export function PaymentTab({
  company,
  refreshSignal,
  prefillInvoice,
  onConsumePrefill,
  onDataChanged,
}: PaymentTabProps) {
  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const [customers, setCustomers] = useState<any[]>([]);
  const [openInvoices, setOpenInvoices] = useState<any[]>([]);
  const [recentPayments, setRecentPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [customerId, setCustomerId] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [custRes, invRes, payRes] = await Promise.all([
        apiRequest('/customers?limit=200').catch(() => []),
        apiRequest('/invoices?limit=100').catch(() => []),
        apiRequest('/payments?limit=20').catch(() => []),
      ]);
      setCustomers(extractArray(custRes));
      const allInvoices = extractArray<any>(invRes);
      setOpenInvoices(allInvoices.filter((inv) => Number(inv.balance_due || 0) > 0));
      setRecentPayments(extractArray(payRes));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [company.id, refreshSignal, loadData]);

  useEffect(() => {
    if (prefillInvoice?.id) {
      setInvoiceId(String(prefillInvoice.id));
      if (prefillInvoice.customer_id) setCustomerId(String(prefillInvoice.customer_id));
      if (prefillInvoice.balance_due) setAmount(String(prefillInvoice.balance_due));
      onConsumePrefill?.();
    }
  }, [prefillInvoice, onConsumePrefill]);

  const customerOpenInvoices = useMemo(() => {
    if (!customerId) return openInvoices;
    return openInvoices.filter((inv) => String(inv.customer_id) === customerId);
  }, [openInvoices, customerId]);

  const handleInvoiceChange = (nextInvId: string) => {
    setInvoiceId(nextInvId);
    const inv = openInvoices.find((i) => String(i.id) === nextInvId);
    if (inv) {
      if (inv.customer_id) setCustomerId(String(inv.customer_id));
      setAmount(String(inv.balance_due || ''));
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cust = customers.find((c) => String(c.id) === customerId);
    const inv = openInvoices.find((i) => String(i.id) === invoiceId);
    const resolvedName = String(
      cust?.display_name || cust?.legal_name || cust?.name || inv?.customer_name || ''
    ).trim();

    if (!resolvedName) {
      setError('Please select a customer.');
      return;
    }

    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setError('Enter a valid positive payment amount.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId: cust?.id || inv?.customer_id || undefined,
          customerName: resolvedName,
          amount: amtNum,
          paymentMethod,
          referenceNumber: referenceNumber.trim() || undefined,
          notes: notes.trim() || undefined,
          ...(inv
            ? {
                allocations: [
                  {
                    invoiceId: inv.id,
                    invoiceNumber: inv.invoice_number,
                    amount: Math.min(amtNum, Number(inv.balance_due || amtNum)),
                  },
                ],
              }
            : {}),
        }),
      });
      setSuccessMsg(`Recorded ${formatMoney(amtNum, currency)} from ${resolvedName}.`);
      setAmount('');
      setInvoiceId('');
      setReferenceNumber('');
      setNotes('');
      await loadData();
      onDataChanged();
      chrome.runtime?.sendMessage?.({
        type: 'NOTIFY',
        title: 'Payment Recorded',
        message: `${formatMoney(amtNum, currency)} received from ${resolvedName}`,
      }).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel-scroll">
      {error && <div className="banner banner-error">{error}</div>}
      {successMsg && (
        <div className="banner banner-success">
          <span>
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {successMsg}
          </span>
        </div>
      )}

      <form className="card" onSubmit={handleRecordPayment}>
        <div className="card-title">Record Customer Payment</div>

        <div className="field">
          <label className="field-label" htmlFor="pay-customer">
            Customer
          </label>
          <select
            id="pay-customer"
            className="select"
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setInvoiceId('');
            }}
          >
            <option value="">Select customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.display_name || c.legal_name || c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="pay-invoice">
            Link Open Invoice (Optional)
          </label>
          <select
            id="pay-invoice"
            className="select"
            value={invoiceId}
            onChange={(e) => handleInvoiceChange(e.target.value)}
          >
            <option value="">Advance / On-Account Payment</option>
            {customerOpenInvoices.map((inv) => (
              <option key={inv.id} value={String(inv.id)}>
                {inv.invoice_number} · Due {formatMoney(inv.balance_due, currency)}
              </option>
            ))}
          </select>
        </div>

        <div className="row-2">
          <div className="field">
            <label className="field-label" htmlFor="pay-amount">
              Amount ({currency.trim()})
            </label>
            <input
              id="pay-amount"
              className="input"
              type="number"
              min="0.01"
              step="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pay-method">
              Method
            </label>
            <select
              id="pay-method"
              className="select"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="row-2">
          <div className="field">
            <label className="field-label" htmlFor="pay-ref">
              UTR / Ref #
            </label>
            <input
              id="pay-ref"
              className="input"
              placeholder="Optional"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pay-notes">
              Notes
            </label>
            <input
              id="pay-notes"
              className="input"
              placeholder="Optional"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          <CreditCard size={14} /> {saving ? 'Recording…' : 'Save Payment'}
        </button>
      </form>

      <div className="card">
        <div className="card-title">Recent Payments</div>
        {loading ? (
          <div className="item-sub">Loading recent payments…</div>
        ) : recentPayments.length === 0 ? (
          <div className="item-sub">No payments recorded yet.</div>
        ) : (
          recentPayments.slice(0, 12).map((p) => (
            <div key={p.id} className="list-item">
              <div className="list-item-head">
                <div>
                  <div className="item-title">{p.customer_name || 'Customer'}</div>
                  <div className="item-sub">
                    {p.payment_number || 'Receipt'} · {formatShortDate(p.payment_date || p.created_at)}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{formatMoney(p.amount, currency)}</strong>
                  <div className="item-sub">{String(p.payment_method || '').replace('_', ' ')}</div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
