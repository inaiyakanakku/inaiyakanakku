import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Copy,
  Check,
  Send,
  GitFork,
  Building2,
  Boxes,
  FileText,
  Workflow,
  Palette,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  PlusCircle,
  Sliders,
  Layers,
  Sparkles,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { appConfirm } from '@/lib/appDialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface CopyCustomizationsSectionProps {
  activeCompany: any;
  token: string | null;
  currentUser: any;
  showToast: (msg: string, isError?: boolean) => void;
  initialToken?: string;
}

interface CustomizationManifest {
  modules?: Array<{ id: string; api_name: string; label_singular: string; icon?: string }>;
  modulesCount: number;
  fieldsCount: number;
  templates?: Array<{ id: string; name: string; module_api_name: string }>;
  templatesCount: number;
  layoutsCount: number;
  workflows?: Array<{ id: string; name: string; trigger_module: string }>;
  workflowsCount: number;
  theme?: any;
  settingsCount: number;
}

interface TransferRecord {
  id: string;
  source_company_id: string;
  recipient_email: string;
  target_company_name: string | null;
  target_company_name_resolved?: string | null;
  transfer_token: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
  customization_manifest: CustomizationManifest;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  creator_name?: string;
}

export function CopyCustomizationsSection({
  activeCompany,
  token,
  currentUser,
  showToast,
  initialToken,
}: CopyCustomizationsSectionProps) {
  useUserDateTimePreferences();
  // Form states
  const [recipientEmail, setRecipientEmail] = useState('');
  const [targetOrgName, setTargetOrgName] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [lastSentInviteUrl, setLastSentInviteUrl] = useState<string | null>(null);
  const [lastEmailError, setLastEmailError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Transfers listing
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [loadingTransfers, setLoadingTransfers] = useState(false);

  // Live source manifest summary
  const [sourceManifest, setSourceManifest] = useState<CustomizationManifest | null>(null);

  // Accept claim modal / view states
  const [activeClaimToken, setActiveClaimToken] = useState<string | null>(() => {
    if (initialToken) return initialToken;
    if (typeof window !== 'undefined') {
      const hashParams = new URLSearchParams(window.location.hash.split('?')[1] || '');
      const searchParams = new URLSearchParams(window.location.search);
      return hashParams.get('token') || searchParams.get('token') || null;
    }
    return null;
  });

  const [inspectData, setInspectData] = useState<any>(null);
  const [loadingInspect, setLoadingInspect] = useState(false);
  const [claimMode, setClaimMode] = useState<'NEW_ORG' | 'EXISTING_ORG'>('NEW_ORG');
  const [newOrgForm, setNewOrgForm] = useState({
    displayName: '',
    legalName: '',
    countryCode: 'IN',
    baseCurrency: 'INR',
  });
  const [selectedTargetOrgId, setSelectedTargetOrgId] = useState<string>('');
  const [acceptingTransfer, setAcceptingTransfer] = useState(false);
  const [transferSuccessOrg, setTransferSuccessOrg] = useState<any>(null);
  const [claimFailureMessage, setClaimFailureMessage] = useState<string | null>(null);

  // Fetch list of sent transfers
  const fetchTransfers = useCallback(async () => {
    if (!token || !activeCompany?.id) return;
    setLoadingTransfers(true);
    try {
      const res = await fetch(`/api/v1/customization-transfers?companyId=${activeCompany.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setTransfers(data.data);
      }
    } catch (err) {
      console.error('Failed to load transfers:', err);
    } finally {
      setLoadingTransfers(false);
    }
  }, [token, activeCompany?.id]);

  // Fetch source manifest preview
  const fetchSourceManifest = useCallback(async () => {
    if (!token || !activeCompany?.id) return;
    try {
      const [modsRes, tmplRes, wfRes] = await Promise.all([
        fetch('/api/v1/custom-modules', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/v1/templates', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/v1/workflows', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      const [modsData, tmplData, wfData] = await Promise.all([
        modsRes.ok ? modsRes.json() : { data: [] },
        tmplRes.ok ? tmplRes.json() : { data: [] },
        wfRes.ok ? wfRes.json() : { data: [] },
      ]);

      const modules = Array.isArray(modsData.data) ? modsData.data : [];
      const templates = Array.isArray(tmplData.data) ? tmplData.data : [];
      const workflows = Array.isArray(wfData.data) ? wfData.data : [];

      setSourceManifest({
        modules,
        modulesCount: modules.length,
        fieldsCount: modules.reduce((acc: number, m: any) => acc + (parseInt(m.field_count || 0, 10) || 0), 0),
        templates,
        templatesCount: templates.length,
        layoutsCount: 0,
        workflows,
        workflowsCount: workflows.length,
        settingsCount: 1,
      });
    } catch (err) {
      console.error('Failed to load source manifest preview:', err);
    }
  }, [token, activeCompany?.id]);

  useEffect(() => {
    fetchTransfers();
    fetchSourceManifest();
  }, [fetchTransfers, fetchSourceManifest]);

  // Inspect claim token
  const inspectToken = useCallback(async (tokenToInspect: string) => {
    setLoadingInspect(true);
    setClaimFailureMessage(null);
    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/customization-transfers/inspect/${tokenToInspect}`, { headers });
      const json = await res.json();
      if (res.ok && json.data) {
        setInspectData(json.data);
        if (json.data.targetCompanyName) {
          setNewOrgForm((prev) => ({
            ...prev,
            displayName: json.data.targetCompanyName,
            legalName: json.data.targetCompanyName,
          }));
        } else if (json.data.sourceCompany?.displayName) {
          const suggested = `${json.data.sourceCompany.displayName} (New Org)`;
          setNewOrgForm((prev) => ({
            ...prev,
            displayName: suggested,
            legalName: suggested,
          }));
        }
      } else {
        setClaimFailureMessage(json.error?.message || 'Failed to inspect customization transfer link.');
      }
    } catch (err: any) {
      setClaimFailureMessage(err.message || 'Error communicating with server.');
    } finally {
      setLoadingInspect(false);
    }
  }, [token]);

  useEffect(() => {
    if (activeClaimToken) {
      inspectToken(activeClaimToken);
    }
  }, [activeClaimToken, inspectToken]);

  // Send Invitation Form Submit
  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail || !recipientEmail.trim() || !recipientEmail.includes('@')) {
      showToast('Please enter a valid recipient email address.', true);
      return;
    }

    setSendingInvite(true);
    setLastSentInviteUrl(null);
    setLastEmailError(null);
    setCopiedLink(false);

    try {
      const res = await fetch('/api/v1/customization-transfers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipientEmail: recipientEmail.trim(),
          targetOrgName: targetOrgName.trim() || undefined,
          message: inviteMessage.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to send customization transfer.');
      }

      if (data.emailSent) {
        showToast(`Customization transfer invitation emailed to ${recipientEmail.trim()}!`);
        setLastEmailError(null);
      } else {
        const errDetail = data.emailError || 'Mail transport is not configured yet in Settings -> Email & SMTP.';
        setLastEmailError(errDetail);
        showToast(`Invite link created, but email failed to send: ${errDetail}`, true);
      }
      setLastSentInviteUrl(data.inviteUrl);
      setRecipientEmail('');
      setTargetOrgName('');
      setInviteMessage('');
      fetchTransfers();
    } catch (err: any) {
      showToast(err.message || 'Failed to send transfer invitation.', true);
    } finally {
      setSendingInvite(false);
    }
  };

  // Copy Link Helper
  const copyToClipboard = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      showToast('Invitation link copied to clipboard!');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast('Could not access clipboard. Please copy link manually.', true);
    }
  };

  // Resend invitation
  const handleResend = async (id: string, email: string) => {
    try {
      const res = await fetch(`/api/v1/customization-transfers/${id}/resend`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to resend invitation.');
      if (data.emailSent) {
        showToast(`Invitation reminder emailed to ${email}!`);
        setLastEmailError(null);
      } else {
        const errDetail = data.emailError || 'Mail transport is not configured yet in Settings -> Email & SMTP.';
        setLastEmailError(errDetail);
        showToast(`Invite link refreshed, but email failed: ${errDetail}`, true);
      }
      if (data.inviteUrl) {
        setLastSentInviteUrl(data.inviteUrl);
      }
      fetchTransfers();
    } catch (err: any) {
      showToast(err.message || 'Failed to resend invitation.', true);
    }
  };

  // Revoke invitation
  const handleRevoke = async (id: string) => {
    if (!(await appConfirm({ title: 'Revoke Transfer', message: 'Are you sure you want to revoke this customization transfer? The recipient link will be invalidated.', confirmLabel: 'Revoke' }))) {
      return;
    }
    try {
      const res = await fetch(`/api/v1/customization-transfers/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || 'Failed to revoke transfer.');
      }
      showToast('Transfer invitation revoked.');
      fetchTransfers();
    } catch (err: any) {
      showToast(err.message || 'Failed to revoke transfer.', true);
    }
  };

  // Check selected target org customization status
  const selectedOrgData = useMemo(() => {
    if (!inspectData?.userOrganizations || !selectedTargetOrgId) return null;
    return inspectData.userOrganizations.find((o: any) => o.id === selectedTargetOrgId) || null;
  }, [inspectData?.userOrganizations, selectedTargetOrgId]);

  // Accept Transfer Handler
  const handleAcceptTransfer = async () => {
    if (!activeClaimToken) return;
    setAcceptingTransfer(true);
    setClaimFailureMessage(null);

    try {
      let body: any = {
        token: activeClaimToken,
        action: claimMode === 'NEW_ORG' ? 'CREATE_NEW_ORG' : 'APPLY_TO_EXISTING_ORG',
      };

      if (claimMode === 'NEW_ORG') {
        if (!newOrgForm.displayName.trim()) {
          showToast('Organization name is required.', true);
          setAcceptingTransfer(false);
          return;
        }
        body.newOrg = {
          displayName: newOrgForm.displayName.trim(),
          legalName: newOrgForm.legalName.trim() || newOrgForm.displayName.trim(),
          countryCode: newOrgForm.countryCode,
          baseCurrency: newOrgForm.baseCurrency,
        };
      } else {
        if (!selectedTargetOrgId) {
          showToast('Please select a target organization.', true);
          setAcceptingTransfer(false);
          return;
        }
        body.targetCompanyId = selectedTargetOrgId;
      }

      const res = await fetch('/api/v1/customization-transfers/accept', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        // Show required failure message
        const failure = data.error?.message || 'Failed to copy customizations.';
        setClaimFailureMessage(failure);
        showToast(failure, true);
        setAcceptingTransfer(false);
        return;
      }

      setTransferSuccessOrg(data.data?.targetCompany || { displayName: 'New Organization' });
      showToast(data.data?.message || 'Customizations copied successfully!');
    } catch (err: any) {
      const msg = err.message || 'An unexpected error occurred during transfer.';
      setClaimFailureMessage(msg);
      showToast(msg, true);
    } finally {
      setAcceptingTransfer(false);
    }
  };

  // Helper to switch company
  const handleSwitchToCopiedCompany = async (targetId: string) => {
    try {
      const res = await fetch('/api/v1/me/active-company', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ companyId: targetId }),
      });
      if (res.ok) {
        window.location.hash = '#/overview';
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* ---------------------------------------------------------------- */}
      {/* CLAIM / ACCEPT INVITATION MODAL / BANNER (When token is loaded)   */}
      {/* ---------------------------------------------------------------- */}
      {activeClaimToken && (
        <div className="p-6 bg-card border-2 border-primary/30 rounded-2xl shadow-xl space-y-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs">
                <GitFork className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                  Accept Organization Customizations
                  <Badge tone="outline" className="bg-primary/5 border-primary/20 text-primary text-2xs">
                    Invitation Active
                  </Badge>
                </h3>
                <p className="text-xs text-muted-foreground">
                  Import structural templates, modules, and configurations into a clean organization.
                </p>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveClaimToken(null);
                setInspectData(null);
                setClaimFailureMessage(null);
                setTransferSuccessOrg(null);
                window.history.replaceState({}, '', '#/settings/copy_customizations');
              }}
              className="self-start sm:self-auto text-xs"
            >
              Dismiss Claim Banner
            </Button>
          </div>

          {loadingInspect ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
              <RefreshCw className="h-8 w-8 text-primary animate-spin" />
              <p className="text-sm font-medium text-muted-foreground">Loading customization manifest...</p>
            </div>
          ) : transferSuccessOrg ? (
            /* SUCCESS STATE */
            <div className="p-6 bg-emerald-500/10 border border-emerald-500/30 rounded-xl space-y-4 text-center">
              <div className="w-12 h-12 bg-emerald-500/20 text-emerald-600 rounded-full mx-auto flex items-center justify-center">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-foreground">Customizations Cloned Successfully!</h4>
                <p className="text-xs text-muted-foreground max-w-lg mx-auto">
                  All custom modules, fields, document templates, page layouts, workflows, and theme styles were copied to{' '}
                  <span className="font-semibold text-foreground">{transferSuccessOrg.displayName}</span>. No transactional records were transferred.
                </p>
              </div>
              <div className="pt-2 flex justify-center gap-3">
                <Button
                  variant="primary"
                  onClick={() => handleSwitchToCopiedCompany(transferSuccessOrg.id)}
                  className="gap-2 text-xs"
                >
                  <Building2 className="h-4 w-4" />
                  Open {transferSuccessOrg.displayName}
                </Button>
              </div>
            </div>
          ) : inspectData ? (
            /* INSPECTION & CLAIM CONFIGURATION */
            <div className="space-y-6">
              {/* Transfer Details Card */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-muted/40 rounded-xl border border-border/60">
                <div>
                  <span className="text-2xs text-muted-foreground uppercase font-semibold">Source Organization</span>
                  <div className="text-sm font-bold text-foreground flex items-center gap-1.5 mt-0.5">
                    <Building2 className="h-4 w-4 text-primary" />
                    {inspectData.sourceCompany?.displayName || 'Master Organization'}
                  </div>
                </div>
                <div>
                  <span className="text-2xs text-muted-foreground uppercase font-semibold">Invited By</span>
                  <div className="text-sm text-foreground mt-0.5">
                    {inspectData.sender?.name || inspectData.sender?.email || 'Admin'}
                  </div>
                </div>
                <div>
                  <span className="text-2xs text-muted-foreground uppercase font-semibold">Manifest Contents</span>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-2xs font-medium">
                      {inspectData.manifest?.modulesCount || 0} Modules
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-2xs font-medium">
                      {inspectData.manifest?.templatesCount || 0} Templates
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-2xs font-medium">
                      {inspectData.manifest?.workflowsCount || 0} Workflows
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 text-2xs font-medium">
                      Theme & Branding
                    </span>
                  </div>
                </div>
              </div>

              {/* Strict Failure Message Display (if pre-condition was violated) */}
              {claimFailureMessage && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-600 dark:text-rose-400 flex items-start gap-3 shadow-xs animate-in shake">
                  <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wide">Customization Copy Pre-Condition Blocked</div>
                    <div className="text-xs leading-relaxed">{claimFailureMessage}</div>
                  </div>
                </div>
              )}

              {/* Mode Selection */}
              <div className="space-y-4">
                <label className="text-xs font-semibold text-foreground">Select Destination for Customizations:</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setClaimMode('NEW_ORG');
                      setClaimFailureMessage(null);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                      claimMode === 'NEW_ORG'
                        ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs'
                        : 'border-border bg-card hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                        <PlusCircle className="h-4 w-4 text-primary" />
                        Create New Organization
                      </div>
                      <Badge tone="outline" className="bg-emerald-500/10 text-emerald-600 text-3xs">
                        Recommended
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Creates a pristine, zero-conflict organization configured with these customizations right out of the box.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setClaimMode('EXISTING_ORG');
                      setClaimFailureMessage(null);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                      claimMode === 'EXISTING_ORG'
                        ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs'
                        : 'border-border bg-card hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                        <Building2 className="h-4 w-4 text-primary" />
                        Apply to Existing Organization
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Only allowed if the target organization is clean with no prior custom modules, fields, or templates.
                    </p>
                  </button>
                </div>
              </div>

              {/* Mode A: New Org Form */}
              {claimMode === 'NEW_ORG' && (
                <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-4 animate-in fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">
                        New Organization Display Name <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        type="text"
                        value={newOrgForm.displayName}
                        onChange={(e) =>
                          setNewOrgForm((prev) => ({
                            ...prev,
                            displayName: e.target.value,
                            legalName: prev.legalName || e.target.value,
                          }))
                        }
                        placeholder="e.g. Acme Overseas Corp"
                        className="text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">Legal / Registered Name</label>
                      <Input
                        type="text"
                        value={newOrgForm.legalName}
                        onChange={(e) => setNewOrgForm((prev) => ({ ...prev, legalName: e.target.value }))}
                        placeholder="e.g. Acme Overseas Private Limited"
                        className="text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">Country Code</label>
                      <Input
                        type="text"
                        maxLength={2}
                        value={newOrgForm.countryCode}
                        onChange={(e) => setNewOrgForm((prev) => ({ ...prev, countryCode: e.target.value.toUpperCase() }))}
                        placeholder="IN"
                        className="text-xs font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">Base Currency</label>
                      <Input
                        type="text"
                        maxLength={3}
                        value={newOrgForm.baseCurrency}
                        onChange={(e) => setNewOrgForm((prev) => ({ ...prev, baseCurrency: e.target.value.toUpperCase() }))}
                        placeholder="INR"
                        className="text-xs font-mono uppercase"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-2xs text-muted-foreground">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    <span>You will automatically be assigned as Owner of this new organization.</span>
                  </div>
                </div>
              )}

              {/* Mode B: Existing Org Selection & Customization Pre-Check */}
              {claimMode === 'EXISTING_ORG' && (
                <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-4 animate-in fade-in">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      Choose Destination Organization <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={selectedTargetOrgId}
                      onChange={(e) => {
                        setSelectedTargetOrgId(e.target.value);
                        setClaimFailureMessage(null);
                      }}
                      className="w-full text-xs p-2.5 rounded-lg border border-border bg-card text-foreground focus:ring-2 focus:ring-primary focus:outline-hidden"
                    >
                      <option value="">-- Select an Organization --</option>
                      {inspectData.userOrganizations?.map((org: any) => (
                        <option key={org.id} value={org.id}>
                          {org.displayName} ({org.role || 'Member'}) -{' '}
                          {org.hasCustomizations ? '⚠️ Contains Customizations' : '✓ Clean (0 Customizations)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Pre-Check Alert for selected existing org */}
                  {selectedOrgData && (
                    <div className="animate-in fade-in">
                      {selectedOrgData.hasCustomizations ? (
                        <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-600 dark:text-rose-400 text-xs space-y-2">
                          <div className="flex items-center gap-2 font-bold">
                            <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
                            <span>Pre-Condition Failure: Organization is Not Clean</span>
                          </div>
                          <p className="text-2xs leading-relaxed">
                            <span className="font-semibold">{selectedOrgData.displayName}</span> already contains existing custom
                            configurations:
                          </p>
                          <ul className="list-disc pl-5 text-2xs space-y-0.5">
                            {selectedOrgData.customizationDetails?.modulesCount > 0 && (
                              <li>{selectedOrgData.customizationDetails.modulesCount} custom modules</li>
                            )}
                            {selectedOrgData.customizationDetails?.fieldsCount > 0 && (
                              <li>{selectedOrgData.customizationDetails.fieldsCount} custom fields</li>
                            )}
                            {selectedOrgData.customizationDetails?.workflowsCount > 0 && (
                              <li>{selectedOrgData.customizationDetails.workflowsCount} custom workflows</li>
                            )}
                            {selectedOrgData.customizationDetails?.customTemplatesCount > 0 && (
                              <li>{selectedOrgData.customizationDetails.customTemplatesCount} custom document templates</li>
                            )}
                            {selectedOrgData.customizationDetails?.customLayoutsCount > 0 && (
                              <li>{selectedOrgData.customizationDetails.customLayoutsCount} custom layouts</li>
                            )}
                          </ul>
                          <p className="text-2xs font-semibold pt-1">
                            To protect your organization against conflicting schemas, customizations can only be copied into a
                            fresh, uncustomized organization. Please choose "Create New Organization" instead.
                          </p>
                        </div>
                      ) : (
                        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-600 text-xs flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                          <span>
                            <strong>Clean Organization Verified:</strong> {selectedOrgData.displayName} has 0 pre-existing
                            customizations and is eligible to receive this package.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  variant="primary"
                  onClick={handleAcceptTransfer}
                  disabled={
                    acceptingTransfer ||
                    (claimMode === 'EXISTING_ORG' && (!selectedTargetOrgId || selectedOrgData?.hasCustomizations)) ||
                    (claimMode === 'NEW_ORG' && !newOrgForm.displayName.trim())
                  }
                  className="gap-2 text-xs"
                >
                  {acceptingTransfer ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Cloning Customizations...
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Accept & Clone Customizations
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* SENDER: SEND TRANSFER INVITATION SECTION                         */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Form & Manifest Preview */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 bg-card border border-border rounded-2xl shadow-xs space-y-6">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <Copy className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-foreground">Copy Customizations to Another Organization</h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Export and replicate all custom modules, custom fields, document templates, page layouts, workflows, branding,
                and system preferences to another organization via a secure invitation link.
              </p>
            </div>

            {/* Privacy and Records Guarantee Banner */}
            <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-xl flex items-start gap-3">
              <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <span className="font-semibold text-blue-900 dark:text-blue-200">Strict Records & Privacy Guarantee</span>
                <p className="text-blue-800/80 dark:text-blue-300/80 text-2xs leading-relaxed">
                  Only structural configurations and design blueprints are copied. <strong>Zero transactional records</strong>{' '}
                  (invoices, customers, payments, expenses, orders, bank credentials, or accounting ledgers) will ever be transferred.
                </p>
              </div>
            </div>

            {/* Customization Manifest Summary */}
            <div className="p-4 bg-muted/30 border border-border/80 rounded-xl space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  What will be copied from {activeCompany?.displayName || 'this Organization'}:
                </span>
                <span className="text-2xs text-muted-foreground">Snapshot upon invitation</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="p-2.5 bg-card border border-border rounded-lg space-y-0.5">
                  <span className="text-3xs text-muted-foreground uppercase font-bold flex items-center gap-1">
                    <Boxes className="h-3 w-3 text-primary" /> Modules
                  </span>
                  <div className="text-sm font-bold text-foreground">{sourceManifest?.modulesCount || 0} Custom Modules</div>
                </div>

                <div className="p-2.5 bg-card border border-border rounded-lg space-y-0.5">
                  <span className="text-3xs text-muted-foreground uppercase font-bold flex items-center gap-1">
                    <Sliders className="h-3 w-3 text-blue-500" /> Fields
                  </span>
                  <div className="text-sm font-bold text-foreground">{sourceManifest?.fieldsCount || 0} Custom Fields</div>
                </div>

                <div className="p-2.5 bg-card border border-border rounded-lg space-y-0.5">
                  <span className="text-3xs text-muted-foreground uppercase font-bold flex items-center gap-1">
                    <FileText className="h-3 w-3 text-emerald-500" /> Templates
                  </span>
                  <div className="text-sm font-bold text-foreground">{sourceManifest?.templatesCount || 0} PDF & Studio</div>
                </div>

                <div className="p-2.5 bg-card border border-border rounded-lg space-y-0.5">
                  <span className="text-3xs text-muted-foreground uppercase font-bold flex items-center gap-1">
                    <Workflow className="h-3 w-3 text-purple-500" /> Workflows
                  </span>
                  <div className="text-sm font-bold text-foreground">{sourceManifest?.workflowsCount || 0} Automations</div>
                </div>

                <div className="p-2.5 bg-card border border-border rounded-lg space-y-0.5">
                  <span className="text-3xs text-muted-foreground uppercase font-bold flex items-center gap-1">
                    <Palette className="h-3 w-3 text-rose-500" /> Branding
                  </span>
                  <div className="text-sm font-bold text-foreground">Theme & CSS</div>
                </div>

                <div className="p-2.5 bg-card border border-border rounded-lg space-y-0.5">
                  <span className="text-3xs text-muted-foreground uppercase font-bold flex items-center gap-1">
                    <Layers className="h-3 w-3 text-amber-500" /> Preferences
                  </span>
                  <div className="text-sm font-bold text-foreground">Numbering & Rules</div>
                </div>
              </div>
            </div>

            {/* Invitation Form */}
            <form onSubmit={handleSendInvite} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Recipient Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="partner@company.com"
                    className="text-xs pl-8"
                  />
                  <Send className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                </div>
                <p className="text-2xs text-muted-foreground mt-1">
                  A secure one-time transfer link will be sent to this email address to create or configure the new organization.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Suggested Target Organization Name <span className="text-2xs font-normal text-muted-foreground">(Optional)</span>
                </label>
                <Input
                  type="text"
                  value={targetOrgName}
                  onChange={(e) => setTargetOrgName(e.target.value)}
                  placeholder="e.g. Acme Retail Branch 2"
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Personal Note <span className="text-2xs font-normal text-muted-foreground">(Optional)</span>
                </label>
                <Textarea
                  value={inviteMessage}
                  onChange={(e) => setInviteMessage(e.target.value)}
                  placeholder="e.g. Please accept this invitation to set up your branch with our standardized billing templates and module fields."
                  rows={2}
                  className="text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <Button type="submit" variant="primary" disabled={sendingInvite} className="gap-2 text-xs">
                  {sendingInvite ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Generating Transfer & Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Send Customization Invite
                    </>
                  )}
                </Button>
              </div>
            </form>

            {/* Last Sent Link Feedback Banner */}
            {lastSentInviteUrl && (
              <div
                className={cn(
                  'p-4 border rounded-xl space-y-2 animate-in fade-in',
                  lastEmailError
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-emerald-500/10 border-emerald-500/30'
                )}
              >
                <div
                  className={cn(
                    'flex items-center justify-between text-xs font-bold',
                    lastEmailError
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    {lastEmailError ? (
                      <AlertCircle className="h-4 w-4 text-amber-500" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    )}
                    {lastEmailError
                      ? 'Invitation Link Generated (Email Not Sent)'
                      : 'Invitation Link Generated & Emailed!'}
                  </span>
                  <span className="text-3xs text-muted-foreground">Expires in 7 days</span>
                </div>
                {lastEmailError && (
                  <p className="text-2xs text-amber-700 dark:text-amber-300">
                    {lastEmailError} You can still copy and share the link below, or configure sending under{' '}
                    <strong>Settings → Email &amp; SMTP Delivery</strong>.
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={lastSentInviteUrl}
                    className="text-2xs font-mono bg-card text-foreground select-all"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyToClipboard(lastSentInviteUrl)}
                    className="gap-1.5 text-xs shrink-0"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedLink ? 'Copied!' : 'Copy Link'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Sent Invitations History */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 bg-card border border-border rounded-2xl shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                Sent Customization Invites
              </h4>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchTransfers}
                disabled={loadingTransfers}
                className="h-7 w-7 p-0"
                title="Refresh invites"
              >
                <RefreshCw className={`h-3 w-3 ${loadingTransfers ? 'animate-spin' : ''}`} />
              </Button>
            </div>

            {loadingTransfers ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Loading transfers...</div>
            ) : transfers.length === 0 ? (
              <div className="py-8 text-center space-y-2 border border-dashed border-border rounded-xl">
                <Copy className="h-6 w-6 text-muted-foreground mx-auto opacity-50" />
                <p className="text-xs text-muted-foreground">No customization transfer invites sent yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {transfers.map((t) => {
                  const isPending = t.status === 'PENDING';
                  const isAccepted = t.status === 'ACCEPTED';
                  const isExpired = t.status === 'EXPIRED';
                  const isRevoked = t.status === 'REVOKED';

                  const inviteLink = `${window.location.origin}/#/settings/copy_customizations?token=${t.transfer_token}`;

                  return (
                    <div
                      key={t.id}
                      className="p-3.5 bg-muted/20 border border-border rounded-xl space-y-2 text-xs transition-colors hover:bg-muted/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 truncate">
                          <div className="font-semibold text-foreground truncate">{t.recipient_email}</div>
                          {t.target_company_name && (
                            <div className="text-2xs text-muted-foreground truncate">
                              Target: {t.target_company_name_resolved || t.target_company_name}
                            </div>
                          )}
                        </div>

                        {/* Status Badge */}
                        {isPending && (
                          <Badge tone="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-3xs">
                            <Clock className="h-2.5 w-2.5 mr-1" /> Pending
                          </Badge>
                        )}
                        {isAccepted && (
                          <Badge tone="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-3xs">
                            <CheckCircle2 className="h-2.5 w-2.5 mr-1" /> Accepted
                          </Badge>
                        )}
                        {isExpired && (
                          <Badge tone="outline" className="bg-muted text-muted-foreground text-3xs">
                            Expired
                          </Badge>
                        )}
                        {isRevoked && (
                          <Badge tone="outline" className="bg-rose-500/10 text-rose-600 border-rose-500/20 text-3xs">
                            <XCircle className="h-2.5 w-2.5 mr-1" /> Revoked
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-2xs text-muted-foreground pt-1 border-t border-border/50">
                        <span>Sent {formatAppDate(t.created_at)}</span>

                        {isPending && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyToClipboard(inviteLink)}
                              className="p-1 hover:text-foreground text-muted-foreground rounded cursor-pointer"
                              title="Copy Link"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResend(t.id, t.recipient_email)}
                              className="p-1 hover:text-foreground text-muted-foreground rounded cursor-pointer"
                              title="Resend Email"
                            >
                              <RefreshCw className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRevoke(t.id)}
                              className="p-1 hover:text-rose-600 text-muted-foreground rounded cursor-pointer"
                              title="Revoke Invitation"
                            >
                              <XCircle className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
