import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer, DrawerContent, DrawerFooter } from '@/components/ui/drawer';
import { InlineError } from '@/components/ui/inline-error';
import { QuickEditField } from '@/components/common/QuickEditField';
import { RecordFieldRow } from '@/components/common/RecordFieldRow';
import { notifyError, notifySuccess } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { quickEditRecord } from '@/lib/quickEditApi';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

export interface PurchaseBillItem {
  id?: string;
  productId?: string;
  product_id?: string | null;
  productName?: string;
  product_name?: string;
  hsnSac?: string;
  hsn_sac?: string | null;
  quantity: number | string;
  unit?: string;
  unitPrice?: number | string;
  unit_price?: number | string;
  discountPercent?: number | string;
  discount_percent?: number | string;
  taxRate?: number | string;
  tax_rate?: number | string;
  line_total?: number | string;
}

export interface PurchaseBill {
  id: string;
  bill_number: string;
  vendor_id?: string | null;
  vendor_name: string;
  vendor_gstin?: string | null;
  vendor_invoice_number?: string | null;
  bill_date: string;
  due_date?: string | null;
  place_of_supply?: string | null;
  subtotal: number | string;
  tax_amount: number | string;
  cgst_amount: number | string;
  sgst_amount: number | string;
  igst_amount: number | string;
  total_amount: number | string;
  amount_paid: number | string;
  balance_due: number | string;
  is_itc_eligible: boolean;
  reverse_charge: boolean;
  status: 'DRAFT' | 'OPEN' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';
  attachment_url?: string | null;
  notes?: string | null;
  items?: PurchaseBillItem[];
}

export interface PurchaseBillSummary {
  total_bills: number;
  total_billed: number;
  total_payable: number;
  total_eligible_itc: number;
  overdue_count: number;
}

interface VendorOption {
  id: string;
  display_name: string;
  gstin?: string | null;
  state_code?: string | null;
}

interface ProductOption {
  id: string;
  name: string;
  hsn_sac?: string | null;
  unit?: string | null;
  cost_price?: number | string | null;
  unit_price?: number | string | null;
  tax_rate?: number | string | null;
}

interface AccountOption {
  id: string;
  account_name: string;
  account_code: string;
  account_type: string;
}

export interface PurchaseBillsPanelProps {
  token: string;
  companyId: string;
  vendorId?: string;
  vendorName?: string;
  compact?: boolean;
  onChanged?: () => void;
}

interface DraftLine {
  productId: string;
  productName: string;
  hsnSac: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
}

const emptyDraftLine = (): DraftLine => ({
  productId: '',
  productName: '',
  hsnSac: '',
  quantity: '1',
  unit: 'PCS',
  unitPrice: '0',
  discountPercent: '0',
  taxRate: '18',
});

const STATUS_BADGE_MAP: Record<string, string> = {
  DRAFT: 'bg-muted text-muted-foreground border-border',
  OPEN: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800',
  PARTIALLY_PAID: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  PAID: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
  OVERDUE: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800',
  CANCELLED: 'bg-muted text-muted-foreground border-border line-through',
};

