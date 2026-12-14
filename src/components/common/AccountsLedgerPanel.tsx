import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer, DrawerContent, DrawerFooter } from '@/components/ui/drawer';
import { InlineError } from '@/components/ui/inline-error';
import { notifySuccess } from '@/lib/notify';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface LedgerAccount {
  id: string;
  account_code: string;
  account_name: string;
  account_type: string;
}

interface JournalLine {
  id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  debit: number | string;
  credit: number | string;
  memo?: string | null;
}

interface JournalEntry {
  id: string;
  entry_number: string;
  entry_date: string;
  source_type: string;
  description: string;
  total_debit: number | string;
  total_credit: number | string;
  status: string;
  lines: JournalLine[];
}

interface TrialBalanceRow {
  id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  current_balance: number;
  period_debit: number;
  period_credit: number;
  debit_balance: number;
  credit_balance: number;
}

interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalPeriodDebit: number;
  totalPeriodCredit: number;
  totalDebitBalance: number;
  totalCreditBalance: number;
  isBalanced: boolean;
}

export interface AccountsLedgerPanelProps {
  token: string;
  companyId: string;
  mode: 'journals' | 'trial_balance';
  onAccountBalanceUpdated?: () => void;
}

interface DraftJournalLine {
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
}

const emptyLine = (): DraftJournalLine => ({
  accountId: '',
  debit: '',
  credit: '',
  memo: '',
});

