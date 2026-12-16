import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

export const COUPON_ADMIN_EMAIL = 'inaiyakanakku@gmail.com';

export interface AdminCoupon {
  id: string;
  code: string;
  discountPercent: number;
  maxUses: number;
  redeemedCount: number;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  applicablePlanId: string | null;
  applicableCycle: 'MONTHLY' | 'ANNUAL' | null;
  note: string;
  createdByEmail: string;
  expiresAt: string | null;
  redeemedByCompanyId: string | null;
  redeemedByEmail: string | null;
  redeemedAt: string | null;
  createdAt: string;
}

interface CouponManagerViewProps {
  token: string;
  companyId?: string;
  userEmail?: string;
  isCouponAdmin?: boolean;
  onBackToOverview?: () => void;
  showToast?: (msg: string, isError?: boolean) => void;
}

function formatDate(raw: string | null | undefined): string {
  return formatAppDate(raw);
}

export function CouponManagerView({
  token,
  companyId,
  userEmail,
  isCouponAdmin: isCouponAdminProp = false,
  onBackToOverview,
  showToast,
}: CouponManagerViewProps) {
  useUserDateTimePreferences();

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const isCouponAdmin = Boolean(
    isCouponAdminProp || String(userEmail || '').trim().toLowerCase() === COUPON_ADMIN_EMAIL
  );

  const [adminCoupons, setAdminCoupons] = useState<AdminCoupon[]>([]);
  const [couponStats, setCouponStats] = useState({ total: 0, active: 0, expired: 0, revoked: 0 });
  const [loadingCoupons, setLoadingCoupons] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [discountPercent, setDiscountPercent] = useState<number>(50);
  const [customCode, setCustomCode] = useState('');
  const [couponPlanScope, setCouponPlanScope] = useState<string>('');
  const [couponCycleScope, setCouponCycleScope] = useState<string>('');
  const [couponExpiryDays, setCouponExpiryDays] = useState<string>('30');
  const [couponNote, setCouponNote] = useState('');
  const [couponFilter, setCouponFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRED' | 'REVOKED'>('ALL');

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(companyId ? { 'X-Company-Id': companyId } : {}),
    }),
    [token, companyId]
  );

  const loadAdminCoupons = useCallback(async () => {
    if (!isCouponAdmin) return;
    setLoadingCoupons(true);
    try {
      const res = await fetch('/api/v1/billing/coupons', { headers: authHeaders });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        setAdminCoupons(json.data.coupons || []);
        setCouponStats(json.data.stats || { total: 0, active: 0, expired: 0, revoked: 0 });
      }
    } catch {
      showToastRef.current?.('Failed to load coupon list.', true);
    } finally {
      setLoadingCoupons(false);
    }
  }, [authHeaders, isCouponAdmin]);

  useEffect(() => {
    void loadAdminCoupons();
  }, [loadAdminCoupons]);

  const handleGenerateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCouponAdmin) return;
    setBusyAction('create-coupon');
    try {
      const res = await fetch('/api/v1/billing/coupons', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          discountPercent,
          code: customCode.trim() || undefined,
          applicablePlanId: couponPlanScope || undefined,
          applicableCycle: couponCycleScope || undefined,
          expiresInDays: couponExpiryDays ? Number(couponExpiryDays) : undefined,
          note: couponNote.trim() || undefined,
          maxUses: 1,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to generate coupon.');
      }
      const created: AdminCoupon = json.data;
      setAdminCoupons((prev) => [created, ...prev]);
      setCouponStats((prev) => ({ ...prev, total: prev.total + 1, active: prev.active + 1 }));
      setCustomCode('');
      setCouponNote('');
      try {
        await navigator.clipboard.writeText(created.code);
        showToastRef.current?.(
          `Generated & copied single-use coupon ${created.code} (${created.discountPercent}% OFF)`
        );
      } catch {
        showToastRef.current?.(
          `Generated single-use coupon ${created.code} (${created.discountPercent}% OFF)`
        );
      }
    } catch (err: any) {
      showToastRef.current?.(err?.message || 'Failed to generate coupon.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeCoupon = async (coupon: AdminCoupon) => {
    if (!isCouponAdmin) return;
    setBusyAction(`revoke-${coupon.id}`);
    try {
      const res = await fetch(`/api/v1/billing/coupons/${coupon.id}/revoke`, {
        method: 'POST',
        headers: authHeaders,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to revoke coupon.');
      }
      setAdminCoupons((prev) =>
        prev.map((c) => (c.id === coupon.id ? { ...c, status: 'REVOKED' } : c))
      );
      setCouponStats((prev) => ({
        ...prev,
        active: Math.max(0, prev.active - 1),
        revoked: prev.revoked + 1,
      }));
      showToastRef.current?.(`Coupon ${coupon.code} revoked.`);
    } catch (err: any) {
      showToastRef.current?.(err?.message || 'Failed to revoke coupon.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const copyToClipboard = async (text: string, label = 'Copied') => {
    try {
      await navigator.clipboard.writeText(text);
      showToastRef.current?.(`${label}: ${text}`);
    } catch {
      showToastRef.current?.(text);
    }
  };

  if (!isCouponAdmin) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="bg-card border border-border rounded-xl p-6 text-center space-y-3 shadow-2xs">
          <div className="mx-auto w-10 h-10 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-base font-bold text-foreground">Admin Operations Access Restricted</h1>
          <p className="text-xs text-muted-foreground">
            The Coupon Manager tool is restricted exclusively to the platform admin account ({COUPON_ADMIN_EMAIL}).
          </p>
          {onBackToOverview && (
            <div className="pt-1">
              <Button type="button" variant="outline" size="sm" onClick={onBackToOverview}>
                Back to Dashboard
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const filteredCoupons = adminCoupons.filter(
    (c) => couponFilter === 'ALL' || c.status === couponFilter
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10 animate-in fade-in duration-200">
      {/* Admin Operations Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-xl px-5 py-4 shadow-2xs">
        <div className="flex items-center gap-3">
          {onBackToOverview && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onBackToOverview}
              className="h-8 px-2.5 text-xs gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </Button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Admin Operations
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-bold text-foreground mt-0.5">
              Coupon Manager
            </h1>
            <p className="text-xs text-muted-foreground">
              Generate and manage 10%–100% single-use promo coupons. Codes expire automatically once redeemed.
            </p>
          </div>
        </div>
        <Badge tone="warning" size="sm">10% – 100% · Auto-Expires On Use</Badge>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] text-muted-foreground">Total Generated</div>
          <div className="text-xl font-extrabold text-foreground font-mono mt-0.5">{couponStats.total}</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400">Active Unused</div>
          <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 font-mono mt-0.5">{couponStats.active}</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] text-amber-600 dark:text-amber-400">Redeemed &amp; Expired</div>
          <div className="text-xl font-extrabold text-foreground font-mono mt-0.5">{couponStats.expired}</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] text-muted-foreground">Revoked</div>
          <div className="text-xl font-extrabold text-muted-foreground font-mono mt-0.5">{couponStats.revoked}</div>
        </div>
      </div>

      {/* Coupon Generation Form */}
      <form
        onSubmit={handleGenerateCoupon}
        className="bg-card border border-border rounded-xl p-5 sm:p-6 shadow-2xs space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">Generate Single-Use Promo Coupon</h2>
            <p className="text-xs text-muted-foreground">
              Authorized for <span className="font-mono font-semibold text-foreground">{userEmail || COUPON_ADMIN_EMAIL}</span>. Each coupon automatically expires after 1 redemption.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Discount Percentage Slider + Presets */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">
                Discount Percentage (10% to 100%)
              </label>
              <span className="text-base font-extrabold text-primary font-mono">{discountPercent}% OFF</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[10, 20, 25, 50, 75, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setDiscountPercent(pct)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-mono font-bold border cursor-pointer transition-colors',
                    discountPercent === pct
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-muted/30 text-foreground border-border hover:bg-muted'
                  )}
                >
                  {pct}%
                </button>
              ))}
              <Input
                type="number"
                min={10}
                max={100}
                value={discountPercent}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) setDiscountPercent(Math.min(100, Math.max(10, Math.round(val))));
                }}
                className="w-20 h-7 text-xs font-mono ml-auto"
              />
            </div>
          </div>

          {/* Custom Code & Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Custom Code (Optional)</label>
              <div className="flex gap-1.5">
                <Input
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                  placeholder={`Auto (IK${discountPercent}-...)`}
                  className="h-9 text-xs font-mono uppercase"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  title="Suggest random code"
                  onClick={() =>
                    setCustomCode(`IK${discountPercent}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`)
                  }
                  className="h-9 px-2.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Valid Until (Time Limit)</label>
              <select
                value={couponExpiryDays}
                onChange={(e) => setCouponExpiryDays(e.target.value)}
                className="w-full h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
              >
                <option value="">No expiry until redeemed</option>
                <option value="7">Expires in 7 days</option>
                <option value="30">Expires in 30 days</option>
                <option value="90">Expires in 90 days</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Restrict to Plan</label>
              <select
                value={couponPlanScope}
                onChange={(e) => setCouponPlanScope(e.target.value)}
                className="w-full h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
              >
                <option value="">Any Paid Plan (Growth / Enterprise)</option>
                <option value="growth">Growth Plan only</option>
                <option value="enterprise">Enterprise Plan only</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Restrict to Cycle</label>
              <select
                value={couponCycleScope}
                onChange={(e) => setCouponCycleScope(e.target.value)}
                className="w-full h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
              >
                <option value="">Monthly or Yearly</option>
                <option value="ANNUAL">Yearly only</option>
                <option value="MONTHLY">Monthly only</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3">
          <div className="flex-1 space-y-1">
            <label className="text-xs font-semibold text-foreground">Customer / Internal Note</label>
            <Input
              value={couponNote}
              onChange={(e) => setCouponNote(e.target.value)}
              placeholder="e.g. Onboarding discount for Sri Murugan Traders"
              className="h-9 text-xs"
            />
          </div>
          <Button
            type="submit"
            disabled={busyAction === 'create-coupon'}
            className="btn-save h-9 px-5 text-xs font-bold gap-1.5 shrink-0"
          >
            <Ticket className="w-3.5 h-3.5" />
            {busyAction === 'create-coupon' ? 'Generating...' : 'Generate Single-Use Coupon'}
          </Button>
        </div>
      </form>

      {/* Coupon Ledger Table */}
      <div className="bg-card border border-border rounded-xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-foreground">Generated Coupons Ledger</h3>
          <div className="flex items-center gap-1.5">
            {(['ALL', 'ACTIVE', 'EXPIRED', 'REVOKED'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCouponFilter(tab)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer',
                  couponFilter === tab
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/40 text-muted-foreground hover:text-foreground'
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {loadingCoupons ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>Loading coupons...</span>
          </div>
        ) : filteredCoupons.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
            No coupons in this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2.5 px-3 font-medium">Code</th>
                  <th className="py-2.5 px-3 font-medium">Discount</th>
                  <th className="py-2.5 px-3 font-medium">Scope</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Redeemed By / Expiry</th>
                  <th className="py-2.5 px-3 font-medium">Note</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredCoupons.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/20">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono font-bold text-foreground bg-muted px-2 py-0.5 rounded">
                          {c.code}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyToClipboard(c.code, 'Coupon copied')}
                          className="text-muted-foreground hover:text-primary cursor-pointer"
                          title="Copy code"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-primary">
                      {c.discountPercent}% OFF
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-muted-foreground">
                      {c.applicablePlanId ? c.applicablePlanId : 'Any paid'} ·{' '}
                      {c.applicableCycle ? (c.applicableCycle === 'ANNUAL' ? 'Yearly' : 'Monthly') : 'Any cycle'}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge
                        tone={
                          c.status === 'ACTIVE'
                            ? 'success'
                            : c.status === 'EXPIRED'
                            ? 'warning'
                            : 'neutral'
                        }
                        size="sm"
                      >
                        {c.status === 'EXPIRED' ? 'EXPIRED (USED)' : c.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-muted-foreground">
                      {c.redeemedAt
                        ? `${c.redeemedByEmail || 'Customer'} · ${formatDate(c.redeemedAt)}`
                        : c.expiresAt
                        ? `Expires ${formatDate(c.expiresAt)}`
                        : 'Single use'}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-muted-foreground max-w-[180px] truncate">
                      {c.note || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {c.status === 'ACTIVE' ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyAction === `revoke-${c.id}`}
                          onClick={() => handleRevokeCoupon(c)}
                          className="h-7 px-2.5 text-[11px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="w-3 h-3 mr-1" />
                          Revoke
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
