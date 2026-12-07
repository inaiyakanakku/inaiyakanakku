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
import { CreditCard, Plus, Search, Trash2, UserPlus, X } from 'lucide-react-native';
import { apiRequest, MobileCompany } from '../api/client';
import {
  cachedFetchList,
  cachedFetchObject,
  generateOfflineTempId,
  isTempOfflineId,
  mutateWithOfflineQueue,
  readCachedResource,
  writeCachedResource,
} from '../offline/syncEngine';
import { formatMoney, formatShortDate, useAppTheme } from '../theme';
import {
  CustomerFormModal,
  DropdownButton,
  PickerOption,
  SearchablePickerModal,
} from '../components/QuickForms';

interface PaymentsScreenProps {
  company: MobileCompany;
  refreshSignal?: number;
  onGoCatalog?: (sub: 'customers' | 'products', openAdd?: boolean) => void;
  onDataChanged?: () => void;
}

const METHODS = ['UPI', 'BANK_TRANSFER', 'CASH', 'CARD', 'CHEQUE'] as const;

type PaymentSubModal = null | 'customerPicker' | 'invoicePicker' | 'customerForm';

export function PaymentsScreen({
  company,
  refreshSignal = 0,
  onGoCatalog,
  onDataChanged,
}: PaymentsScreenProps) {
  const { colors } = useAppTheme();

  const [payments, setPayments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const [detailPayment, setDetailPayment] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [recordOpen, setRecordOpen] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [subModal, setSubModal] = useState<PaymentSubModal>(null);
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

  const transitionSubModal = (next: PaymentSubModal) => {
    if (subModal && next) {
      setSubModal(null);
      setTimeout(() => setSubModal(next), 120);
    } else {
      setSubModal(next);
    }
  };

  const loadPayments = useCallback(async () => {
    setListError(null);
    try {
      const [listRes, recRes] = await Promise.all([
        cachedFetchList(company.id, 'payments', '/payments', 'payment'),
        cachedFetchObject(company.id, 'payments_rec', '/payments/reconciliation').catch(
          () => ({ data: null })
        ),
      ]);
      setPayments(listRes.items);
      setSummary(recRes.data);
    } catch (err: any) {
      setListError(err?.message || 'Unable to load payments.');
      setPayments([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [company.id]);

  useEffect(() => {
    setLoading(true);
    loadPayments();
  }, [company.id, refreshSignal, loadPayments]);

  const openPaymentDetail = async (id: string) => {
    setDetailLoading(true);
    const listMatch = payments.find((p) => String(p.id) === String(id)) || null;
    const cachedDetail = await readCachedResource<any>(company.id, `payment_detail_${id}`);
    const fallback = cachedDetail || listMatch;
    setDetailPayment(fallback || { id });

    if (isTempOfflineId(id)) {
      setDetailLoading(false);
      return;
    }

    try {
      const full = await apiRequest(`/payments/${id}`);
      setDetailPayment(full);
      void writeCachedResource(company.id, `payment_detail_${id}`, full);
    } catch (err: any) {
      if (fallback) {
        setDetailPayment(fallback);
      } else {
        Alert.alert('Error', err?.message || 'Failed to load payment details.');
        setDetailPayment(null);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenRecordModal = async () => {
    setRecordOpen(true);
    setCatalogLoading(true);
    setSubModal(null);
    setAmount('');
    setReferenceNumber('');
    setNotes('');
    setSelectedInvoiceId('');
    setSelectedCustomerId('');
    setCustomCustomerName('');
    try {
      const [cRes, iRes] = await Promise.all([
        cachedFetchList(company.id, 'customers', '/customers?limit=200', 'customer').catch(() => ({
          items: [] as any[],
        })),
        cachedFetchList(company.id, 'invoices', '/invoices?limit=100', 'invoice').catch(() => ({
          items: [] as any[],
        })),
      ]);
      const cList = cRes.items;
      const iList = iRes.items.filter((inv: any) => Number(inv.balance_due || 0) > 0);
      setCustomers(cList);
      setOpenInvoices(iList);
      if (cList[0]) {
        setSelectedCustomerId(cList[0].id);
        setCustomCustomerName(cList[0].display_name || cList[0].legal_name || cList[0].name || '');
      }
    } catch {
      // ignore
    } finally {
      setCatalogLoading(false);
    }
  };

  const handleRecordPayment = async () => {
    const pickedCust = customers.find((c) => c.id === selectedCustomerId);
    if (!pickedCust) {
      Alert.alert(
        'Customer Required',
        'Please choose an existing customer or add a new customer with full details.'
      );
      return;
    }
    const customerName = (
      pickedCust.display_name ||
      pickedCust.legal_name ||
      pickedCust.name ||
      ''
    ).trim();
    const amtNum = parseFloat(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a positive payment amount.');
      return;
    }

    const pickedInv = openInvoices.find((i) => i.id === selectedInvoiceId);
    const allocAmt = pickedInv ? Math.min(amtNum, Number(pickedInv.balance_due || amtNum)) : 0;
    const tempId = generateOfflineTempId('payment');
    const provisionalPayNumber = `OFFLINE-PAY-${tempId.slice(-4).toUpperCase()}`;

    setSaving(true);
    try {
      const res = await mutateWithOfflineQueue({
        companyId: company.id,
        entity: 'payment',
        op: 'CREATE',
        label: `Payment ₹${amtNum} · ${customerName}`,
        path: '/payments',
        method: 'POST',
        body: {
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
                    amount: allocAmt,
                  },
                ],
              }
            : {}),
        },
        tempId,
        optimisticRecord: {
          id: tempId,
          payment_number: provisionalPayNumber,
          customer_id: pickedCust?.id || undefined,
          customer_name: customerName,
          payment_date: new Date().toISOString().slice(0, 10),
          payment_method: paymentMethod,
          reference_number: referenceNumber.trim() || null,
          notes: notes.trim() || null,
          amount: amtNum,
          unallocated_amount: pickedInv ? Math.max(0, amtNum - allocAmt) : amtNum,
          invoice_number: pickedInv?.invoice_number || null,
          status: 'COMPLETED',
        },
        cacheKeyToUpdate: 'payments',
      });
      setRecordOpen(false);
      await loadPayments();
      onDataChanged?.();
      Alert.alert(
        res.queued ? 'Saved Offline' : 'Recorded',
        res.queued
          ? `Payment ${provisionalPayNumber} saved locally and will sync automatically when online.`
          : 'Payment recorded successfully.'
      );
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
            const res = await mutateWithOfflineQueue({
              companyId: company.id,
              entity: 'payment',
              op: 'DELETE',
              label: `Delete payment · ${detailPayment?.payment_number || id}`,
              path: `/payments/${id}`,
              method: 'DELETE',
              tempId: String(id),
              cacheKeyToUpdate: 'payments',
            });
            setDetailPayment(null);
            await loadPayments();
            onDataChanged?.();
            if (res.queued) {
              Alert.alert(
                'Queued Offline',
                'Deletion saved locally and will sync when online.'
              );
            }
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

  const customerPickerOptions: PickerOption[] = customers.map((c) => ({
    value: String(c.id),
    label: c.display_name || c.legal_name || c.name || 'Customer',
    subtitle: [c.phone, c.billing_city].filter(Boolean).join(' · ') || c.email || undefined,
  }));

  const invoicePickerOptions: PickerOption[] = [
    { value: '', label: 'None (Advance / On-Account Payment)', subtitle: 'Do not link to a specific invoice' },
    ...openInvoices.map((inv) => ({
      value: String(inv.id),
      label: `${inv.invoice_number} · ${inv.customer_name}`,
      subtitle: `Due ${formatMoney(inv.balance_due, currency)} of ${formatMoney(inv.grand_total, currency)}`,
    })),
  ];

  const pickedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const pickedInvoice = openInvoices.find((i) => i.id === selectedInvoiceId);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      {summary && (
        <View style={styles.summaryBar}>
          <View
            style={[styles.summaryItem, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[styles.summaryLabel, { color: colors.muted }]}>Total Collected</Text>
            <Text style={[styles.summaryVal, { color: colors.primary }]}>
              {formatMoney(summary.summary?.total_payments ?? summary.total_payments ?? 0, currency)}
            </Text>
          </View>
          <View
            style={[styles.summaryItem, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[styles.summaryLabel, { color: colors.muted }]}>Unallocated</Text>
            <Text style={[styles.summaryVal, { color: colors.warning }]}>
              {formatMoney(
                summary.summary?.total_unallocated ?? summary.total_unallocated ?? 0,
                currency
              )}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.topBar}>
        <View
          style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Search size={16} color={colors.muted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Search payment #, customer, ref..."
            placeholderTextColor={colors.muted}
          />
        </View>
        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          onPress={handleOpenRecordModal}
        >
          <Plus size={18} color={colors.primaryFg} />
        </TouchableOpacity>
      </View>

      {listError && (
        <View
          style={{
            marginHorizontal: 14,
            marginBottom: 8,
            padding: 10,
            borderRadius: 10,
            backgroundColor: colors.dangerSoft,
          }}
        >
          <Text style={{ fontSize: 12, color: colors.danger, fontWeight: '600' }}>
            {listError}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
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
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <CreditCard size={30} color={colors.muted} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No payments recorded yet
              </Text>
              <Text style={[styles.emptySub, { color: colors.muted }]}>
                Tap + to record a customer payment receipt.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openPaymentDetail(item.id)}
            >
              <View style={styles.cardLeft}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.payNum, { color: colors.primary }]}>
                    {item.payment_number}
                  </Text>
                  {item.__offlinePending && (
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 5,
                        backgroundColor: colors.warningSoft,
                      }}
                    >
                      <Text style={{ fontSize: 9, fontWeight: '800', color: colors.warning }}>
                        PENDING SYNC
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.custName, { color: colors.text }]}>{item.customer_name}</Text>
                <Text style={[styles.dateText, { color: colors.muted }]}>
                  {formatShortDate(item.payment_date)} · {item.payment_method}
                  {item.invoice_number ? ` · ${item.invoice_number}` : ''}
                </Text>
              </View>
              <View style={styles.cardRight}>
                <Text style={[styles.amount, { color: colors.primary }]}>
                  {formatMoney(item.amount, currency)}
                </Text>
                <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.badgeText, { color: colors.primary }]}>
                    {String(item.status || 'COMPLETED')}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Payment View / Detail Modal */}
      <Modal
        visible={!!detailPayment}
        animationType="slide"
        onRequestClose={() => setDetailPayment(null)}
      >
        <SafeAreaView style={[styles.modalWrap, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: colors.card, borderBottomColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {detailPayment?.payment_number || 'Payment Receipt'}
            </Text>
            <TouchableOpacity onPress={() => setDetailPayment(null)}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          {detailLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : detailPayment ? (
            <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 30, gap: 12 }}>
              <View
                style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Amount Received</Text>
                <Text style={[styles.detailBig, { color: colors.primary }]}>
                  {formatMoney(detailPayment.amount, currency)}
                </Text>
                <Text style={[styles.detailSub, { color: colors.text }]}>
                  {detailPayment.customer_name} · {detailPayment.payment_method}
                </Text>
              </View>
              <View
                style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Row label="Date" value={formatShortDate(detailPayment.payment_date)} />
                <Row label="Status" value={detailPayment.status || 'COMPLETED'} />
                <Row label="Reference #" value={detailPayment.reference_number || '—'} />
                <Row
                  label="Unallocated"
                  value={formatMoney(detailPayment.unallocated_amount || 0, currency)}
                />
                {detailPayment.notes ? <Row label="Notes" value={detailPayment.notes} /> : null}
              </View>
              <TouchableOpacity
                style={[styles.deleteBtn, { backgroundColor: colors.dangerSoft }]}
                onPress={() => handleDeletePayment(detailPayment.id)}
              >
                <Trash2 size={16} color={colors.danger} />
                <Text style={[styles.deleteBtnText, { color: colors.danger }]}>Delete Payment</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        visible={recordOpen}
        animationType="slide"
        onRequestClose={() => setRecordOpen(false)}
      >
        <SafeAreaView style={[styles.modalWrap, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: colors.card, borderBottomColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>Record Payment</Text>
            <TouchableOpacity onPress={() => setRecordOpen(false)}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
            <View style={styles.fieldHeaderRow}>
              <Text style={[styles.label, { color: colors.text, marginTop: 4, marginBottom: 0 }]}>
                Customer *
              </Text>
              <TouchableOpacity
                style={[styles.inlineNewPill, { backgroundColor: colors.primarySoft }]}
                onPress={() => transitionSubModal('customerForm')}
              >
                <UserPlus size={12} color={colors.primary} />
                <Text style={[styles.inlineNewText, { color: colors.primary }]}>
                  + New Customer
                </Text>
              </TouchableOpacity>
            </View>
            {!catalogLoading && customers.length === 0 ? (
              <View
                style={[
                  styles.detailCard,
                  { backgroundColor: colors.card, borderColor: colors.border, marginTop: 4 },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                  No Customers Added Yet
                </Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>
                  Add a customer with full details (name, phone number, GSTIN &amp; address) before recording a payment.
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TouchableOpacity
                    style={[
                      styles.inlineNewPill,
                      {
                        flex: 1,
                        justifyContent: 'center',
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: colors.primary,
                      },
                    ]}
                    onPress={() => transitionSubModal('customerForm')}
                  >
                    <UserPlus size={14} color={colors.primaryFg} />
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.primaryFg }}>
                      Add Customer
                    </Text>
                  </TouchableOpacity>
                  {onGoCatalog && (
                    <TouchableOpacity
                      style={[
                        styles.inlineNewPill,
                        {
                          flex: 1,
                          justifyContent: 'center',
                          paddingVertical: 10,
                          borderRadius: 10,
                          backgroundColor: colors.primarySoft,
                        },
                      ]}
                      onPress={() => {
                        setRecordOpen(false);
                        onGoCatalog('customers', true);
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.primary }}>
                        Go to Customers Page →
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : (
              <DropdownButton
                valueText={
                  pickedCustomer
                    ? pickedCustomer.display_name || pickedCustomer.legal_name || pickedCustomer.name
                    : ''
                }
                placeholder="Choose customer..."
                onPress={() => transitionSubModal('customerPicker')}
              />
            )}

            {openInvoices.length > 0 && (
              <DropdownButton
                label="Link to Open Invoice (Optional)"
                valueText={
                  pickedInvoice
                    ? `${pickedInvoice.invoice_number} (Due ${formatMoney(
                        pickedInvoice.balance_due,
                        currency
                      )})`
                    : ''
                }
                placeholder="Select open invoice (optional)..."
                onPress={() => transitionSubModal('invoicePicker')}
              />
            )}

            <Text style={[styles.label, { color: colors.text }]}>Amount ({currency}) *</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
              ]}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="0.00"
              placeholderTextColor={colors.muted}
            />

            <Text style={[styles.label, { color: colors.text }]}>Payment Method</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              {METHODS.map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[
                    styles.chip,
                    { backgroundColor: colors.card, borderColor: colors.border },
                    paymentMethod === m && {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    },
                  ]}
                  onPress={() => setPaymentMethod(m)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: colors.text },
                      paymentMethod === m && { color: colors.primaryFg },
                    ]}
                  >
                    {m.replace('_', ' ')}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.label, { color: colors.text }]}>Reference / UTR Number</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
              ]}
              value={referenceNumber}
              onChangeText={setReferenceNumber}
              placeholder="Optional transaction ID"
              placeholderTextColor={colors.muted}
            />

            <TouchableOpacity
              style={[
                styles.saveBtn,
                { backgroundColor: colors.primary },
                saving && { opacity: 0.7 },
              ]}
              onPress={handleRecordPayment}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.primaryFg} />
              ) : (
                <Text style={[styles.saveBtnText, { color: colors.primaryFg }]}>
                  Save Payment Receipt
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <SearchablePickerModal
        visible={subModal === 'customerPicker'}
        title="Select Customer"
        searchPlaceholder="Search customer..."
        options={customerPickerOptions}
        selectedValue={selectedCustomerId}
        emptyText="No customers saved yet. Add a customer with full details first."
        createNewLabel="New Customer"
        onCreateNew={() => transitionSubModal('customerForm')}
        onManageInCatalog={
          onGoCatalog
            ? () => {
                setSubModal(null);
                setRecordOpen(false);
                onGoCatalog('customers', true);
              }
            : undefined
        }
        manageInCatalogLabel="Go to Customers Page →"
        onSelect={(opt) => {
          const found = customers.find((c) => String(c.id) === opt.value);
          if (found) {
            setSelectedCustomerId(found.id);
            setCustomCustomerName(found.display_name || found.legal_name || found.name || '');
          }
        }}
        onClose={() => setSubModal(null)}
      />

      <SearchablePickerModal
        visible={subModal === 'invoicePicker'}
        title="Link Open Invoice"
        searchPlaceholder="Search invoice # or customer..."
        options={invoicePickerOptions}
        selectedValue={selectedInvoiceId}
        emptyText="No unpaid invoices found."
        onSelect={(opt) => {
          if (!opt.value) {
            setSelectedInvoiceId('');
            return;
          }
          const inv = openInvoices.find((i) => String(i.id) === opt.value);
          if (inv) {
            setSelectedInvoiceId(inv.id);
            setAmount(String(inv.balance_due || inv.grand_total || ''));
            setCustomCustomerName(inv.customer_name || '');
            if (inv.customer_id) setSelectedCustomerId(inv.customer_id);
          }
        }}
        onClose={() => setSubModal(null)}
      />

      <CustomerFormModal
        visible={subModal === 'customerForm'}
        companyId={company.id}
        onClose={() => setSubModal(null)}
        onSaved={(savedCustomer) => {
          setCustomers((prev) => [
            savedCustomer,
            ...prev.filter((c) => c.id !== savedCustomer.id),
          ]);
          setSelectedCustomerId(savedCustomer.id);
          setCustomCustomerName(
            savedCustomer.display_name || savedCustomer.legal_name || savedCustomer.name || ''
          );
          onDataChanged?.();
        }}
      />
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailRowLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.detailRowVal, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  summaryBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  summaryItem: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  summaryLabel: { fontSize: 11, fontWeight: '600' },
  summaryVal: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  topBar: { flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13 },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: { padding: 14, paddingTop: 6, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptySub: { fontSize: 12 },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  cardLeft: { flex: 1, paddingRight: 8 },
  payNum: { fontSize: 13, fontWeight: '800' },
  custName: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  dateText: { fontSize: 11, marginTop: 3 },
  cardRight: { alignItems: 'flex-end', justifyContent: 'space-between' },
  amount: { fontSize: 15, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  modalWrap: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalBody: { flex: 1, padding: 16 },
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 6,
  },
  inlineNewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  inlineNewText: { fontSize: 11.5, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  chipRow: { flexDirection: 'row', marginBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 8,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  saveBtn: {
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    marginBottom: 24,
  },
  saveBtnText: { fontSize: 15, fontWeight: '700' },
  detailCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  detailLabel: { fontSize: 12, fontWeight: '600' },
  detailBig: { fontSize: 26, fontWeight: '800' },
  detailSub: { fontSize: 13, fontWeight: '600' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  detailRowLabel: { fontSize: 12 },
  detailRowVal: { fontSize: 13, fontWeight: '700' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
  },
  deleteBtnText: { fontSize: 14, fontWeight: '700' },
});
