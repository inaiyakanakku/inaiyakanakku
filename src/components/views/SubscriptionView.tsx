import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  BadgePercent,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Gift,
  Loader2,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { appConfirm } from '@/lib/appDialog';
import { cn } from '@/lib/utils';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { consumeCashfreeReturnOrderId, openCashfreeCheckout } from '@/lib/cashfreeCheckout';

export interface SaasPlan {
  id: 'starter' | 'growth' | 'enterprise' | string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  limits: {
    invoicesPerMonth: number | null;
    companies: number | null;
    teamUsers: number | null;
    customModules: number | null;
    emailsPerDay?: number | null;
  };
  features: string[];
  allowedFeatures?: string[];
}

export interface BillingHistoryEntry {
  id: string;
  planId: string;
  amountInr: number;
  baseAmountInr: number;
  discountPercent: number;
  discountAmountInr: number;
  couponCode: string | null;
  paymentMethod: string;
  currency: string;
  billingCycle: string;
  status: string;
  paymentReference: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
}

export interface SubscriptionSnapshot {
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
    emailsToday?: number;
    teamUsers: number;
    customModules: number;
    companies: number;
  };
  isCouponAdmin?: boolean;
  billingHistory: BillingHistoryEntry[];
}

interface CheckoutPreviewData {
  plan: { id: string; name: string; tagline: string };
  pricing: {
    billingCycle: 'MONTHLY' | 'ANNUAL';
    unitMonthlyInr: number;
    baseAmountInr: number;
    annualSavingsInr: number;
    couponCode: string | null;
    discountPercent: number;
    discountAmountInr: number;
    finalAmountInr: number;
  };
  coupon: { code: string; discountPercent: number; note?: string } | null;
  payment: {
    upiId: string;
    payeeName: string;
    upiUri: string | null;
    upiQrDataUrl: string | null;
    cashfree?: {
      enabled: boolean;
      mode: 'sandbox' | 'production';
    };
  };
}

