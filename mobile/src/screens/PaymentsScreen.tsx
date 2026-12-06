import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CreditCard, Plus, Search, Trash2, X } from 'lucide-react-native';
import { apiRequest, extractArray, MobileCompany } from '../api/client';
import { COLORS, formatMoney, formatShortDate } from '../theme';

interface PaymentsScreenProps {
  company: MobileCompany;
  refreshSignal?: number;
  onDataChanged?: () => void;
}

const METHODS = ['UPI', 'BANK_TRANSFER', 'CASH', 'CARD', 'CHEQUE'] as const;

export function PaymentsScreen({
  company,
  refreshSignal = 0,
  onDataChanged,
}: PaymentsScreenProps) {
  const [payments, setPayments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const [detailPayment, setDetailPayment] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [recordOpen, setRecordOpen] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [openInvoices, setOpenInvoices] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [customCustomerName, setCustomCustomerName] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const loadPayments = useCallback(async () => {
    setListError(null);
    try {
      const [listData, recData] = await Promise.all([
        apiRequest('/payments'),
        apiRequest('/payments/reconciliation').catch(() => null),
      ]);
      setPayments(extractArray(listData));
      setSummary(recData);
    } catch (err: any) {
      setListError(err?.message || 'Unable to load payments.');
      setPayments([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    loadPayments();
  }, [company.id, refreshSignal, loadPayments]);

  const openPaymentDetail = async (id: string) => {
    setDetailLoading(true);
    setDetailPayment({ id });
    try {
      const full = await apiRequest(`/payments/${id}`);
      setDetailPayment(full);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load payment details.');
      setDetailPayment(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenRecordModal = async () => {
    setRecordOpen(true);
    setAmount('');
    setReferenceNumber('');
    setNotes('');
    setSelectedInvoiceId('');
    try {
      const [cData, iData] = await Promise.all([
        apiRequest('/customers?limit=100').catch(() => []),
        apiRequest('/invoices?limit=100').catch(() => []),
      ]);
      const cList = extractArray(cData);
      const iList = extractArray(iData).filter((inv: any) => Number(inv.balance_due || 0) > 0);
      setCustomers(cList);
      setOpenInvoices(iList);
      if (cList[0]) {
        setSelectedCustomerId(cList[0].id);
        setCustomCustomerName(cList[0].display_name || cList[0].name || '');
      }
    } catch {
      // ignore
    }
  };

  const handleRecordPayment = async () => {
    const pickedCust = customers.find((c) => c.id === selectedCustomerId);
    const customerName = (pickedCust?.display_name || pickedCust?.name || customCustomerName).trim();
    const amtNum = parseFloat(amount);
    if (!customerName) {
      Alert.alert('Customer Required', 'Please select or enter a customer name.');
      return;
    }
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a positive payment amount.');
      return;
    }

    const pickedInv = openInvoices.find((i) => i.id === selectedInvoiceId);

    setSaving(true);
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId: pickedCust?.id || undefined,
          customerName,
          amount: amtNum,
          paymentMethod,
          referenceNumber: referenceNumber.trim() || undefined,
          notes: notes.trim() || undefined,
          ...(pickedInv
            ? {
                allocations: [
                  {
                    invoiceId: pickedInv.id,
                    invoiceNumber: pickedInv.invoice_number,
                    amount: Math.min(amtNum, Number(pickedInv.balance_due || amtNum)),
                  },
                ],
              }
            : {}),
        }),
      });
      setRecordOpen(false);
      await loadPayments();
      onDataChanged?.();
      Alert.alert('Recorded', 'Payment recorded successfully.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = (id: string) => {
    Alert.alert('Delete Payment?', 'This will move the payment record to the Recycle Bin.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/payments/${id}`, { method: 'DELETE' });
            setDetailPayment(null);
            await loadPayments();
            onDataChanged?.();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Failed to delete payment.');
          }
        },
      },
    ]);
  };

  const filtered = payments.filter((p) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      String(p.payment_number || '').toLowerCase().includes(q) ||
      String(p.customer_name || '').toLowerCase().includes(q) ||
      String(p.invoice_number || '').toLowerCase().includes(q) ||
      String(p.reference_number || '').toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.screen}>
      {summary && (
        <View style={styles.summaryBar}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Total Collected</Text>
            <Text style={styles.summaryVal}>
              {formatMoney(summary.summary?.total_payments ?? summary.total_payments ?? 0, currency)}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Unallocated</Text>
            <Text style={[styles.summaryVal, { color: COLORS.warning }]}>
              {formatMoney(summary.summary?.total_unallocated ?? summary.total_unallocated ?? 0, currency)}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.topBar}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search payment #, customer, ref..."
            placeholderTextColor={COLORS.muted}
          />
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={handleOpenRecordModal}>
          <Plus size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {listError && (
        <View style={{ marginHorizontal: 14, marginBottom: 8, padding: 10, borderRadius: 10, backgroundColor: COLORS.dangerSoft }}>
          <Text style={{ fontSize: 12, color: COLORS.danger, fontWeight: '600' }}>{listError}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadPayments();
              }}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <CreditCard size={30} color={COLORS.muted} />
              <Text style={styles.emptyTitle}>No payments recorded yet</Text>
              <Text style={styles.emptySub}>Tap + to record a customer payment receipt.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => openPaymentDetail(item.id)}>
              <View style={styles.cardLeft}>
                <Text style={styles.payNum}>{item.payment_number}</Text>
                <Text style={styles.custName}>{item.customer_name}</Text>
                <Text style={styles.dateText}>
                  {formatShortDate(item.payment_date)} · {item.payment_method}
                  {item.invoice_number ? ` · ${item.invoice_number}` : ''}
                </Text>
              </View>
              <View style={styles.cardRight}>
                <Text style={styles.amount}>{formatMoney(item.amount, currency)}</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{String(item.status || 'COMPLETED')}</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Payment View / Detail Modal */}
      <Modal visible={!!detailPayment} animationType="slide" onRequestClose={() => setDetailPayment(null)}>
        <SafeAreaView style={styles.modalWrap} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {detailPayment?.payment_number || 'Payment Receipt'}
            </Text>
            <TouchableOpacity onPress={() => setDetailPayment(null)}>
              <X size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          {detailLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : detailPayment ? (
            <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 30, gap: 12 }}>
              <View style={styles.detailCard}>
                <Text style={styles.detailLabel}>Amount Received</Text>
                <Text style={styles.detailBig}>{formatMoney(detailPayment.amount, currency)}</Text>
                <Text style={styles.detailSub}>
                  {detailPayment.customer_name} · {detailPayment.payment_method}
                </Text>
              </View>
              <View style={styles.detailCard}>
                <Row label="Date" value={formatShortDate(detailPayment.payment_date)} />
                <Row label="Status" value={detailPayment.status || 'COMPLETED'} />
                <Row label="Reference #" value={detailPayment.reference_number || '—'} />
                <Row label="Unallocated" value={formatMoney(detailPayment.unallocated_amount || 0, currency)} />
                {detailPayment.notes ? <Row label="Notes" value={detailPayment.notes} /> : null}
              </View>
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDeletePayment(detailPayment.id)}
              >
                <Trash2 size={16} color={COLORS.danger} />
                <Text style={styles.deleteBtnText}>Delete Payment</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Record Payment Modal */}
      <Modal visible={recordOpen} animationType="slide" onRequestClose={() => setRecordOpen(false)}>
        <SafeAreaView style={styles.modalWrap} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Record Payment</Text>
            <TouchableOpacity onPress={() => setRecordOpen(false)}>
              <X size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Customer *</Text>
            {customers.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                {customers.map((c) => {
                  const label = c.display_name || c.name || 'Customer';
                  const active = selectedCustomerId === c.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setSelectedCustomerId(c.id);
                        setCustomCustomerName(label);
                      }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            <TextInput
              style={styles.input}
              value={customCustomerName}
              onChangeText={(v) => {
                setCustomCustomerName(v);
                setSelectedCustomerId('');
              }}
              placeholder="Or type customer name"
              placeholderTextColor={COLORS.muted}
            />

            {openInvoices.length > 0 && (
              <>
                <Text style={styles.label}>Link to Open Invoice (Optional)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                  {openInvoices.map((inv) => {
                    const active = selectedInvoiceId === inv.id;
                    return (
                      <TouchableOpacity
                        key={inv.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          setSelectedInvoiceId(active ? '' : inv.id);
                          if (!active) {
                            setAmount(String(inv.balance_due || inv.grand_total || ''));
                            setCustomCustomerName(inv.customer_name || '');
                            if (inv.customer_id) setSelectedCustomerId(inv.customer_id);
                          }
                        }}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {inv.invoice_number} ({formatMoney(inv.balance_due, currency)})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            )}

            <Text style={styles.label}>Amount ({currency}) *</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="0.00"
              placeholderTextColor={COLORS.muted}
            />

            <Text style={styles.label}>Payment Method</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              {METHODS.map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.chip, paymentMethod === m && styles.chipActive]}
                  onPress={() => setPaymentMethod(m)}
                >
                  <Text style={[styles.chipText, paymentMethod === m && styles.chipTextActive]}>
                    {m.replace('_', ' ')}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.label}>Reference / UTR Number</Text>
            <TextInput
              style={styles.input}
              value={referenceNumber}
              onChangeText={setReferenceNumber}
              placeholder="Optional transaction ID"
              placeholderTextColor={COLORS.muted}
            />

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              onPress={handleRecordPayment}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>Save Payment Receipt</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailRowLabel}>{label}</Text>
      <Text style={styles.detailRowVal}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  summaryBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  summaryItem: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  summaryLabel: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },
  summaryVal: { fontSize: 16, fontWeight: '800', color: COLORS.primary, marginTop: 4 },
  topBar: { flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.text },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: { padding: 14, paddingTop: 6, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.muted },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  cardLeft: { flex: 1, paddingRight: 8 },
  payNum: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  custName: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginTop: 2 },
  dateText: { fontSize: 11, color: COLORS.muted, marginTop: 3 },
  cardRight: { alignItems: 'flex-end', justifyContent: 'space-between' },
  amount: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  badge: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primary },
  modalWrap: { flex: 1, backgroundColor: COLORS.bg },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  modalBody: { flex: 1, padding: 16 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginTop: 14, marginBottom: 6 },
  chipRow: { flexDirection: 'row', marginBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  input: {
    height: 44,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.text,
  },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    marginBottom: 24,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  detailCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 8,
  },
  detailLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },
  detailBig: { fontSize: 26, fontWeight: '800', color: COLORS.primary },
  detailSub: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  detailRowLabel: { fontSize: 12, color: COLORS.muted },
  detailRowVal: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 12,
    paddingVertical: 13,
  },
  deleteBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.danger },
});