function fmtMoney(v: number | string | null | undefined): string {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function PurchaseBillsPanel({
  token,
  companyId,
  vendorId,
  vendorName,
  compact = false,
  onChanged,
}: PurchaseBillsPanelProps) {
  useUserDateTimePreferences();
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  const [bills, setBills] = useState<PurchaseBill[]>([]);
  const [summary, setSummary] = useState<PurchaseBillSummary>({
    total_bills: 0,
    total_billed: 0,
    total_payable: 0,
    total_eligible_itc: 0,
    overdue_count: 0,
  });
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [errorMsg, setErrorMsg] = useState('');

  // Drawer / Modal state
  const [isCreating, setIsCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedBill, setSelectedBill] = useState<PurchaseBill | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [paymentBill, setPaymentBill] = useState<PurchaseBill | null>(null);

  // Create form state
  const todayStr = new Date().toISOString().split('T')[0];
  const [formVendorId, setFormVendorId] = useState(vendorId || '');
  const [formVendorName, setFormVendorName] = useState(vendorName || '');
  const [formVendorGstin, setFormVendorGstin] = useState('');
  const [formVendorInvNo, setFormVendorInvNo] = useState('');
  const [formBillDate, setFormBillDate] = useState(todayStr);
  const [formDueDate, setFormDueDate] = useState(todayStr);
  const [formIsItcEligible, setFormIsItcEligible] = useState(true);
  const [formReverseCharge, setFormReverseCharge] = useState(false);
  const [formNotes, setFormNotes] = useState('');
  const [formAttachmentUrl, setFormAttachmentUrl] = useState('');
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([emptyDraftLine()]);

  // Payment form state
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('BANK_TRANSFER');
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(todayStr);
  const [payRef, setPayRef] = useState('');
  const [paying, setPaying] = useState(false);

  const loadData = useCallback(async () => {
    if (!token || !companyId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (vendorId) params.set('vendorId', vendorId);
      const q = params.toString();

      const headers = { Authorization: `Bearer ${token}` };
      const [billsRes, vendorsRes, productsRes, accountsRes] = await Promise.all([
        fetch(`/api/v1/purchase-bills${q ? `?${q}` : ''}`, { headers }),
        vendorId ? Promise.resolve(null) : fetch('/api/v1/vendors?limit=200', { headers }),
        fetch('/api/v1/products?limit=1000', { headers }),
        fetch('/api/v1/accounts?ensureDefaults=true', { headers }),
      ]);

      const billsJson = await billsRes.json().catch(() => ({}));
      if (!billsRes.ok) {
        throw new Error(billsJson.error || 'Failed to load purchase bills.');
      }
      setBills(Array.isArray(billsJson.data) ? billsJson.data : []);
      if (billsJson.summary) {
        setSummary(billsJson.summary);
      }

      if (vendorsRes) {
        const vJson = await vendorsRes.json().catch(() => ({}));
        setVendors(Array.isArray(vJson.data) ? vJson.data : []);
      }
      const pJson = await productsRes.json().catch(() => ({}));
      setProducts(Array.isArray(pJson.data) ? pJson.data : []);

      const aJson = await accountsRes.json().catch(() => ({}));
      const acctList: AccountOption[] = Array.isArray(aJson.data) ? aJson.data : [];
      setAccounts(acctList);
      const defaultAsset = acctList.find((a) => a.account_type === 'ASSET');
      if (defaultAsset) {
        setPayAccountId((prev) => prev || defaultAsset.id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load purchase bills.');
    } finally {
      setLoading(false);
    }
  }, [token, companyId, vendorId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setFormVendorId(vendorId || '');
    setFormVendorName(vendorName || '');
  }, [vendorId, vendorName]);

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.bill_number?.toLowerCase().includes(q) ||
        b.vendor_name?.toLowerCase().includes(q) ||
        (b.vendor_invoice_number || '').toLowerCase().includes(q)
      );
    });
  }, [bills, search, statusFilter]);

  const draftTotals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const line of lines) {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const rate = Math.max(0, Number(line.unitPrice) || 0);
      const disc = Math.min(100, Math.max(0, Number(line.discountPercent) || 0));
      const gst = Math.max(0, Number(line.taxRate) || 0);
      const lineSub = qty * rate * (1 - disc / 100);
      const lineTax = (lineSub * gst) / 100;
      subtotal += lineSub;
      tax += lineTax;
    }
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      tax: Math.round(tax * 100) / 100,
      total: Math.round((subtotal + tax) * 100) / 100,
    };
  }, [lines]);

  const openBillDetail = async (bill: PurchaseBill) => {
    setSelectedBill(bill);
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/v1/purchase-bills/${bill.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        setSelectedBill(json.data);
      }
    } catch {
      // Keep summary fields if detail fails
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleVendorChange = (nextVendorId: string) => {
    setFormVendorId(nextVendorId);
    const v = vendors.find((item) => item.id === nextVendorId);
    if (v) {
      setFormVendorName(v.display_name);
      if (v.gstin) setFormVendorGstin(v.gstin);
    }
  };

  const handleProductPick = (idx: number, nextProductId: string) => {
    const prod = products.find((p) => p.id === nextProductId);
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        if (!prod) return { ...line, productId: '' };
        const price = Number(prod.cost_price ?? prod.unit_price ?? 0);
        return {
          ...line,
          productId: prod.id,
          productName: prod.name,
          hsnSac: prod.hsn_sac || '',
          unit: prod.unit || 'PCS',
          unitPrice: String(price),
          taxRate: String(prod.tax_rate ?? 18),
        };
      })
    );
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAttachment(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/v1/purchase-bills/attachments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Attachment upload failed.');
      setFormAttachmentUrl(json.data?.url || '');
      notifySuccess('Vendor bill attachment uploaded to R2.');
    } catch (err: any) {
      notifyError(err.message || 'Failed to upload attachment.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const resetCreateForm = () => {
    setFormVendorId(vendorId || '');
    setFormVendorName(vendorName || '');
    setFormVendorGstin('');
    setFormVendorInvNo('');
    setFormBillDate(todayStr);
    setFormDueDate(todayStr);
    setFormIsItcEligible(true);
    setFormReverseCharge(false);
    setFormNotes('');
    setFormAttachmentUrl('');
    setLines([emptyDraftLine()]);
  };

  const handleCreateBill = async (submitStatus: 'DRAFT' | 'OPEN') => {
    setErrorMsg('');
    if (!formVendorName.trim()) {
      setErrorMsg('Please select or enter a vendor name.');
      return;
    }
    const cleanItems = lines
      .filter((l) => l.productName.trim().length > 0 && Number(l.quantity) > 0)
      .map((l) => ({
        productId: l.productId || undefined,
        productName: l.productName.trim(),
        hsnSac: l.hsnSac.trim() || undefined,
        quantity: Number(l.quantity),
        unit: l.unit.trim() || 'PCS',
        unitPrice: Number(l.unitPrice) || 0,
        discountPercent: Number(l.discountPercent) || 0,
        taxRate: Number(l.taxRate) || 0,
      }));

    if (cleanItems.length === 0) {
      setErrorMsg('Add at least one line item with a name and positive quantity.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/purchase-bills', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          vendorId: formVendorId || undefined,
          vendorName: formVendorName.trim(),
          vendorGstin: formVendorGstin.trim() || undefined,
          vendorInvoiceNumber: formVendorInvNo.trim() || undefined,
          billDate: formBillDate,
          dueDate: formDueDate || formBillDate,
          status: submitStatus,
          isItcEligible: formIsItcEligible,
          reverseCharge: formReverseCharge,
          attachmentUrl: formAttachmentUrl || undefined,
          notes: formNotes.trim() || undefined,
          items: cleanItems,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to create purchase bill.');
      }
      notifySuccess(
        submitStatus === 'OPEN'
          ? 'Purchase bill posted with stock inward & GL journal.'
          : 'Purchase bill saved as draft.'
      );
      setIsCreating(false);
      resetCreateForm();
      await loadData();
      onChangedRef.current?.();
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to save purchase bill.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickPatch = async (billId: string, patch: Record<string, any>) => {
    const updated = await quickEditRecord<PurchaseBill>(
      `/api/v1/purchase-bills/${billId}`,
      token,
      companyId,
      patch
    );
    setSelectedBill((prev) => (prev && prev.id === billId ? { ...prev, ...updated } : prev));
    await loadData();
    notifySuccess('Purchase bill updated.');
    onChangedRef.current?.();
  };

  const handleDeleteBill = async (bill: PurchaseBill) => {
    const ok = await appConfirm({
      title: 'Move Purchase Bill to Recycle Bin?',
      message: `${bill.bill_number} (${bill.vendor_name}) will be moved to the Recycle Bin.`,
      confirmLabel: 'Move to Bin',
      destructive: true,
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/v1/purchase-bills/${bill.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to delete bill.');
      notifySuccess('Purchase bill moved to Recycle Bin.');
      if (selectedBill?.id === bill.id) setSelectedBill(null);
      await loadData();
      onChangedRef.current?.();
    } catch (err: any) {
      notifyError(err.message || 'Could not delete purchase bill.');
    }
  };

  const openPaymentModal = (bill: PurchaseBill) => {
    setPaymentBill(bill);
    setPayAmount(String(Number(bill.balance_due || bill.total_amount || 0).toFixed(2)));
    setPayDate(todayStr);
    setPayRef('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentBill) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notifyError('Enter a valid payment amount.');
      return;
    }

    setPaying(true);
    try {
      const res = await fetch('/api/v1/purchase-bills/vendor-payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          vendorId: paymentBill.vendor_id || undefined,
          vendorName: paymentBill.vendor_name,
          amount: amt,
          paymentMethod: payMethod,
          paymentAccountId: payAccountId || undefined,
          paymentDate: payDate,
          referenceNumber: payRef.trim() || undefined,
          allocations: [{ purchaseBillId: paymentBill.id, amount: amt }],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Vendor payment failed.');
      notifySuccess('Vendor payment recorded & Accounts Payable updated.');
      setPaymentBill(null);
      await loadData();
      if (selectedBill?.id === paymentBill.id) {
        openBillDetail(paymentBill);
      }
      onChangedRef.current?.();
    } catch (err: any) {
      notifyError(err.message || 'Failed to record vendor payment.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Header & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" />
            <h2 className={compact ? 'text-sm font-semibold text-foreground' : 'text-base font-bold text-foreground'}>
              Purchase Bills &amp; Payables
            </h2>
            <Badge tone="outline" className="text-[11px] font-mono">
              {summary.total_bills} bills
            </Badge>
          </div>
          {!compact && (
            <p className="text-xs text-muted-foreground mt-0.5">
              Multi-line vendor bills with automatic inward inventory sync, GSTR-2B ITC tracking, and double-entry GL posting.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={loadData}
            className="h-8 px-2.5 text-xs gap-1.5"
            title="Refresh purchase bills"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {!compact && <span>Refresh</span>}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              resetCreateForm();
              setIsCreating(true);
            }}
            className="btn-save h-8 text-xs font-semibold gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Purchase Bill</span>
          </Button>
        </div>
      </div>

      {errorMsg && <InlineError message={errorMsg} />}

      {/* Minimal Summary Row */}
      {!compact && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-card border border-border rounded-xl p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Total Billed</div>
            <div className="text-base font-bold text-foreground mt-0.5">{fmtMoney(summary.total_billed)}</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Balance Payable</div>
            <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5">
              {fmtMoney(summary.total_payable)}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Eligible Input ITC</div>
            <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {fmtMoney(summary.total_eligible_itc)}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Overdue Bills</div>
            <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">
              {summary.overdue_count}
            </div>
          </div>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-xs">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bill #, vendor or ref..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          {['ALL', 'DRAFT', 'OPEN', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Purchase Bills Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-2xs">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading purchase bills...</span>
          </div>
        ) : filteredBills.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <FileText className="h-7 w-7 text-muted-foreground/50 mx-auto" />
            <p className="text-xs font-medium text-muted-foreground">No purchase bills match this view.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-2.5 px-3">Bill #</th>
                  {!vendorId && <th className="py-2.5 px-3">Vendor</th>}
                  <th className="py-2.5 px-3">Vendor Inv #</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Due</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-right">Balance Due</th>
                  <th className="py-2.5 px-3">ITC</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredBills.map((bill) => (
                  <tr
                    key={bill.id}
                    onClick={() => openBillDetail(bill)}
                    className="hover:bg-accent/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-foreground">
                      {bill.bill_number}
                    </td>
                    {!vendorId && (
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-foreground">{bill.vendor_name}</div>
                        {bill.vendor_gstin && (
                          <div className="text-[10px] font-mono text-muted-foreground">{bill.vendor_gstin}</div>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 px-3 font-mono text-muted-foreground">
                      {bill.vendor_invoice_number || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                      {formatAppDate(bill.bill_date)}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                      {bill.due_date ? formatAppDate(bill.due_date) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-foreground whitespace-nowrap">
                      {fmtMoney(bill.total_amount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                      {fmtMoney(bill.balance_due)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          bill.is_itc_eligible
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {bill.is_itc_eligible ? 'Eligible' : 'Ineligible'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge
                        tone="outline"
                        className={`text-[10px] font-semibold ${STATUS_BADGE_MAP[bill.status] || ''}`}
                      >
                        {bill.status.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        {Number(bill.balance_due) > 0 && bill.status !== 'DRAFT' && bill.status !== 'CANCELLED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openPaymentModal(bill)}
                            className="h-7 px-2 text-[11px] gap-1 text-emerald-600 border-emerald-200 dark:border-emerald-800"
                          >
                            <CreditCard className="h-3 w-3" />
                            <span>Pay</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteBill(bill)}
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-600"
                          title="Delete purchase bill"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Purchase Bill Drawer */}
      <Drawer open={isCreating} onOpenChange={(open) => !open && setIsCreating(false)}>
        <DrawerContent
          title="New Purchase Bill"
          description="Post multi-line vendor purchases, inward stock quantities, and claimable GSTR-2B ITC."
          className="w-full max-w-3xl"
          bodyClassName="space-y-5"
        >
          {errorMsg && <InlineError message={errorMsg} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {!vendorId && vendors.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Select Vendor</label>
                <select
                  value={formVendorId}
                  onChange={(e) => handleVendorChange(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground"
                >
                  <option value="">-- Ad-hoc / Enter Vendor Name --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.display_name} {v.gstin ? `(${v.gstin})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Vendor Name *</label>
              <Input
                value={formVendorName}
                onChange={(e) => setFormVendorName(e.target.value)}
                placeholder="e.g. Bharat Hardware Suppliers"
                className="h-9 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Vendor GSTIN</label>
              <Input
                value={formVendorGstin}
                onChange={(e) => setFormVendorGstin(e.target.value.toUpperCase())}
                placeholder="33AABCU9603R1ZM"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Vendor Invoice #</label>
              <Input
                value={formVendorInvNo}
                onChange={(e) => setFormVendorInvNo(e.target.value)}
                placeholder="SUP-2026-0041"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Bill Date</label>
              <DatePicker value={formBillDate} onChange={setFormBillDate} size="sm" />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Due Date</label>
              <DatePicker value={formDueDate} onChange={setFormDueDate} size="sm" />
            </div>
          </div>

          {/* Compliance Toggles */}
          <div className="flex flex-wrap items-center gap-5 py-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={formIsItcEligible}
                onChange={(e) => setFormIsItcEligible(e.target.checked)}
                className="rounded border-border text-primary"
              />
              <span>Eligible for Input Tax Credit (GSTR-2B)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={formReverseCharge}
                onChange={(e) => setFormReverseCharge(e.target.checked)}
                className="rounded border-border text-primary"
              />
              <span>Reverse Charge (RCM)</span>
            </label>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">Line Items</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setLines((prev) => [...prev, emptyDraftLine()])}
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3 w-3" /> Add Item
              </Button>
            </div>

            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 p-2.5 rounded-xl border border-border bg-muted/20 items-end">
                  <div className="col-span-12 sm:col-span-4 space-y-1">
                    {products.length > 0 && (
                      <select
                        value={line.productId}
                        onChange={(e) => handleProductPick(idx, e.target.value)}
                        className="w-full h-8 rounded-md border border-border bg-card px-2 text-[11px]"
                      >
                        <option value="">-- Select Catalog Item --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <Input
                      value={line.productName}
                      onChange={(e) =>
                        setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, productName: e.target.value } : r)))
                      }
                      placeholder="Item description *"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="col-span-4 sm:col-span-2">
                    <label className="block text-[10px] text-muted-foreground mb-0.5">Qty</label>
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
                      }
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="col-span-4 sm:col-span-2">
                    <label className="block text-[10px] text-muted-foreground mb-0.5">Rate (₹)</label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) =>
                        setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r)))
                      }
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="col-span-4 sm:col-span-2">
                    <label className="block text-[10px] text-muted-foreground mb-0.5">Disc %</label>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={line.discountPercent}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, discountPercent: e.target.value } : r))
                        )
                      }
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="col-span-10 sm:col-span-1">
                    <label className="block text-[10px] text-muted-foreground mb-0.5">GST%</label>
                    <Input
                      type="number"
                      min="0"
                      max="28"
                      step="0.5"
                      value={line.taxRate}
                      onChange={(e) =>
                        setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, taxRate: e.target.value } : r)))
                      }
                      className="h-8 text-xs px-1.5"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={lines.length === 1}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Progressive Disclosure: Attachment & Notes */}
          <details className="rounded-xl border border-border bg-muted/20 p-3">
            <summary className="text-xs font-semibold text-foreground cursor-pointer select-none">
              Attachment (R2 Cloud Storage) &amp; Internal Notes
            </summary>
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card text-xs font-medium cursor-pointer hover:bg-accent">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingAttachment ? 'Uploading...' : 'Attach Vendor Bill'}</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleAttachmentUpload}
                    disabled={uploadingAttachment}
                    className="hidden"
                  />
                </label>
                {formAttachmentUrl && (
                  <a
                    href={formAttachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary underline"
                  >
                    <Paperclip className="h-3 w-3" /> Attached File
                  </a>
                )}
              </div>
              <Input
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Notes or GRN reference..."
                className="h-8 text-xs"
              />
            </div>
          </details>

          {/* Totals Summary */}
          <div className="rounded-xl border border-border bg-card p-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-muted-foreground space-x-4">
              <span>Subtotal: <strong className="text-foreground">{fmtMoney(draftTotals.subtotal)}</strong></span>
              <span>GST: <strong className="text-foreground">{fmtMoney(draftTotals.tax)}</strong></span>
            </div>
            <div className="text-sm font-bold text-foreground">
              Total: {fmtMoney(draftTotals.total)}
            </div>
          </div>

          <DrawerFooter className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => handleCreateBill('DRAFT')}
              className="text-xs"
            >
              Save as Draft
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={() => handleCreateBill('OPEN')}
              className="btn-save text-xs font-semibold gap-1.5"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>Post Purchase Bill</span>
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Bill Detail Drawer with Quick Edit */}
      <Drawer open={!!selectedBill} onOpenChange={(open) => !open && setSelectedBill(null)}>
        <DrawerContent
          title={selectedBill ? `${selectedBill.bill_number} · ${selectedBill.status.replace('_', ' ')}` : 'Purchase Bill'}
          description={selectedBill?.vendor_name || ''}
          className="w-full max-w-xl"
          bodyClassName="space-y-4"
        >
          {selectedBill && (
            <>
              <div className="space-y-2">
                <RecordFieldRow label="Vendor Invoice #">
                  <QuickEditField
                    value={selectedBill.vendor_invoice_number || ''}
                    onSave={(val) => handleQuickPatch(selectedBill.id, { vendorInvoiceNumber: val })}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Vendor GSTIN">
                  <QuickEditField
                    value={selectedBill.vendor_gstin || ''}
                    onSave={(val) => handleQuickPatch(selectedBill.id, { vendorGstin: val })}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Due Date">
                  <QuickEditField
                    type="date"
                    value={selectedBill.due_date || ''}
                    displayValue={selectedBill.due_date ? formatAppDate(selectedBill.due_date) : '—'}
                    onSave={(val) => handleQuickPatch(selectedBill.id, { dueDate: val })}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="ITC Eligible (2B)">
                  <QuickEditField
                    type="select"
                    value={selectedBill.is_itc_eligible ? 'true' : 'false'}
                    displayValue={selectedBill.is_itc_eligible ? 'Yes (Claimable)' : 'No'}
                    options={[
                      { value: 'true', label: 'Yes (Claimable)' },
                      { value: 'false', label: 'No (Ineligible)' },
                    ]}
                    onSave={(val) => handleQuickPatch(selectedBill.id, { isItcEligible: val === 'true' })}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Reverse Charge">
                  <QuickEditField
                    type="select"
                    value={selectedBill.reverse_charge ? 'true' : 'false'}
                    displayValue={selectedBill.reverse_charge ? 'Yes (RCM)' : 'No'}
                    options={[
                      { value: 'false', label: 'No' },
                      { value: 'true', label: 'Yes (RCM)' },
                    ]}
                    onSave={(val) => handleQuickPatch(selectedBill.id, { reverseCharge: val === 'true' })}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Notes">
                  <QuickEditField
                    value={selectedBill.notes || ''}
                    onSave={(val) => handleQuickPatch(selectedBill.id, { notes: val })}
                  />
                </RecordFieldRow>
              </div>

              {/* Tax Breakdown */}
              <div className="rounded-xl border border-border bg-muted/20 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{fmtMoney(selectedBill.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">CGST / SGST / IGST</span>
                  <span className="font-medium">
                    {fmtMoney(selectedBill.cgst_amount)} / {fmtMoney(selectedBill.sgst_amount)} / {fmtMoney(selectedBill.igst_amount)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-foreground pt-1 border-t border-border">
                  <span>Balance Due / Total</span>
                  <span>{fmtMoney(selectedBill.balance_due)} / {fmtMoney(selectedBill.total_amount)}</span>
                </div>
              </div>

              {selectedBill.attachment_url && (
                <div>
                  <a
                    href={selectedBill.attachment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline"
                  >
                    <Paperclip className="h-3.5 w-3.5" /> Open Vendor Bill Attachment
                  </a>
                </div>
              )}

              {/* Line Items */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-foreground">Items</div>
                {loadingDetail ? (
                  <div className="text-xs text-muted-foreground py-3">Loading line items...</div>
                ) : (selectedBill.items || []).length === 0 ? (
                  <div className="text-xs text-muted-foreground">No items recorded.</div>
                ) : (
                  <div className="rounded-xl border border-border overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="py-2 px-2.5 text-left">Item</th>
                          <th className="py-2 px-2.5 text-right">Qty</th>
                          <th className="py-2 px-2.5 text-right">Rate</th>
                          <th className="py-2 px-2.5 text-right">GST%</th>
                          <th className="py-2 px-2.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {(selectedBill.items || []).map((it, i) => (
                          <tr key={it.id || i}>
                            <td className="py-2 px-2.5 font-medium">{it.product_name || it.productName}</td>
                            <td className="py-2 px-2.5 text-right">{Number(it.quantity)}</td>
                            <td className="py-2 px-2.5 text-right">{fmtMoney(it.unit_price ?? it.unitPrice)}</td>
                            <td className="py-2 px-2.5 text-right">{Number(it.tax_rate ?? it.taxRate ?? 0)}%</td>
                            <td className="py-2 px-2.5 text-right font-semibold">{fmtMoney(it.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <DrawerFooter className="flex items-center justify-between pt-2 border-t border-border">
                {selectedBill.status === 'DRAFT' ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleQuickPatch(selectedBill.id, { status: 'OPEN' })}
                    className="btn-save text-xs gap-1.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Post Bill &amp; Sync Stock
                  </Button>
                ) : Number(selectedBill.balance_due) > 0 && selectedBill.status !== 'CANCELLED' ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openPaymentModal(selectedBill)}
                    className="btn-save text-xs gap-1.5"
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Record Vendor Payment
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="button" variant="outline" size="sm" onClick={() => setSelectedBill(null)} className="text-xs">
                  Close
                </Button>
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>

      {/* Vendor Payment Dialog */}
      <Drawer open={!!paymentBill} onOpenChange={(open) => !open && setPaymentBill(null)}>
        <DrawerContent
          title="Record Vendor Payment"
          description={paymentBill ? `${paymentBill.bill_number} · ${paymentBill.vendor_name}` : ''}
          className="w-full max-w-md"
        >
          {paymentBill && (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Amount (Balance due: {fmtMoney(paymentBill.balance_due)})
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                  className="h-9 text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Payment Date</label>
                  <DatePicker value={payDate} onChange={setPayDate} size="sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CARD">Card</option>
                  </select>
                </div>
              </div>

              {accounts.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Pay From Account</label>
                  <select
                    value={payAccountId}
                    onChange={(e) => setPayAccountId(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="">Default Cash / Bank Ledger</option>
                    {accounts
                      .filter((a) => a.account_type === 'ASSET')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.account_code} — {a.account_name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">UTR / Reference #</label>
                <Input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Optional reference number"
                  className="h-9 text-xs font-mono"
                />
              </div>

              <DrawerFooter className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setPaymentBill(null)} className="text-xs">
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={paying} className="btn-save text-xs font-semibold gap-1.5">
                  {paying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Confirm Payment</span>
                </Button>
              </DrawerFooter>
            </form>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

export default PurchaseBillsPanel;