interface AdminCoupon {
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

export type SubscriptionSubSection = 'plans' | 'checkout' | 'coupons';

interface SubscriptionViewProps {
  token: string;
  companyId?: string;
  userEmail?: string;
  initialSection?: SubscriptionSubSection;
  initialSnapshot?: SubscriptionSnapshot | null;
  onBackToOverview?: () => void;
  onSubscriptionChanged?: (snapshot: SubscriptionSnapshot) => void;
  showToast?: (msg: string, isError?: boolean) => void;
}

const PLAN_RANK: Record<string, number> = {
  starter: 1,
  growth: 2,
  enterprise: 3,
};

const COMPARISON_ROWS: Array<{
  label: string;
  starter: string;
  growth: string;
  enterprise: string;
}> = [
  { label: 'Monthly GST Invoices', starter: 'Up to 50 / mo', growth: 'Unlimited', enterprise: 'Unlimited' },
  { label: 'Custom Modules Limit', starter: 'Up to 5', growth: 'Up to 20', enterprise: 'Up to 40' },
  { label: 'Company Workspaces', starter: '1', growth: 'Up to 3', enterprise: 'Unlimited' },
  { label: 'Team Users (RBAC)', starter: 'Up to 2', growth: 'Up to 5', enterprise: 'Unlimited' },
  { label: 'Quotations, Credit Notes & UPI QR', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { label: 'POS Counter Billing & Thermal Print', starter: 'Preview only', growth: 'Included', enterprise: 'Included' },
  { label: 'Inventory, Batches & Barcodes', starter: 'Basic list', growth: 'Full stock & batches', enterprise: 'Multi-warehouse' },
  { label: 'GSTR-1, 3B, HSN & E-Way Exports', starter: 'Preview only', growth: '1-click Export', enterprise: '1-click Export' },
  { label: 'Visual Template Studio & R2 Assets', starter: 'Default template', growth: 'Full Editor', enterprise: 'Multi-format + Versions' },
  { label: 'Daily Outbound Emails', starter: '50 / day', growth: '1,000 / day', enterprise: '2,000 / day' },
  { label: 'WhatsApp Dispatch', starter: '—', growth: 'Included', enterprise: 'Included' },
  { label: 'Workflow Automation Engine', starter: '—', growth: '—', enterprise: 'Included' },
  { label: 'Org Customization Transfer', starter: '—', growth: '—', enterprise: 'Included' },
  { label: 'OIDC SSO & Audit Logs', starter: '—', growth: '—', enterprise: 'Included' },
];

function formatDate(raw?: string | null): string {
  if (!raw) return '—';
  const formatted = formatAppDate(raw);
  return formatted || '—';
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function SubscriptionView({
  token,
  companyId,
  userEmail,
  initialSection = 'plans',
  initialSnapshot = null,
  onBackToOverview,
  onSubscriptionChanged,
  showToast,
}: SubscriptionViewProps) {
  useUserDateTimePreferences();
  const [section, setSection] = useState<SubscriptionSubSection>(initialSection);
  const [plans, setPlans] = useState<SaasPlan[]>([]);
  const [snapshot, setSnapshot] = useState<SubscriptionSnapshot | null>(initialSnapshot);
  const [loading, setLoading] = useState(!initialSnapshot);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>(
    initialSnapshot?.subscription?.billingCycle || 'ANNUAL'
  );

  // Store callback props in refs so parent inline arrow re-renders never re-trigger data fetches
  const onSubscriptionChangedRef = useRef(onSubscriptionChanged);
  onSubscriptionChangedRef.current = onSubscriptionChanged;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const hasInitialSnapshotRef = useRef(Boolean(initialSnapshot));

  // Checkout state
  const [checkoutPlanId, setCheckoutPlanId] = useState<string>('growth');
  const [checkoutCycle, setCheckoutCycle] = useState<'MONTHLY' | 'ANNUAL'>('ANNUAL');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [checkoutPreview, setCheckoutPreview] = useState<CheckoutPreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'CASHFREE' | 'UPI' | 'TEST_CONFIRMATION'>('UPI');
  const [utrReference, setUtrReference] = useState('');
  const paymentMethodManualRef = useRef(false);

  // Coupon Admin Studio state (inaiyakanakku@gmail.com only)
  const [adminCoupons, setAdminCoupons] = useState<AdminCoupon[]>([]);
  const [couponStats, setCouponStats] = useState({ total: 0, active: 0, expired: 0, revoked: 0 });
  const [loadingCoupons, setLoadingCoupons] = useState(false);
  const [discountPercent, setDiscountPercent] = useState<number>(50);
  const [customCode, setCustomCode] = useState('');
  const [couponPlanScope, setCouponPlanScope] = useState<string>('');
  const [couponCycleScope, setCouponCycleScope] = useState<string>('');
  const [couponExpiryDays, setCouponExpiryDays] = useState<string>('30');
  const [couponNote, setCouponNote] = useState('');
  const [couponFilter, setCouponFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRED' | 'REVOKED'>('ALL');
  const [receiptEntry, setReceiptEntry] = useState<BillingHistoryEntry | null>(null);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(companyId ? { 'X-Company-Id': companyId } : {}),
    }),
    [token, companyId]
  );

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadBilling = useCallback(async () => {
    if (!hasInitialSnapshotRef.current) {
      setLoading(true);
    }
    try {
      const [plansRes, subRes] = await Promise.all([
        fetch('/api/v1/billing/plans'),
        fetch('/api/v1/billing/subscription', { headers: authHeaders }),
      ]);
      const plansJson = await plansRes.json().catch(() => ({}));
      const subJson = await subRes.json().catch(() => ({}));
      if (plansRes.ok && Array.isArray(plansJson.data)) {
        setPlans(plansJson.data);
      }
      if (subRes.ok && subJson.data) {
        setSnapshot(subJson.data);
        onSubscriptionChangedRef.current?.(subJson.data);
        if (subJson.data.subscription?.billingCycle) {
          setBillingCycle(subJson.data.subscription.billingCycle);
        }
      }
    } catch {
      showToastRef.current?.('Failed to load subscription & usage details.', true);
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const isCouponAdmin = Boolean(
    snapshot?.isCouponAdmin || userEmail?.trim().toLowerCase() === 'inaiyakanakku@gmail.com'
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
    if (section === 'coupons' && isCouponAdmin) {
      void loadAdminCoupons();
    }
  }, [section, isCouponAdmin, loadAdminCoupons]);

  const loadCheckoutPreview = useCallback(
    async (planId: string, cycle: 'MONTHLY' | 'ANNUAL', couponCode: string | null) => {
      setLoadingPreview(true);
      try {
        const res = await fetch('/api/v1/billing/checkout-preview', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            planId,
            billingCycle: cycle,
            couponCode: couponCode || undefined,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message || 'Unable to compute checkout pricing.');
        }
        setCheckoutPreview(json.data);
        if (json.data?.payment?.cashfree?.enabled && !paymentMethodManualRef.current) {
          setPaymentMethod('CASHFREE');
        }
        setCouponError(null);
      } catch (err: any) {
        if (couponCode) {
          setCouponError(err?.message || 'Invalid coupon code.');
          setAppliedCoupon(null);
          // Reload preview without coupon so checkout stays consistent
          const fallbackRes = await fetch('/api/v1/billing/checkout-preview', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ planId, billingCycle: cycle }),
          });
          const fbJson = await fallbackRes.json().catch(() => ({}));
          if (fallbackRes.ok && fbJson.data) setCheckoutPreview(fbJson.data);
        } else {
          showToastRef.current?.(err?.message || 'Failed to load checkout.', true);
        }
      } finally {
        setLoadingPreview(false);
      }
    },
    [authHeaders]
  );

  useEffect(() => {
    if (section === 'checkout') {
      void loadCheckoutPreview(checkoutPlanId, checkoutCycle, appliedCoupon);
    }
  }, [section, checkoutPlanId, checkoutCycle, appliedCoupon, loadCheckoutPreview]);

  const handleStartTrial = async () => {
    setBusyAction('trial');
    try {
      const res = await fetch('/api/v1/billing/start-trial', {
        method: 'POST',
        headers: authHeaders,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Unable to start free trial.');
      }
      setSnapshot(json.data);
      onSubscriptionChanged?.(json.data);
      showToast?.('14-day Growth free trial activated!');
    } catch (err: any) {
      showToast?.(err?.message || 'Unable to start free trial.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const verifyCashfreeSubscriptionOrder = useCallback(
    async (orderId: string) => {
      const verifyRes = await fetch('/api/v1/billing/cashfree/verify', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ orderId }),
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        throw new Error(verifyJson?.error?.message || 'Unable to verify Cashfree payment.');
      }
      if (verifyJson.data?.subscription) {
        setSnapshot(verifyJson.data.subscription);
        onSubscriptionChangedRef.current?.(verifyJson.data.subscription);
      }
      if (verifyJson.data?.paid) {
        setAppliedCoupon(null);
        setCouponInput('');
        setUtrReference('');
        setSection('plans');
        showToastRef.current?.(
          `Subscribed to ${verifyJson.data?.subscription?.plan?.name || 'selected'} plan via Cashfree!`
        );
      } else {
        showToastRef.current?.(
          `Payment status is ${verifyJson.data?.status || 'PENDING'}. Please complete checkout or refresh shortly.`,
          true
        );
      }
      return verifyJson.data;
    },
    [authHeaders]
  );

  useEffect(() => {
    const returnOrderId = consumeCashfreeReturnOrderId();
    if (!returnOrderId || !returnOrderId.startsWith('CFSUB-')) return;
    setBusyAction('verify-cashfree');
    void verifyCashfreeSubscriptionOrder(returnOrderId)
      .catch((err: any) => {
        showToastRef.current?.(err?.message || 'Unable to verify Cashfree return payment.', true);
      })
      .finally(() => {
        setBusyAction(null);
      });
  }, [verifyCashfreeSubscriptionOrder]);

  const handleOpenCheckout = (targetPlanId: string, cycle: 'MONTHLY' | 'ANNUAL' = billingCycle) => {
    setCheckoutPlanId(targetPlanId);
    setCheckoutCycle(cycle);
    setCouponInput('');
    setAppliedCoupon(null);
    setCouponError(null);
    setUtrReference('');
    paymentMethodManualRef.current = false;
    setPaymentMethod(checkoutPreview?.payment?.cashfree?.enabled ? 'CASHFREE' : 'UPI');
    setSection('checkout');
  };

  const handleDowngradePlan = async (targetPlan: SaasPlan) => {
    const usage = snapshot?.usage;
    const warnings: string[] = [];
    if (usage && targetPlan.limits.customModules !== null && usage.customModules > targetPlan.limits.customModules) {
      warnings.push(`${usage.customModules} active custom modules (limit: ${targetPlan.limits.customModules})`);
    }
    if (usage && targetPlan.limits.teamUsers !== null && usage.teamUsers > targetPlan.limits.teamUsers) {
      warnings.push(`${usage.teamUsers} team members (limit: ${targetPlan.limits.teamUsers})`);
    }
    if (usage && targetPlan.limits.companies !== null && usage.companies > targetPlan.limits.companies) {
      warnings.push(`${usage.companies} company workspaces (limit: ${targetPlan.limits.companies})`);
    }

    const detail = warnings.length
      ? `Your workspace currently uses ${warnings.join(', ')}. You won't be able to create new ones above the ${targetPlan.name} limits.`
      : `Your workspace will switch cleanly to the ${targetPlan.name} plan.`;

    const ok = await appConfirm({
      title: `Downgrade to ${targetPlan.name}?`,
      message: detail,
      confirmLabel: `Switch to ${targetPlan.name}`,
      destructive: true,
    });
    if (!ok) return;

    setBusyAction(`downgrade-${targetPlan.id}`);
    try {
      const idempotencyKey = `dng-${targetPlan.id}-${Date.now()}`;
      const res = await fetch('/api/v1/billing/upgrade', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          planId: targetPlan.id,
          billingCycle,
          paymentMethod: targetPlan.id === 'starter' ? 'FREE_DOWNGRADE' : 'TEST_CONFIRMATION',
          idempotencyKey,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to downgrade plan.');
      }
      setSnapshot(json.data);
      onSubscriptionChanged?.(json.data);
      showToast?.(`Switched to ${json.data?.plan?.name || targetPlan.name} plan.`);
    } catch (err: any) {
      showToast?.(err?.message || 'Failed to downgrade plan.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePlanCardAction = (targetPlan: SaasPlan) => {
    const currentId = snapshot?.subscription?.planId || 'starter';
    const currentRank = PLAN_RANK[currentId] || 1;
    const targetRank = PLAN_RANK[targetPlan.id] || 1;

    if (targetPlan.id === 'starter') {
      void handleDowngradePlan(targetPlan);
      return;
    }

    if (targetRank < currentRank) {
      // Paid downgrade (e.g. Enterprise -> Growth): confirm or go to checkout if paid cycle
      void handleDowngradePlan(targetPlan);
      return;
    }

    // Upgrading to Growth / Enterprise OR switching billing cycle on same paid tier -> Checkout Page
    handleOpenCheckout(targetPlan.id, billingCycle);
  };

  const handleApplyCoupon = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = couponInput.trim().toUpperCase();
    if (!cleaned) {
      setCouponError('Please enter a coupon code first.');
      return;
    }
    setValidatingCoupon(true);
    setCouponError(null);
    try {
      const res = await fetch('/api/v1/billing/coupons/validate', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          planId: checkoutPlanId,
          billingCycle: checkoutCycle,
          couponCode: cleaned,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Invalid or expired coupon.');
      }
      setAppliedCoupon(cleaned);
      setCouponInput(cleaned);
      showToast?.(`Coupon ${cleaned} applied (${json.data?.pricing?.discountPercent || 0}% OFF)!`);
    } catch (err: any) {
      setAppliedCoupon(null);
      setCouponError(err?.message || 'Could not validate coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleCompletePayment = async () => {
    if (!checkoutPreview) return;
    const isZeroViaCoupon = checkoutPreview.pricing.finalAmountInr === 0 && Boolean(appliedCoupon);
    if (!isZeroViaCoupon && paymentMethod === 'UPI' && utrReference.trim() && utrReference.trim().length < 4) {
      showToast?.('Please enter a valid UPI UTR / Transaction Reference (min 4 characters).', true);
      return;
    }

    setBusyAction('complete-checkout');
    try {
      if (!isZeroViaCoupon && paymentMethod === 'CASHFREE') {
        const orderRes = await fetch('/api/v1/billing/cashfree/create-order', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            planId: checkoutPlanId,
            billingCycle: checkoutCycle,
            couponCode: appliedCoupon || undefined,
          }),
        });
        const orderJson = await orderRes.json().catch(() => ({}));
        if (!orderRes.ok) {
          throw new Error(orderJson?.error?.message || 'Unable to initialize Cashfree checkout.');
        }

        if (!orderJson.data?.zeroAmount && orderJson.data?.paymentSessionId) {
          const checkoutResult = await openCashfreeCheckout({
            paymentSessionId: orderJson.data.paymentSessionId,
            mode: orderJson.data.mode || checkoutPreview.payment?.cashfree?.mode || 'sandbox',
            redirectTarget: '_modal',
          });

          if (checkoutResult.error) {
            showToastRef.current?.('Payment was not completed. You can retry anytime.');
            return;
          }
          if (checkoutResult.redirect) {
            return;
          }
          if (checkoutResult.paymentDetails) {
            await verifyCashfreeSubscriptionOrder(orderJson.data.orderId);
            return;
          }
          return;
        }
      }

      const idempotencyKey = `chk-${checkoutPlanId}-${checkoutCycle}-${appliedCoupon || 'none'}-${Date.now()}`;
      const res = await fetch('/api/v1/billing/upgrade', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          planId: checkoutPlanId,
          billingCycle: checkoutCycle,
          couponCode: appliedCoupon || undefined,
          paymentMethod: isZeroViaCoupon ? 'COUPON_100' : paymentMethod,
          paymentReference: utrReference.trim() || undefined,
          idempotencyKey,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Payment confirmation failed.');
      }
      setSnapshot(json.data);
      onSubscriptionChanged?.(json.data);
      setAppliedCoupon(null);
      setCouponInput('');
      setUtrReference('');
      setSection('plans');
      showToast?.(
        `Subscribed to ${json.data?.plan?.name || checkoutPlanId} (${checkoutCycle === 'ANNUAL' ? 'Yearly' : 'Monthly'})!`
      );
    } catch (err: any) {
      showToast?.(err?.message || 'Payment failed.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelRenewal = async () => {
    const ok = await appConfirm({
      title: 'Cancel auto-renewal?',
      message: 'You will keep your current plan features until the end of this billing period.',
      confirmLabel: 'Confirm Cancellation',
      destructive: true,
    });
    if (!ok) return;

    setBusyAction('cancel');
    try {
      const res = await fetch('/api/v1/billing/cancel', {
        method: 'POST',
        headers: authHeaders,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to schedule cancellation.');
      }
      setSnapshot(json.data);
      onSubscriptionChanged?.(json.data);
      showToast?.('Auto-renewal cancelled at end of current billing period.');
    } catch (err: any) {
      showToast?.(err?.message || 'Failed to schedule cancellation.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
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
        showToast?.(`Generated & copied single-use coupon ${created.code} (${created.discountPercent}% OFF)`);
      } catch {
        showToast?.(`Generated single-use coupon ${created.code} (${created.discountPercent}% OFF)`);
      }
    } catch (err: any) {
      showToast?.(err?.message || 'Failed to generate coupon.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeCoupon = async (coupon: AdminCoupon) => {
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
      showToast?.(`Coupon ${coupon.code} revoked.`);
    } catch (err: any) {
      showToast?.(err?.message || 'Failed to revoke coupon.', true);
    } finally {
      setBusyAction(null);
    }
  };

  const copyToClipboard = async (text: string, label = 'Copied') => {
    try {
      await navigator.clipboard.writeText(text);
      showToast?.(`${label}: ${text}`);
    } catch {
      showToast?.(text);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-16 flex flex-col items-center justify-center gap-3 text-xs text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
        <span>Loading subscription plans, usage meters &amp; billing history...</span>
      </div>
    );
  }

  const sub = snapshot?.subscription;
  const currentPlan = snapshot?.plan;
  const usage = snapshot?.usage;
  const currentPlanId = sub?.planId || 'starter';
  const currentRank = PLAN_RANK[currentPlanId] || 1;
  const trialDaysLeft =
    sub?.status === 'TRIALING' && sub.trialEndsAt
      ? Math.max(0, Math.ceil((new Date(sub.trialEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
      : null;

  const usageMeters = [
    { label: 'Monthly Invoices', used: usage?.invoicesThisMonth ?? 0, limit: currentPlan?.limits.invoicesPerMonth ?? null },
    { label: 'Daily Emails', used: usage?.emailsToday ?? 0, limit: currentPlan?.limits.emailsPerDay ?? 50 },
    { label: 'Custom Modules', used: usage?.customModules ?? 0, limit: currentPlan?.limits.customModules ?? 5 },
    { label: 'Team Members', used: usage?.teamUsers ?? 0, limit: currentPlan?.limits.teamUsers ?? null },
    { label: 'Workspaces', used: usage?.companies ?? 1, limit: currentPlan?.limits.companies ?? null },
  ];

  const filteredCoupons = adminCoupons.filter((c) => couponFilter === 'ALL' || c.status === couponFilter);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10 animate-in fade-in duration-200">
      {/* Top Sub-Navigation Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-xl px-5 py-4 shadow-2xs">
        <div className="flex items-center gap-3">
          {section === 'checkout' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSection('plans')}
              className="h-8 px-2.5 text-xs gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Plans
            </Button>
          ) : (
            onBackToOverview && (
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
            )
          )}
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-primary" />
              <h1 className="text-base sm:text-lg font-bold text-foreground">
                {section === 'checkout'
                  ? 'Subscription Checkout'
                  : section === 'coupons'
                  ? 'Promo Coupon Studio'
                  : 'Subscription & Plans'}
              </h1>
              <Badge tone={currentPlanId === 'starter' ? 'neutral' : 'success'} size="sm">
                {currentPlan?.name || 'Free'} Plan
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {section === 'checkout'
                ? 'Review your plan, apply a promo coupon, and confirm payment.'
                : section === 'coupons'
                ? 'Generate 10%–100% single-use promo coupons. Codes expire automatically once redeemed.'
                : 'Manage your workspace subscription, usage limits, and upgrades.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSection('plans')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
              section === 'plans'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'bg-muted/50 text-muted-foreground hover:text-foreground'
            )}
          >
            Plans &amp; Usage
          </button>
          {isCouponAdmin && (
            <button
              type="button"
              onClick={() => setSection('coupons')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer',
                section === 'coupons'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 hover:bg-amber-500/20'
              )}
            >
              <Ticket className="w-3.5 h-3.5" />
              Coupon Studio
            </button>
          )}
        </div>
      </div>

      {/* ============================================================
          SECTION 1: PLANS & USAGE OVERVIEW
      ============================================================ */}
      {section === 'plans' && (
        <>
          {/* Current Plan Hero & Usage Meters */}
          <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CreditCard className="w-4 h-4 text-primary" />
                  <h2 className="text-base font-bold text-foreground">
                    Active Subscription: {currentPlan?.name || 'Free'}
                  </h2>
                  <Badge tone={sub?.status === 'TRIALING' ? 'warning' : 'success'} size="sm">
                    {sub?.status === 'TRIALING'
                      ? `Trial (${trialDaysLeft ?? 0}d left)`
                      : sub?.status || 'ACTIVE'}
                  </Badge>
                  {currentPlanId !== 'starter' && (
                    <Badge tone="info" size="sm">
                      {sub?.billingCycle === 'MONTHLY' ? 'Monthly Billing' : 'Yearly Billing'}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {currentPlan?.tagline}
                  {sub?.currentPeriodEnd ? ` · Renews ${formatDate(sub.currentPeriodEnd)}` : ''}
                  {sub?.cancelAtPeriodEnd ? ' · Cancellation scheduled at period end' : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {currentPlanId === 'starter' && !sub?.hasUsedTrial && (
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
                {currentPlanId !== 'enterprise' && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenCheckout(currentPlanId === 'starter' ? 'growth' : 'enterprise', billingCycle)}
                    className="h-8 text-xs font-semibold gap-1.5"
                  >
                    Upgrade Now
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                )}
                {sub && currentPlanId !== 'starter' && !sub.cancelAtPeriodEnd && (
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {usageMeters.map((m) => {
                const pct = m.limit ? Math.min(100, Math.round((m.used / m.limit) * 100)) : 0;
                const atLimit = m.limit !== null && m.used >= m.limit;
                const nearLimit = m.limit !== null && !atLimit && pct >= 80;
                return (
                  <div key={m.label} className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{m.label}</span>
                      <span
                        className={cn(
                          'font-mono font-bold',
                          atLimit
                            ? 'text-rose-600 dark:text-rose-400'
                            : nearLimit
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-foreground'
                        )}
                      >
                        {m.used} / {m.limit === null ? '∞' : m.limit}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          'h-full transition-all',
                          m.limit === null
                            ? 'bg-emerald-500/40 w-1/4'
                            : atLimit
                            ? 'bg-rose-500'
                            : nearLimit
                            ? 'bg-amber-500'
                            : 'bg-primary'
                        )}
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

          {/* Compare Plans + Monthly / Yearly Cards */}
          <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">Choose the Right Plan</h3>
                <p className="text-xs text-muted-foreground">
                  Upgrade, downgrade, or switch between Monthly &amp; Yearly billing anytime.
                </p>
              </div>
              <div className="inline-flex items-center p-1 rounded-lg bg-muted/50 border border-border self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setBillingCycle('MONTHLY')}
                  className={cn(
                    'px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                    billingCycle === 'MONTHLY'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('ANNUAL')}
                  className={cn(
                    'px-3 py-1 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer',
                    billingCycle === 'ANNUAL'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Yearly
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                    Save up to 19%
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((p) => {
                const isCurrentPlan = currentPlanId === p.id;
                const sameCycle = !isCurrentPlan || p.id === 'starter' || sub?.billingCycle === billingCycle;
                const targetRank = PLAN_RANK[p.id] || 1;
                const isUpgrade = targetRank > currentRank;
                const isDowngrade = targetRank < currentRank;
                const isCycleSwitch = isCurrentPlan && p.id !== 'starter' && !sameCycle;

                const unitPrice = billingCycle === 'MONTHLY' ? p.monthlyPriceInr : p.annualPriceInr;
                const yearlyTotal = p.annualPriceInr * 12;

                return (
                  <div
                    key={p.id}
                    className={cn(
                      'rounded-xl border p-5 flex flex-col justify-between gap-4 transition-all relative',
                      isCurrentPlan
                        ? 'border-primary ring-2 ring-primary/20 bg-primary/[0.03]'
                        : p.id === 'growth'
                        ? 'border-emerald-500/40 bg-card hover:border-primary/50'
                        : 'border-border bg-card hover:border-border/90'
                    )}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-bold text-foreground">{p.name}</div>
                        <div className="flex items-center gap-1.5">
                          {p.id === 'growth' && !isCurrentPlan && (
                            <Badge tone="info" size="sm">Most Popular</Badge>
                          )}
                          {isCurrentPlan && (
                            <Badge tone="success" size="sm">Current Plan</Badge>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground min-h-[34px]">{p.tagline}</p>

                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-extrabold text-foreground font-mono">
                            {formatInr(unitPrice)}
                          </span>
                          <span className="text-xs text-muted-foreground">/ month</span>
                        </div>
                        {p.annualPriceInr > 0 && billingCycle === 'ANNUAL' && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium mt-0.5">
                            Billed {formatInr(yearlyTotal)} / year (save {formatInr((p.monthlyPriceInr - p.annualPriceInr) * 12)}/yr)
                          </p>
                        )}
                        {p.monthlyPriceInr > 0 && billingCycle === 'MONTHLY' && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Or {formatInr(p.annualPriceInr)}/mo billed yearly
                          </p>
                        )}
                        {p.monthlyPriceInr === 0 && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Free forever · no card required
                          </p>
                        )}
                      </div>

                      <div className="border-t border-border pt-3 space-y-2">
                        {p.features.map((feat) => (
                          <div key={feat} className="flex items-start gap-2 text-xs text-foreground">
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button
                        type="button"
                        variant={isCurrentPlan && sameCycle ? 'outline' : isDowngrade ? 'outline' : 'primary'}
                        disabled={(isCurrentPlan && sameCycle) || busyAction !== null}
                        onClick={() => handlePlanCardAction(p)}
                        className={cn(
                          'w-full h-9 text-xs font-semibold gap-1.5',
                          (!isCurrentPlan || isCycleSwitch) && !isDowngrade ? 'btn-save' : ''
                        )}
                      >
                        {busyAction === `downgrade-${p.id}` ? (
                          'Updating...'
                        ) : isCurrentPlan && sameCycle ? (
                          'Active Plan'
                        ) : isCycleSwitch ? (
                          `Switch to ${billingCycle === 'ANNUAL' ? 'Yearly' : 'Monthly'}`
                        ) : isUpgrade ? (
                          <>
                            <span>Upgrade to {p.name}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          `Downgrade to ${p.name}`
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Feature Comparison Matrix */}
            <div className="pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                Feature &amp; Quota Comparison
              </h4>
              <div className="rounded-xl border border-border overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/40 border-b border-border text-muted-foreground">
                      <th className="py-2.5 px-3 font-semibold">Capability</th>
                      <th className={cn('py-2.5 px-3 font-semibold', currentPlanId === 'starter' && 'text-primary')}>
                        Free {currentPlanId === 'starter' ? '(You)' : ''}
                      </th>
                      <th className={cn('py-2.5 px-3 font-semibold', currentPlanId === 'growth' && 'text-primary')}>
                        Growth {currentPlanId === 'growth' ? '(You)' : ''}
                      </th>
                      <th className={cn('py-2.5 px-3 font-semibold', currentPlanId === 'enterprise' && 'text-primary')}>
                        Enterprise {currentPlanId === 'enterprise' ? '(You)' : ''}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.label} className="hover:bg-muted/20">
                        <td className="py-2 px-3 font-medium text-foreground">{row.label}</td>
                        <td className="py-2 px-3 text-muted-foreground">{row.starter}</td>
                        <td className="py-2 px-3 text-foreground">{row.growth}</td>
                        <td className="py-2 px-3 text-foreground font-medium">{row.enterprise}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Billing History */}
          <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Subscription Billing History</h3>
              </div>
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Atomic idempotent billing records
              </span>
            </div>

            {!snapshot?.billingHistory?.length ? (
              <div className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
                No subscription payments recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2.5 px-3 font-medium">Date</th>
                      <th className="py-2.5 px-3 font-medium">Plan &amp; Cycle</th>
                      <th className="py-2.5 px-3 font-medium">Coupon</th>
                      <th className="py-2.5 px-3 font-medium">Amount Paid</th>
                      <th className="py-2.5 px-3 font-medium">Method / Ref</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {snapshot.billingHistory.map((inv) => (
                      <tr key={inv.id} className="hover:bg-muted/20">
                        <td className="py-2.5 px-3 text-foreground whitespace-nowrap">{formatDate(inv.createdAt)}</td>
                        <td className="py-2.5 px-3 font-semibold text-foreground capitalize">
                          {inv.planId === 'starter' ? 'Free' : inv.planId} ({inv.billingCycle.toLowerCase()})
                        </td>
                        <td className="py-2.5 px-3">
                          {inv.couponCode ? (
                            <Badge tone="success" size="sm">
                              {inv.couponCode} (-{inv.discountPercent}%)
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-foreground">
                          {inv.discountAmountInr > 0 && (
                            <span className="line-through text-muted-foreground font-normal mr-1.5 text-[11px]">
                              {formatInr(inv.baseAmountInr)}
                            </span>
                          )}
                          {formatInr(inv.amountInr)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-muted-foreground">
                          {inv.paymentMethod} · {inv.paymentReference || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge tone={inv.status === 'PAID' ? 'success' : 'warning'} size="sm">
                            {inv.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setReceiptEntry(inv)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            View
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ============================================================
          SECTION 2: CHECKOUT & COUPON REDEMPTION PAGE
      ============================================================ */}
      {section === 'checkout' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Billing Cycle, Coupon Box & Payment Execution */}
          <div className="lg:col-span-7 space-y-5">
            {/* Step 1: Cycle & Plan Switcher */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-foreground">1. Confirm Plan &amp; Billing Cycle</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['MONTHLY', 'ANNUAL'] as const).map((cycle) => {
                  const selectedPlan = plans.find((p) => p.id === checkoutPlanId);
                  const perMonth = selectedPlan
                    ? cycle === 'MONTHLY'
                      ? selectedPlan.monthlyPriceInr
                      : selectedPlan.annualPriceInr
                    : 0;
                  const totalDue = cycle === 'ANNUAL' ? perMonth * 12 : perMonth;
                  const active = checkoutCycle === cycle;
                  return (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => setCheckoutCycle(cycle)}
                      className={cn(
                        'rounded-xl border p-3.5 text-left transition-all cursor-pointer',
                        active
                          ? 'border-primary ring-2 ring-primary/20 bg-primary/[0.04]'
                          : 'border-border hover:border-primary/40'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">
                          {cycle === 'ANNUAL' ? 'Yearly Plan' : 'Monthly Plan'}
                        </span>
                        {cycle === 'ANNUAL' && (
                          <Badge tone="success" size="sm">Best Value</Badge>
                        )}
                      </div>
                      <div className="mt-1.5 text-sm font-extrabold text-foreground font-mono">
                        {formatInr(totalDue)}
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {' '}
                          ({formatInr(perMonth)}/mo)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Promo Coupon */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BadgePercent className="w-4 h-4 text-primary" />
                  <h2 className="text-sm font-bold text-foreground">2. Apply Promo Coupon Code</h2>
                </div>
                <span className="text-[11px] text-muted-foreground">Single-use (10%–100% off)</span>
              </div>

              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <Input
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    if (couponError) setCouponError(null);
                  }}
                  placeholder="Enter coupon code (e.g. IK50-A1B2)"
                  className="uppercase font-mono text-xs h-9"
                  disabled={validatingCoupon || busyAction !== null}
                />
                {appliedCoupon ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                      setCouponError(null);
                    }}
                    className="h-9 px-3 text-xs shrink-0 gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    disabled={validatingCoupon || !couponInput.trim()}
                    className="h-9 px-4 text-xs font-semibold shrink-0"
                  >
                    {validatingCoupon ? 'Checking...' : 'Apply Coupon'}
                  </Button>
                )}
              </form>

              {couponError && (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{couponError}</span>
                </div>
              )}

              {appliedCoupon && checkoutPreview?.coupon && (
                <div className="rounded-xl bg-emerald-500/10 border-2 border-emerald-500/40 px-3.5 py-2.5 flex items-center justify-between gap-2 animate-in fade-in duration-150">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <Tag className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                        {checkoutPreview.coupon.code} applied — {checkoutPreview.coupon.discountPercent}% OFF!
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        You save {formatInr(checkoutPreview.pricing.discountAmountInr)} on this order.
                        {checkoutPreview.coupon.note ? ` · ${checkoutPreview.coupon.note}` : ''}
                      </div>
                    </div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
              )}
            </div>

            {/* Step 3: Payment Method (skipped cleanly on 100% coupon) */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-foreground">3. Payment Details</h2>

              {loadingPreview ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span>Preparing checkout &amp; UPI QR...</span>
                </div>
              ) : checkoutPreview && checkoutPreview.pricing.finalAmountInr === 0 && appliedCoupon ? (
                <div className="rounded-xl border-2 border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center gap-3">
                  <Gift className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                      100% Discount Covered by Coupon {appliedCoupon}
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      Net payable is ₹0. Click &ldquo;Activate Plan Free&rdquo; on the right to complete immediately.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {checkoutPreview?.payment?.cashfree?.enabled ? (
                      <button
                        type="button"
                        onClick={() => {
                          paymentMethodManualRef.current = true;
                          setPaymentMethod('CASHFREE');
                        }}
                        className={cn(
                          'rounded-lg border px-3.5 py-2.5 text-left flex items-center gap-2.5 cursor-pointer sm:col-span-2',
                          paymentMethod === 'CASHFREE'
                            ? 'border-primary bg-primary/[0.05] text-foreground'
                            : 'border-border text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <CreditCard className="w-4 h-4 text-primary shrink-0" />
                        <div>
                          <div className="text-xs font-bold">Cashfree Online Checkout (UPI, Cards, Netbanking)</div>
                          <div className="text-[10px] text-muted-foreground">Instant automated verification &amp; activation</div>
                        </div>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            paymentMethodManualRef.current = true;
                            setPaymentMethod('UPI');
                          }}
                          className={cn(
                            'rounded-lg border px-3.5 py-2.5 text-left flex items-center gap-2.5 cursor-pointer',
                            paymentMethod === 'UPI'
                              ? 'border-primary bg-primary/[0.05] text-foreground'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <QrCode className="w-4 h-4 text-primary shrink-0" />
                          <div>
                            <div className="text-xs font-bold">UPI QR + UTR Reference</div>
                            <div className="text-[10px] text-muted-foreground">GPay, PhonePe, Paytm, BHIM</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            paymentMethodManualRef.current = true;
                            setPaymentMethod('TEST_CONFIRMATION');
                          }}
                          className={cn(
                            'rounded-lg border px-3.5 py-2.5 text-left flex items-center gap-2.5 cursor-pointer',
                            paymentMethod === 'TEST_CONFIRMATION'
                              ? 'border-primary bg-primary/[0.05] text-foreground'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div>
                            <div className="text-xs font-bold">Test Payment Confirmation</div>
                            <div className="text-[10px] text-muted-foreground">Instant sandbox verification</div>
                          </div>
                        </button>
                      </>
                    )}
                  </div>

                  {paymentMethod === 'CASHFREE' && checkoutPreview?.payment?.cashfree?.enabled && (
                    <div className="rounded-xl border border-primary/25 bg-primary/[0.04] p-4 space-y-1.5 text-xs">
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                        Secured by Cashfree Payments ({checkoutPreview.payment.cashfree.mode === 'production' ? 'Live' : 'Sandbox'})
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Click the pay button on the right to launch Cashfree Checkout supporting UPI, Debit/Credit Cards, and Netbanking.
                      </p>
                    </div>
                  )}

                  {paymentMethod === 'UPI' && checkoutPreview?.payment && (
                    <div className="rounded-xl border border-border bg-muted/20 p-4 flex flex-col sm:flex-row items-center gap-4">
                      {checkoutPreview.payment.upiQrDataUrl && (
                        <div className="bg-white p-2 rounded-lg border border-border shrink-0">
                          <img
                            src={checkoutPreview.payment.upiQrDataUrl}
                            alt="Subscription UPI QR"
                            className="w-36 h-36 object-contain"
                          />
                        </div>
                      )}
                      <div className="flex-1 space-y-2.5 w-full">
                        <div className="text-xs text-foreground">
                          Scan with any UPI app to pay{' '}
                          <span className="font-mono font-bold text-primary">
                            {formatInr(checkoutPreview.pricing.finalAmountInr)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-muted-foreground">UPI ID:</span>
                          <code className="px-2 py-0.5 rounded bg-muted font-mono text-foreground">
                            {checkoutPreview.payment.upiId}
                          </code>
                          <button
                            type="button"
                            onClick={() => void copyToClipboard(checkoutPreview.payment.upiId, 'UPI ID copied')}
                            className="text-primary hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-foreground block">
                            UPI UTR / Transaction Reference
                          </label>
                          <Input
                            value={utrReference}
                            onChange={(e) => setUtrReference(e.target.value)}
                            placeholder="Enter 12-digit UTR or payment ref (optional in demo)"
                            className="h-8 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'TEST_CONFIRMATION' && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                      Test Payment Confirmation records an instant paid subscription invoice reference without waiting for bank settlement.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right: Order Summary Card */}
          <div className="lg:col-span-5 bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4 lg:sticky lg:top-4">
            <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">
              Order Summary
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Selected Plan</span>
                <span className="font-bold text-foreground">{checkoutPreview?.plan?.name || checkoutPlanId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Billing Cycle</span>
                <span className="font-semibold text-foreground">
                  {checkoutCycle === 'ANNUAL' ? 'Yearly (12 months)' : 'Monthly (1 month)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Base Amount</span>
                <span className="font-mono text-foreground">
                  {formatInr(checkoutPreview?.pricing?.baseAmountInr ?? 0)}
                </span>
              </div>

              {checkoutPreview && checkoutPreview.pricing.discountAmountInr > 0 && (
                <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                  <span>
                    Coupon ({checkoutPreview.pricing.couponCode} · -{checkoutPreview.pricing.discountPercent}%)
                  </span>
                  <span className="font-mono">-{formatInr(checkoutPreview.pricing.discountAmountInr)}</span>
                </div>
              )}

              <div className="border-t border-border pt-3 flex items-baseline justify-between">
                <span className="text-sm font-bold text-foreground">Total Payable</span>
                <div className="text-right">
                  {checkoutPreview && checkoutPreview.pricing.discountAmountInr > 0 && (
                    <span className="text-xs line-through text-muted-foreground font-mono mr-2">
                      {formatInr(checkoutPreview.pricing.baseAmountInr)}
                    </span>
                  )}
                  <span className="text-xl font-extrabold text-primary font-mono">
                    {formatInr(checkoutPreview?.pricing?.finalAmountInr ?? 0)}
                  </span>
                </div>
              </div>
            </div>

            <Button
              type="button"
              disabled={loadingPreview || !checkoutPreview || busyAction !== null}
              onClick={handleCompletePayment}
              className="w-full h-10 text-xs font-bold btn-save gap-2"
            >
              {busyAction === 'complete-checkout' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Activating Subscription...
                </>
              ) : checkoutPreview?.pricing?.finalAmountInr === 0 ? (
                <>
                  <Sparkles className="w-4 h-4" />
                  Activate Plan Free
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm Payment ({formatInr(checkoutPreview?.pricing?.finalAmountInr ?? 0)})
                </>
              )}
            </Button>

            {appliedCoupon && (
              <p className="text-[11px] text-center text-muted-foreground">
                Note: Coupon <span className="font-mono font-semibold">{appliedCoupon}</span> expires automatically immediately after successful activation.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 3: COUPON GENERATOR STUDIO (inaiyakanakku@gmail.com ONLY)
      ============================================================ */}
      {section === 'coupons' && isCouponAdmin && (
        <div className="space-y-6">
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

          <form
            onSubmit={handleGenerateCoupon}
            className="bg-card border border-border rounded-xl p-5 sm:p-6 shadow-2xs space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">Generate Single-Use Promo Coupon</h2>
                <p className="text-xs text-muted-foreground">
                  Authorized for <span className="font-mono font-semibold text-foreground">{userEmail || 'inaiyakanakku@gmail.com'}</span>. Each coupon automatically expires after 1 redemption.
                </p>
              </div>
              <Badge tone="warning" size="sm">10% – 100% · Auto-Expires On Use</Badge>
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
      )}

      {/* Printable Receipt Modal */}
      {receiptEntry && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setReceiptEntry(null)}>
          <div
            className="bg-card border border-border rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">Subscription Receipt</h3>
                <p className="text-[11px] text-muted-foreground">Inaiya Kanakku SaaS Billing</p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptEntry(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Receipt Reference</span>
                <span className="font-mono font-semibold text-foreground">{receiptEntry.paymentReference || receiptEntry.id.slice(0, 8)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Date</span>
                <span className="text-foreground">{formatDate(receiptEntry.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plan</span>
                <span className="font-semibold capitalize text-foreground">
                  {receiptEntry.planId === 'starter' ? 'Free' : receiptEntry.planId} ({receiptEntry.billingCycle})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Base Price</span>
                <span className="font-mono text-foreground">{formatInr(receiptEntry.baseAmountInr)}</span>
              </div>
              {receiptEntry.discountAmountInr > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Coupon ({receiptEntry.couponCode} · -{receiptEntry.discountPercent}%)</span>
                  <span className="font-mono">-{formatInr(receiptEntry.discountAmountInr)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-sm font-bold">
                <span>Amount Paid</span>
                <span className="font-mono text-primary">{formatInr(receiptEntry.amountInr)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                Print Receipt
              </Button>
              <Button type="button" size="sm" onClick={() => setReceiptEntry(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