function fmtMoney(val: number | string | null | undefined): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function AccountsLedgerPanel({
  token,
  companyId,
  mode,
  onAccountBalanceUpdated,
}: AccountsLedgerPanelProps) {
  useUserDateTimePreferences();
  const onUpdatedRef = useRef(onAccountBalanceUpdated);
  onUpdatedRef.current = onAccountBalanceUpdated;

  const [accounts, setAccounts] = useState<LedgerAccount[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialBalanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Trial Balance filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Manual Journal Entry Drawer
  const [isCreating, setIsCreating] = useState(false);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [draftLines, setDraftLines] = useState<DraftJournalLine[]>([emptyLine(), emptyLine()]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!token || !companyId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const headers = { Authorization: `Bearer ${token}` };
      if (mode === 'journals') {
        const [acctRes, jeRes] = await Promise.all([
          fetch('/api/v1/accounts?ensureDefaults=true', { headers }),
          fetch('/api/v1/accounts/ledger/journal-entries?limit=50', { headers }),
        ]);
        const acctJson = await acctRes.json().catch(() => ({}));
        const jeJson = await jeRes.json().catch(() => ({}));
        if (!jeRes.ok) throw new Error(jeJson.error?.message || 'Failed to load journal entries.');
        setAccounts(Array.isArray(acctJson.data) ? acctJson.data : []);
        setEntries(Array.isArray(jeJson.data) ? jeJson.data : []);
      } else {
        const params = new URLSearchParams();
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        const q = params.toString();
        const tbRes = await fetch(`/api/v1/accounts/ledger/trial-balance${q ? `?${q}` : ''}`, { headers });
        const tbJson = await tbRes.json().catch(() => ({}));
        if (!tbRes.ok) throw new Error(tbJson.error?.message || 'Failed to load trial balance.');
        setTrialBalance(tbJson.data || null);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load ledger data.');
    } finally {
      setLoading(false);
    }
  }, [token, companyId, mode, startDate, endDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const draftSummary = useMemo(() => {
    const totalDebit = draftLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const totalCredit = draftLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    const diff = Math.round((totalDebit - totalCredit) * 100) / 100;
    const hasTwoValidLines = draftLines.filter((l) => l.accountId && ((Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)).length >= 2;
    const isBalanced = Math.abs(diff) < 0.01 && totalDebit > 0 && hasTwoValidLines;
    return { totalDebit, totalCredit, diff, isBalanced };
  }, [draftLines]);

  const handleSubmitJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftSummary.isBalanced) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const cleanLines = draftLines
        .filter((l) => l.accountId && ((Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0))
        .map((l) => ({
          accountId: l.accountId,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          memo: l.memo.trim() || undefined,
        }));

      const res = await fetch('/api/v1/accounts/ledger/journal-entries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entryDate,
          description: description.trim() || 'Manual Journal Entry',
          lines: cleanLines,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || 'Failed to post journal entry.');

      notifySuccess('Journal entry posted & account balances updated.');
      setIsCreating(false);
      setDescription('');
      setDraftLines([emptyLine(), emptyLine()]);
      await loadData();
      onUpdatedRef.current?.();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not post journal entry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'journals') {
    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Double-Entry Journal Ledger</h2>
            <Badge tone="outline" className="text-[11px] font-mono">
              {entries.length} vouchers
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={loadData} className="h-8 text-xs gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsCreating(true)}
              className="btn-save h-8 text-xs font-semibold gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> New Journal Entry
            </Button>
          </div>
        </div>

        {errorMsg && <InlineError message={errorMsg} />}

        <div className="space-y-3">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground rounded-xl border border-border bg-card">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading journal entries...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground rounded-xl border border-border bg-card">
              No journal entries posted yet. Purchase bills, vendor payments, and manual entries appear here automatically.
            </div>
          ) : (
            entries.map((entry) => (
              <div key={entry.id} className="rounded-xl border border-border bg-card overflow-hidden shadow-2xs">
                <div className="px-4 py-2.5 bg-muted/30 border-b border-border flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-foreground">{entry.entry_number}</span>
                    <Badge tone="outline" className="text-[10px]">
                      {entry.source_type.replace('_', ' ')}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{formatAppDate(entry.entry_date)}</span>
                  </div>
                  <div className="text-xs font-medium text-foreground">
                    Dr / Cr: <span className="font-mono font-semibold">{fmtMoney(entry.total_debit)}</span>
                  </div>
                </div>
                {entry.description && (
                  <div className="px-4 py-2 text-xs text-muted-foreground border-b border-border/50">
                    {entry.description}
                  </div>
                )}
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-muted-foreground border-b border-border/60">
                      <th className="py-1.5 px-4 text-left font-medium">Account</th>
                      <th className="py-1.5 px-4 text-left font-medium">Memo</th>
                      <th className="py-1.5 px-4 text-right font-medium">Debit</th>
                      <th className="py-1.5 px-4 text-right font-medium">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {(entry.lines || []).map((ln) => (
                      <tr key={ln.id}>
                        <td className="py-2 px-4 font-medium text-foreground">
                          <span className="font-mono text-muted-foreground mr-1.5">{ln.account_code}</span>
                          {ln.account_name}
                        </td>
                        <td className="py-2 px-4 text-muted-foreground">{ln.memo || '—'}</td>
                        <td className="py-2 px-4 text-right font-mono">
                          {Number(ln.debit) > 0 ? fmtMoney(ln.debit) : '—'}
                        </td>
                        <td className="py-2 px-4 text-right font-mono">
                          {Number(ln.credit) > 0 ? fmtMoney(ln.credit) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </div>

        {/* Manual Journal Entry Drawer */}
        <Drawer open={isCreating} onOpenChange={(open) => !open && setIsCreating(false)}>
          <DrawerContent
            title="Post Manual Journal Entry"
            description="Total debits must equal total credits before posting."
            className="w-full max-w-2xl"
          >
            <form onSubmit={handleSubmitJournal} className="space-y-4">
              {errorMsg && <InlineError message={errorMsg} />}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Entry Date</label>
                  <DatePicker value={entryDate} onChange={setEntryDate} size="sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Narration / Description</label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Monthly depreciation or owner capital"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Journal Lines</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDraftLines((prev) => [...prev, emptyLine()])}
                    className="h-7 text-xs gap-1"
                  >
                    <Plus className="h-3 w-3" /> Add Line
                  </Button>
                </div>

                {draftLines.map((ln, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 p-2.5 rounded-xl border border-border bg-muted/20 items-end">
                    <div className="col-span-12 sm:col-span-5">
                      <label className="block text-[10px] text-muted-foreground mb-0.5">Account *</label>
                      <select
                        value={ln.accountId}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, accountId: e.target.value } : row))
                          )
                        }
                        className="w-full h-8 rounded-md border border-border bg-card px-2 text-xs"
                      >
                        <option value="">-- Choose Account --</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.account_code} — {a.account_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <label className="block text-[10px] text-muted-foreground mb-0.5">Debit (₹)</label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={ln.debit}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, debit: e.target.value, credit: e.target.value ? '' : row.credit } : row
                            )
                          )
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <label className="block text-[10px] text-muted-foreground mb-0.5">Credit (₹)</label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={ln.credit}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, credit: e.target.value, debit: e.target.value ? '' : row.debit } : row
                            )
                          )
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-10 sm:col-span-2">
                      <label className="block text-[10px] text-muted-foreground mb-0.5">Memo</label>
                      <Input
                        value={ln.memo}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, memo: e.target.value } : row))
                          )
                        }
                        placeholder="Optional"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={draftLines.length <= 2}
                        onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-border bg-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-x-4">
                  <span>Debit: <strong className="font-mono">{fmtMoney(draftSummary.totalDebit)}</strong></span>
                  <span>Credit: <strong className="font-mono">{fmtMoney(draftSummary.totalCredit)}</strong></span>
                </div>
                <Badge
                  tone="outline"
                  className={
                    draftSummary.isBalanced
                      ? 'bg-emerald-500/10 text-emerald-600 border-emerald-300'
                      : 'bg-rose-500/10 text-rose-600 border-rose-300'
                  }
                >
                  {draftSummary.isBalanced ? 'Balanced (Ready)' : `Out of balance: ${fmtMoney(Math.abs(draftSummary.diff))}`}
                </Badge>
              </div>

              <DrawerFooter className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsCreating(false)} className="text-xs">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!draftSummary.isBalanced || submitting}
                  className="btn-save text-xs font-semibold gap-1.5"
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  <span>Post Journal Entry</span>
                </Button>
              </DrawerFooter>
            </form>
          </DrawerContent>
        </Drawer>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-bold text-foreground">Live Trial Balance</h2>
          {trialBalance && (
            <Badge
              tone="outline"
              className={
                trialBalance.isBalanced
                  ? 'bg-emerald-500/10 text-emerald-600 border-emerald-300 text-[11px]'
                  : 'bg-rose-500/10 text-rose-600 border-rose-300 text-[11px]'
              }
            >
              {trialBalance.isBalanced ? 'Period Balanced' : 'Out of Balance'}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <DatePicker value={startDate} onChange={setStartDate} size="sm" placeholder="Start date" />
          </div>
          <div className="w-36">
            <DatePicker value={endDate} onChange={setEndDate} size="sm" placeholder="End date" />
          </div>
          {(startDate || endDate) && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="h-8 text-xs"
            >
              Clear
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={loadData} className="h-8 text-xs gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </div>

      {errorMsg && <InlineError message={errorMsg} />}

      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-2xs">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Computing trial balance...
          </div>
        ) : !trialBalance || trialBalance.rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground">No active accounts found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3 text-right">Period Debit</th>
                  <th className="py-2.5 px-3 text-right">Period Credit</th>
                  <th className="py-2.5 px-3 text-right">Net Debit</th>
                  <th className="py-2.5 px-3 text-right">Net Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {trialBalance.rows.map((r) => (
                  <tr key={r.id} className="hover:bg-accent/30">
                    <td className="py-2 px-3 font-mono text-muted-foreground">{r.account_code}</td>
                    <td className="py-2 px-3 font-medium text-foreground">{r.account_name}</td>
                    <td className="py-2 px-3">
                      <Badge tone="outline" className="text-[10px]">
                        {r.account_type}
                      </Badge>
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{fmtMoney(r.period_debit)}</td>
                    <td className="py-2 px-3 text-right font-mono">{fmtMoney(r.period_credit)}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold">
                      {r.debit_balance > 0 ? fmtMoney(r.debit_balance) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold">
                      {r.credit_balance > 0 ? fmtMoney(r.credit_balance) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/30 font-bold text-foreground">
                  <td colSpan={3} className="py-2.5 px-3">
                    Totals
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">{fmtMoney(trialBalance.totalPeriodDebit)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{fmtMoney(trialBalance.totalPeriodCredit)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{fmtMoney(trialBalance.totalDebitBalance)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{fmtMoney(trialBalance.totalCreditBalance)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default AccountsLedgerPanel;
