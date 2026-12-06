import React, { useEffect, useState } from 'react';
import { Check, CreditCard, Loader2, Sparkles, ShieldCheck, AlertTriangle, Receipt } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface SaasPlan {
  id: string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  limits: {
    invoicesPerMonth: number | null;
    companies: number | null;
    teamUsers: number | null;
    customModules: number | null;
  };
  features: string[];
}

interface SubscriptionSnapshot {
  subscription: {
    companyId: string;
    planId: string;
    planName: string;
    status: string;
    billingCycle: 'MONTHLY' | 'ANNUAL';
    trialStartedAt: string | null;
    trialEndsAt: string | null;
    hasUsedTrial: boolean;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  };
  plan: SaasPlan;
  usage: {
    invoicesThisMonth: number;
    teamUsers: number;
    customModules: number;
    companies: number;
  };
  billingHistory: Array<{
    id: string;
    planId: string;
    amountInr: number;
    currency: string;
    billingCycle: string;
    status: string;
    paymentReference: string | null;
    createdAt: string;
  }>;
}

interface PlanBillingSectionProps {
  token: string;
  showToast?: (msg: string, isError?: boolean) => void;
}

function formatDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function PlanBillingSection({ token, showToast }: PlanBillingSectionProps) {
  const [plans, setPlans] = useState<SaasPlan[]>([]);
  const [snapshot, setSnapshot] = useState<SubscriptionSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('ANNUAL');

  const loadBilling = async () => {
    setLoading(true);
    try {
      const [plansRes, subRes] = await Promise.all([
        fetch('/api/v1/billing/plans'),
        fetch('/api/v1/billing/subscription', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      const plansJson = await plansRes.json().catch(() => ({}));
      const subJson = await subRes.json().catch(() => ({}));
      if (plansRes.ok && Array.isArray(plansJson.data)) {
        setPlans(plansJson.data);
      }
      if (subRes.ok && subJson.data) {
        setSnapshot(subJson.data);
        if (subJson.data.subscription?.billingCycle) {
          setBillingCycle(subJson.data.subscription.billingCycle);
        }
      }
    } catch {
      showToast?.('Failed to load subscription & usage details.', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBilling();
  }, [token]);

  const handleStartTrial = async () => {
    setBusyAction('trial');
    try {
      const res = await fetch('/api/v1/billing/start-trial', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Unable to start free trial.');
      }
      setSnapshot(json.data);
      showToast?.('14-day Growth Business free trial activated!');
    } catch (err: any) {
      showToast?.(err?.message || 'Unable to start free trial.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectPlan = async (planId: string) => {
    setBusyAction(`upgrade-${planId}`);
    try {
      const idempotencyKey = `upg-${planId}-${billingCycle}-${Date.now()}`;
      const res = await fetch('/api/v1/billing/upgrade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId, billingCycle, idempotencyKey }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to switch plan.');
      }
      setSnapshot(json.data);
      showToast?.(`Workspace switched to ${json.data?.plan?.name || planId} plan!`);
    } catch (err: any) {
      showToast?.(err?.message || 'Failed to switch plan.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelRenewal = async () => {
    setBusyAction('cancel');
    try {
      const res = await fetch('/api/v1/billing/cancel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to schedule cancellation.');
      }
      setSnapshot(json.data);
      showToast?.('Auto-renewal cancelled at end of current billing period.');
    } catch (err: any) {
      showToast?.(err?.message || 'Failed to schedule cancellation.', true);
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-card border border-border rounded-xl p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin text-primary" />
        <span>Loading subscription plan &amp; usage meters...</span>
      </div>
    );
  }

  const sub = snapshot?.subscription;
  const currentPlan = snapshot?.plan;
  const usage = snapshot?.usage;
  const trialDaysLeft =
    sub?.status === 'TRIALING' && sub.trialEndsAt
      ? Math.max(0, Math.ceil((new Date(sub.trialEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
      : null;

  const usageMeters = [
    {
      label: 'Monthly Invoices',
      used: usage?.invoicesThisMonth ?? 0,
      limit: currentPlan?.limits.invoicesPerMonth ?? null,
    },
    {
      label: 'Team Members',
      used: usage?.teamUsers ?? 0,
      limit: currentPlan?.limits.teamUsers ?? null,
    },
    {
      label: 'Company Workspaces',
      used: usage?.companies ?? 1,
      limit: currentPlan?.limits.companies ?? null,
    },
    {
      label: 'Custom Modules',
      used: usage?.customModules ?? 0,
      limit: currentPlan?.limits.customModules ?? null,
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Current Plan & Usage Summary */}
      <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-primary" />
              <h2 className="text-base font-bold text-foreground">
                Current Plan: {currentPlan?.name || 'Starter'}
              </h2>
              <Badge tone={sub?.status === 'TRIALING' ? 'warning' : 'success'} size="sm">
                {sub?.status === 'TRIALING'
                  ? `Trial (${trialDaysLeft ?? 0}d left)`
                  : sub?.status || 'ACTIVE'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {currentPlan?.tagline}
              {sub?.currentPeriodEnd ? ` · Renews ${formatDate(sub.currentPeriodEnd)}` : ''}
              {sub?.cancelAtPeriodEnd ? ' · Cancellation scheduled' : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {sub?.planId === 'starter' && !sub.hasUsedTrial && (
              <Button
                type="button"
                size="sm"
                onClick={handleStartTrial}
                disabled={busyAction !== null}
                className="btn-save h-8 text-xs font-semibold gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {busyAction === 'trial' ? 'Activating...' : 'Start 14-Day Free Trial'}
              </Button>
            )}
            {sub && sub.planId !== 'starter' && !sub.cancelAtPeriodEnd && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCancelRenewal}
                disabled={busyAction !== null}
                className="h-8 text-xs"
              >
                {busyAction === 'cancel' ? 'Updating...' : 'Cancel Renewal'}
              </Button>
            )}
          </div>
        </div>

        {/* Live Usage Meters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {usageMeters.map((m) => {
            const pct = m.limit ? Math.min(100, Math.round((m.used / m.limit) * 100)) : 0;
            const atLimit = m.limit !== null && m.used >= m.limit;
            const nearLimit = m.limit !== null && !atLimit && pct >= 80;
            return (
              <div key={m.label} className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{m.label}</span>
                  <span
                    className={`font-mono font-bold ${
                      atLimit
                        ? 'text-rose-600 dark:text-rose-400'
                        : nearLimit
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-foreground'
                    }`}
                  >
                    {m.used} / {m.limit === null ? '∞' : m.limit}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      m.limit === null
                        ? 'bg-emerald-500/40 w-1/4'
                        : atLimit
                        ? 'bg-rose-500'
                        : nearLimit
                        ? 'bg-amber-500'
                        : 'bg-primary'
                    }`}
                    style={m.limit === null ? undefined : { width: `${Math.max(4, pct)}%` }}
                  />
                </div>
                {atLimit && (
                  <div className="flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>Quota reached — upgrade to expand</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Plan Comparison & Upgrade */}
      <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-foreground">Compare &amp; Upgrade Plans</h3>
            <p className="text-xs text-muted-foreground">
              Switch plans anytime. Annual billing saves up to 23%.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted/50 text-xs self-start">
            <button
              type="button"
              onClick={() => setBillingCycle('MONTHLY')}
              className={`px-3 py-1 rounded-md font-semibold cursor-pointer transition-all ${
                billingCycle === 'MONTHLY'
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('ANNUAL')}
              className={`px-3 py-1 rounded-md font-semibold cursor-pointer transition-all ${
                billingCycle === 'ANNUAL'
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Annual (Save 23%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((p) => {
            const isCurrent = sub?.planId === p.id;
            const unitPrice = billingCycle === 'MONTHLY' ? p.monthlyPriceInr : p.annualPriceInr;
            const isPopular = p.id === 'growth';
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                  isCurrent
                    ? 'border-primary bg-primary/[0.03] ring-1 ring-primary/30'
                    : isPopular
                    ? 'border-primary/40 bg-card'
                    : 'border-border bg-card'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-foreground">{p.name}</span>
                    {isCurrent ? (
                      <Badge tone="primary" size="sm">Current</Badge>
                    ) : isPopular ? (
                      <Badge tone="success" size="sm">Popular</Badge>
                    ) : null}
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-foreground">
                      ₹{unitPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {unitPrice === 0 ? '/ forever' : '/ month'}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{p.tagline}</p>

                  <ul className="space-y-1.5 pt-2 border-t border-border/60 text-xs text-foreground/90">
                    {p.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={isCurrent ? 'outline' : isPopular ? 'primary' : 'outline'}
                  disabled={isCurrent || busyAction !== null}
                  onClick={() => handleSelectPlan(p.id)}
                  className="w-full h-8 text-xs font-semibold"
                >
                  {busyAction === `upgrade-${p.id}`
                    ? 'Updating...'
                    : isCurrent
                    ? 'Active Plan'
                    : p.id === 'starter'
                    ? 'Switch to Starter'
                    : `Upgrade to ${p.name}`}
                </Button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Billing History */}
      <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Subscription Billing History</h3>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Idempotent ACID Ledger</span>
          </div>
        </div>

        {(snapshot?.billingHistory || []).length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            No subscription charges recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-muted-foreground">
                  <th className="py-2 px-2">Date</th>
                  <th className="py-2 px-2">Plan</th>
                  <th className="py-2 px-2">Cycle</th>
                  <th className="py-2 px-2">Reference</th>
                  <th className="py-2 px-2 text-right">Amount</th>
                  <th className="py-2 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {snapshot?.billingHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-2 text-muted-foreground">{formatDate(item.createdAt)}</td>
                    <td className="py-2.5 px-2 font-semibold capitalize text-foreground">{item.planId}</td>
                    <td className="py-2.5 px-2 text-muted-foreground">{item.billingCycle}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-muted-foreground">
                      {item.paymentReference || '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-foreground">
                      ₹{item.amountInr.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <Badge tone={item.status === 'PAID' ? 'success' : 'warning'} size="sm">
                        {item.status}
                      </Badge>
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
