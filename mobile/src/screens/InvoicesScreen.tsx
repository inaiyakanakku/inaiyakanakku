import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ban, CreditCard, FileText, Plus, Search, Trash2, X } from 'lucide-react-native';
import { apiRequest, extractArray, MobileCompany } from '../api/client';
import { COLORS, formatMoney, formatShortDate } from '../theme';

interface InvoicesScreenProps {
  company: MobileCompany;
  openInvoiceId?: string | null;
  openCreateTrigger?: number;
  refreshSignal?: number;
  onClearOpenInvoice?: () => void;
  onDataChanged?: () => void;
}

interface DraftLineItem {
  productId?: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
}

const STATUS_FILTERS = ['ALL', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED'] as const;
const GST_RATES = [0, 5, 12, 18, 28];

function parseItems(inv: any): any[] {
  const raw = inv?.issue_snapshot?.items ?? inv?.items ?? [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function InvoicesScreen({
  company,
  openInvoiceId,
  openCreateTrigger = 0,
  refreshSignal = 0,
  onClearOpenInvoice,
  onDataChanged,
}: InvoicesScreenProps) {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Detail modal state
  const [detailInvoice, setDetailInvoice] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'UPI' | 'BANK_TRANSFER' | 'CASH'>('UPI');
  const [payBusy, setPayBusy] = useState(false);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [itemNameInput, setItemNameInput] = useState('');
  const [qtyInput, setQtyInput] = useState('1');
  const [rateInput, setRateInput] = useState('');
  const [taxRateInput, setTaxRateInput] = useState<number>(0);
  const [lineItems, setLineItems] = useState<DraftLineItem[]>([]);
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [paymentModeInput, setPaymentModeInput] = useState<'UPI' | 'BANK_TRANSFER' | 'CASH'>('UPI');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const loadInvoices = useCallback(async () => {
    setListError(null);
    try {
      const data = await apiRequest('/invoices?limit=100');
      setInvoices(extractArray(data));
    } catch (err: any) {
      setListError(err?.message || 'Unable to load invoices.');
      setInvoices([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    loadInvoices();
  }, [company.id, refreshSignal, loadInvoices]);

  const openInvoiceDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailInvoice({ id });
    try {
      const full = await apiRequest(`/invoices/${id}`);
      setDetailInvoice(full);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load invoice details.');
      setDetailInvoice(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (openInvoiceId) {
      openInvoiceDetail(openInvoiceId);
      onClearOpenInvoice?.();
    }
  }, [openInvoiceId, openInvoiceDetail, onClearOpenInvoice]);

  const openCreateModal = useCallback(async () => {
    setCreateOpen(true);
    setCatalogLoading(true);
    setCatalogError(null);
    setSelectedCustomerId('');
    setCustomerNameInput('');
    setSelectedProductId('');
    setItemNameInput('');
    setQtyInput('1');
    setRateInput('');
    setTaxRateInput(0);
    setLineItems([]);
    setAmountPaidInput('');
    setNotesInput('');

    try {
      const [cData, pData] = await Promise.all([
        apiRequest('/customers?limit=100'),
        apiRequest('/products?limit=100'),
      ]);
      const cList = extractArray(cData);
      const pList = extractArray(pData);
      setCustomers(cList);
      setProducts(pList);
      if (cList[0]) {
        setSelectedCustomerId(cList[0].id);
        setCustomerNameInput(cList[0].display_name || cList[0].legal_name || cList[0].name || '');
      }
      if (pList[0]) {
        setSelectedProductId(pList[0].id);
        setItemNameInput(pList[0].name || pList[0].product_name || '');
        setRateInput(String(pList[0].selling_price ?? pList[0].unit_rate ?? 0));
        setTaxRateInput(Number(pList[0].tax_rate || 0));
      }
    } catch (err: any) {
      setCatalogError(err?.message || 'Unable to load saved customers & products.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (openCreateTrigger > 0) {
      openCreateModal();
    }
  }, [openCreateTrigger, openCreateModal]);

  const addDraftLine = () => {
    const prod = products.find((p) => p.id === selectedProductId);
    const productName = (itemNameInput || prod?.name || prod?.product_name || '').trim();
    const quantity = Math.max(1, parseFloat(qtyInput) || 1);
    const unitPrice = Math.max(0, parseFloat(rateInput) || 0);
    if (!productName) {
      Alert.alert('Item Required', 'Enter a product/item name or select a product.');
      return;
    }
    setLineItems((prev) => [
      ...prev,
      {
        productId: prod?.id || null,
        productName,
        quantity,
        unitPrice,
        taxRate: taxRateInput,
      },
    ]);
    setItemNameInput('');
    setQtyInput('1');
    setRateInput('');
    setSelectedProductId('');
  };

  const draftItemsPreview: DraftLineItem[] =
    lineItems.length > 0
      ? lineItems
      : itemNameInput.trim() || rateInput.trim()
      ? [
          {
            productId: selectedProductId || null,
            productName: itemNameInput.trim() || 'Item',
            quantity: Math.max(1, parseFloat(qtyInput) || 1),
            unitPrice: Math.max(0, parseFloat(rateInput) || 0),
            taxRate: taxRateInput,
          },
        ]
      : [];

  const subtotalPreview = draftItemsPreview.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  const taxPreview = draftItemsPreview.reduce(
    (s, it) => s + it.quantity * it.unitPrice * (it.taxRate / 100),
    0
  );
  const grandTotalPreview = Math.round(subtotalPreview + taxPreview);

  const handleCreateInvoice = async () => {
    const custObj = customers.find((c) => c.id === selectedCustomerId);
    const finalCustomerName = (
      customerNameInput ||
      custObj?.display_name ||
      custObj?.legal_name ||
      custObj?.name ||
      ''
    ).trim();

    if (!finalCustomerName) {
      Alert.alert('Customer Required', 'Select a customer or type a customer name.');
      return;
    }
    if (draftItemsPreview.length === 0) {
      Alert.alert('Item Required', 'Add at least one line item before issuing the invoice.');
      return;
    }

    setSaving(true);
    try {
      const created = await apiRequest('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId: custObj?.id || null,
          customerName: finalCustomerName,
          amountPaid: Math.max(0, parseFloat(amountPaidInput) || 0),
          paymentMode: paymentModeInput,
          notes: notesInput.trim(),
          items: draftItemsPreview.map((it) => ({
            productId: it.productId || null,
            productName: it.productName,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            taxRate: it.taxRate,
          })),
        }),
      });
      setCreateOpen(false);
      await loadInvoices();
      onDataChanged?.();
      Alert.alert('Invoice Issued', `Invoice ${created?.invoice_number || ''} created.`);
    } catch (err: any) {
      Alert.alert(
        err?.upgradeRequired ? 'Plan Limit Reached' : 'Error',
        err?.message || 'Failed to create invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRecordInvoicePayment = async () => {
    if (!detailInvoice) return;
    const amt = parseFloat(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a positive payment amount.');
      return;
    }
    setPayBusy(true);
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId: detailInvoice.customer_id || undefined,
          customerName: detailInvoice.customer_name || 'Customer',
          amount: amt,
          paymentMethod: payMethod,
          allocations: [
            {
              invoiceId: detailInvoice.id,
              invoiceNumber: detailInvoice.invoice_number,
              amount: Math.min(amt, Number(detailInvoice.balance_due || amt)),
            },
          ],
        }),
      });
      setPayModalOpen(false);
      setPayAmount('');
      await openInvoiceDetail(detailInvoice.id);
      await loadInvoices();
      onDataChanged?.();
      Alert.alert('Payment Recorded', 'Invoice balance updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to record payment.');
    } finally {
      setPayBusy(false);
    }
  };

  const handleCancelInvoice = () => {
    if (!detailInvoice) return;
    Alert.alert('Cancel Invoice?', 'This will void the invoice and mark its status as CANCELLED.', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel Invoice',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/invoices/${detailInvoice.id}/cancel`, {
              method: 'POST',
              body: JSON.stringify({ reason: 'Cancelled via Inaiya Kanakku mobile app' }),
            });
            await openInvoiceDetail(detailInvoice.id);
            await loadInvoices();
            onDataChanged?.();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to cancel invoice.');
          }
        },
      },
    ]);
  };

  const handleDeleteInvoice = () => {
    if (!detailInvoice) return;
    Alert.alert('Delete Invoice?', 'Move this invoice to Recycle Bin?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/invoices/${detailInvoice.id}`, { method: 'DELETE' });
            setDetailInvoice(null);
            await loadInvoices();
            onDataChanged?.();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to delete invoice.');
          }
        },
      },
    ]);
  };

  const filtered = invoices.filter((inv) => {
    const st = String(inv.status || 'ISSUED').toUpperCase();
    if (statusFilter !== 'ALL' && st !== statusFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      String(inv.invoice_number || '').toLowerCase().includes(q) ||
      String(inv.customer_name || '').toLowerCase().includes(q)
    );
  });

  const detailItems = detailInvoice ? parseItems(detailInvoice) : [];

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search invoice # or customer..."
            placeholderTextColor={COLORS.muted}
          />
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={openCreateModal}>
          <Plus size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <TouchableOpacity
                key={st}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setStatusFilter(st)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {st.replace('_', ' ')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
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
                loadInvoices();
              }}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <FileText size={30} color={COLORS.muted} />
              <Text style={styles.emptyTitle}>No invoices found</Text>
              <Text style={styles.emptySub}>Tap + in the top right to create an invoice.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const st = String(item.status || 'ISSUED').toUpperCase();
            return (
              <TouchableOpacity style={styles.card} onPress={() => openInvoiceDetail(item.id)}>
                <View style={styles.cardLeft}>
                  <Text style={styles.invNum}>{item.invoice_number}</Text>
                  <Text style={styles.custName}>{item.customer_name}</Text>
                  <Text style={styles.dateText}>
                    Issued {formatShortDate(item.issue_date)}
                    {Number(item.balance_due || 0) > 0
                      ? ` · Due ${formatMoney(item.balance_due, currency)}`
                      : ''}
                  </Text>
                </View>
                <View style={styles.cardRight}>
                  <Text style={styles.amount}>{formatMoney(item.grand_total ?? 0, currency)}</Text>
                  <View
                    style={[
                      styles.badge,
                      st === 'PAID'
                        ? { backgroundColor: COLORS.primarySoft }
                        : st === 'OVERDUE' || st === 'CANCELLED'
                        ? { backgroundColor: COLORS.dangerSoft }
                        : { backgroundColor: COLORS.warningSoft },
                    ]}
                  >
                    <Text style={styles.badgeText}>{st.replace('_', ' ')}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* INVOICE VIEW / DETAIL MODAL */}
      <Modal
        visible={!!detailInvoice}
        animationType="slide"
        onRequestClose={() => setDetailInvoice(null)}
      >
        <SafeAreaView style={styles.modalWrap} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {detailInvoice?.invoice_number || 'Invoice Details'}
            </Text>
            <TouchableOpacity onPress={() => setDetailInvoice(null)}>
              <X size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          {detailLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : detailInvoice ? (
            <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 36, gap: 12 }}>
              <View style={styles.detailCard}>
                <View style={styles.detailTop}>
                  <View>
                    <Text style={styles.detailSub}>{detailInvoice.customer_name}</Text>
                    {detailInvoice.customer_phone ? (
                      <Text style={styles.metaSmall}>{detailInvoice.customer_phone}</Text>
                    ) : null}
                    {detailInvoice.customer_gstin ? (
                      <Text style={styles.metaSmall}>GSTIN: {detailInvoice.customer_gstin}</Text>
                    ) : null}
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{String(detailInvoice.status || 'ISSUED')}</Text>
                  </View>
                </View>
                <View style={styles.splitDates}>
                  <Text style={styles.metaSmall}>
                    Issue: {formatShortDate(detailInvoice.issue_date)}
                  </Text>
                  <Text style={styles.metaSmall}>
                    Due: {formatShortDate(detailInvoice.due_date)}
                  </Text>
                </View>
                {detailInvoice.billing_address ? (
                  <Text style={styles.metaSmall}>{detailInvoice.billing_address}</Text>
                ) : null}
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.sectionHeading}>Line Items ({detailItems.length})</Text>
                {detailItems.length === 0 ? (
                  <Text style={styles.metaSmall}>No itemized lines recorded.</Text>
                ) : (
                  detailItems.map((it: any, idx: number) => (
                    <View key={idx} style={styles.itemLine}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemLineName}>
                          {it.productName || it.product_name || it.name || 'Item'}
                        </Text>
                        <Text style={styles.metaSmall}>
                          Qty {it.quantity} × {formatMoney(it.unitPrice ?? it.unit_price ?? 0, currency)}
                          {Number(it.taxPercent ?? it.taxRate ?? it.tax_rate ?? 0) > 0
                            ? ` (+${it.taxPercent ?? it.taxRate ?? it.tax_rate}% GST)`
                            : ''}
                        </Text>
                      </View>
                      <Text style={styles.itemLineAmt}>
                        {formatMoney(
                          it.lineTotal ??
                            it.line_total ??
                            Number(it.quantity || 1) * Number(it.unitPrice ?? it.unit_price ?? 0),
                          currency
                        )}
                      </Text>
                    </View>
                  ))
                )}
              </View>

              <View style={styles.detailCard}>
                <DetailRow
                  label="Subtotal"
                  value={formatMoney(detailInvoice.subtotal ?? 0, currency)}
                />
                <DetailRow
                  label="Tax Total"
                  value={formatMoney(detailInvoice.tax_total ?? 0, currency)}
                />
                <DetailRow
                  label="Grand Total"
                  value={formatMoney(detailInvoice.grand_total ?? 0, currency)}
                  bold
                />
                <DetailRow
                  label="Amount Paid"
                  value={formatMoney(detailInvoice.amount_paid ?? 0, currency)}
                  color={COLORS.primary}
                />
                <DetailRow
                  label="Balance Due"
                  value={formatMoney(detailInvoice.balance_due ?? 0, currency)}
                  bold
                  color={Number(detailInvoice.balance_due || 0) > 0 ? COLORS.warning : COLORS.primary}
                />
              </View>

              {Array.isArray(detailInvoice.payments) && detailInvoice.payments.length > 0 && (
                <View style={styles.detailCard}>
                  <Text style={styles.sectionHeading}>Linked Payments</Text>
                  {detailInvoice.payments.map((p: any) => (
                    <View key={p.id} style={styles.itemLine}>
                      <View>
                        <Text style={styles.itemLineName}>{p.payment_number}</Text>
                        <Text style={styles.metaSmall}>
                          {p.payment_method} · {formatShortDate(p.payment_date)}
                        </Text>
                      </View>
                      <Text style={[styles.itemLineAmt, { color: COLORS.primary }]}>
                        {formatMoney(p.allocated_amount ?? p.total_payment_amount, currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {Number(detailInvoice.balance_due || 0) > 0 &&
                detailInvoice.status !== 'CANCELLED' && (
                  <TouchableOpacity
                    style={styles.payBtn}
                    onPress={() => {
                      setPayAmount(String(detailInvoice.balance_due));
                      setPayModalOpen(true);
                    }}
                  >
                    <CreditCard size={16} color="#FFFFFF" />
                    <Text style={styles.saveBtnText}>
                      Record Payment ({formatMoney(detailInvoice.balance_due, currency)})
                    </Text>
                  </TouchableOpacity>
                )}

              <View style={styles.actionRow2}>
                {detailInvoice.status !== 'CANCELLED' && (
                  <TouchableOpacity style={styles.outlineDangerBtn} onPress={handleCancelInvoice}>
                    <Ban size={15} color={COLORS.warning} />
                    <Text style={[styles.outlineBtnText, { color: COLORS.warning }]}>
                      Cancel Invoice
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteInvoice}>
                  <Trash2 size={15} color={COLORS.danger} />
                  <Text style={[styles.outlineBtnText, { color: COLORS.danger }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : null}

          {/* Inline Record Payment Sheet */}
          <Modal
            visible={payModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setPayModalOpen(false)}
          >
            <View style={styles.overlayBackdrop}>
              <View style={styles.overlayCard}>
                <Text style={styles.modalTitle}>Record Payment</Text>
                <Text style={styles.label}>Amount ({currency})</Text>
                <TextInput
                  style={styles.input}
                  value={payAmount}
                  onChangeText={setPayAmount}
                  keyboardType="numeric"
                />
                <Text style={styles.label}>Method</Text>
                <View style={styles.rateRow}>
                  {(['UPI', 'BANK_TRANSFER', 'CASH'] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.chip, payMethod === m && styles.chipActive]}
                      onPress={() => setPayMethod(m)}
                    >
                      <Text style={[styles.chipText, payMethod === m && styles.chipTextActive]}>
                        {m.replace('_', ' ')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.overlayBtns}>
                  <TouchableOpacity
                    style={[styles.chip, { flex: 1, alignItems: 'center' }]}
                    onPress={() => setPayModalOpen(false)}
                  >
                    <Text style={styles.chipText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveBtn, { flex: 1, marginTop: 0, height: 40 }]}
                    onPress={handleRecordInvoicePayment}
                    disabled={payBusy}
                  >
                    <Text style={styles.saveBtnText}>{payBusy ? 'Saving...' : 'Confirm'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        </SafeAreaView>
      </Modal>

      {/* CREATE INVOICE MODAL */}
      <Modal
        visible={createOpen}
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <SafeAreaView style={styles.modalWrap} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Invoice</Text>
              <TouchableOpacity onPress={() => setCreateOpen(false)}>
                <X size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={{ paddingBottom: 36 }}
              keyboardShouldPersistTaps="handled"
            >
              {catalogLoading && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.helperText}>Loading saved customers and products...</Text>
                </View>
              )}
              {catalogError && (
                <Text style={[styles.helperText, { color: COLORS.danger }]}>{catalogError}</Text>
              )}
              <Text style={styles.label}>Customer *</Text>
              {customers.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                  {customers.map((c) => {
                    const label = c.display_name || c.legal_name || c.name || 'Customer';
                    const active = selectedCustomerId === c.id;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          setSelectedCustomerId(c.id);
                          setCustomerNameInput(label);
                        }}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <Text style={styles.helperText}>
                  No saved customers yet — type a customer name below (or add in Catalog).
                </Text>
              )}
              <TextInput
                style={styles.input}
                value={customerNameInput}
                onChangeText={(v) => {
                  setCustomerNameInput(v);
                  setSelectedCustomerId('');
                }}
                placeholder="Customer / Business name"
                placeholderTextColor={COLORS.muted}
              />

              <Text style={styles.label}>Product / Item *</Text>
              {products.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                  {products.map((p) => {
                    const label = p.name || p.product_name || 'Item';
                    const active = selectedProductId === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          setSelectedProductId(p.id);
                          setItemNameInput(label);
                          setRateInput(String(p.selling_price ?? p.unit_rate ?? 0));
                          setTaxRateInput(Number(p.tax_rate || 0));
                        }}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {label} ({formatMoney(p.selling_price ?? 0, currency)})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <Text style={styles.helperText}>
                  No saved products yet — type an item name and rate below.
                </Text>
              )}

              <TextInput
                style={styles.input}
                value={itemNameInput}
                onChangeText={(v) => {
                  setItemNameInput(v);
                  if (!v) setSelectedProductId('');
                }}
                placeholder="Item / service name"
                placeholderTextColor={COLORS.muted}
              />

              <View style={styles.row2}>
                <View style={styles.col}>
                  <Text style={styles.label}>Quantity</Text>
                  <TextInput
                    style={styles.input}
                    value={qtyInput}
                    onChangeText={setQtyInput}
                    keyboardType="numeric"
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.label}>Unit Price ({currency})</Text>
                  <TextInput
                    style={styles.input}
                    value={rateInput}
                    onChangeText={setRateInput}
                    keyboardType="numeric"
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                  />
                </View>
              </View>

              <Text style={styles.label}>GST Rate (%)</Text>
              <View style={styles.rateRow}>
                {GST_RATES.map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.chip, taxRateInput === r && styles.chipActive]}
                    onPress={() => setTaxRateInput(r)}
                  >
                    <Text style={[styles.chipText, taxRateInput === r && styles.chipTextActive]}>
                      {r}%
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.addLineBtn} onPress={addDraftLine}>
                <Plus size={15} color={COLORS.primary} />
                <Text style={styles.addLineText}>Add Item to Invoice ({lineItems.length} added)</Text>
              </TouchableOpacity>

              {lineItems.length > 0 && (
                <View style={styles.detailCard}>
                  {lineItems.map((it, idx) => (
                    <View key={idx} style={styles.itemLine}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemLineName}>{it.productName}</Text>
                        <Text style={styles.metaSmall}>
                          {it.quantity} × {formatMoney(it.unitPrice, currency)} (+{it.taxRate}% GST)
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          setLineItems((prev) => prev.filter((_, index) => index !== idx))
                        }
                      >
                        <X size={16} color={COLORS.danger} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.row2}>
                <View style={styles.col}>
                  <Text style={styles.label}>Amount Paid Now ({currency})</Text>
                  <TextInput
                    style={styles.input}
                    value={amountPaidInput}
                    onChangeText={setAmountPaidInput}
                    keyboardType="numeric"
                    placeholder="0 (Optional)"
                    placeholderTextColor={COLORS.muted}
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.label}>Payment Mode</Text>
                  <TouchableOpacity
                    style={[styles.input, { justifyContent: 'center' }]}
                    onPress={() =>
                      setPaymentModeInput((m) =>
                        m === 'UPI' ? 'BANK_TRANSFER' : m === 'BANK_TRANSFER' ? 'CASH' : 'UPI'
                      )
                    }
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.text }}>
                      {paymentModeInput.replace('_', ' ')} (Tap)
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.detailCard, { marginTop: 14 }]}>
                <DetailRow label="Subtotal" value={formatMoney(subtotalPreview, currency)} />
                <DetailRow label="Estimated GST" value={formatMoney(taxPreview, currency)} />
                <DetailRow
                  label="Estimated Total"
                  value={formatMoney(grandTotalPreview, currency)}
                  bold
                  color={COLORS.primary}
                />
              </View>

              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleCreateInvoice}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Issue Invoice</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function DetailRow({
  label,
  value,
  bold,
  color,
}: {
  label: string;
  value: string;
  bold?: boolean;
  color?: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailRowLabel, bold && { fontWeight: '700', color: COLORS.text }]}>
        {label}
      </Text>
      <Text
        style={[
          styles.detailRowVal,
          bold && { fontSize: 15, fontWeight: '800' },
          color ? { color } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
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
  filterRow: { paddingHorizontal: 14, paddingBottom: 8, gap: 6 },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  filterTextActive: { color: '#FFFFFF' },
  listContent: { padding: 14, paddingTop: 4, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.muted, textAlign: 'center' },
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
  invNum: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  custName: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginTop: 2 },
  dateText: { fontSize: 11, color: COLORS.muted, marginTop: 3 },
  cardRight: { alignItems: 'flex-end', justifyContent: 'space-between' },
  amount: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  badge: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: COLORS.text },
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
  helperText: { fontSize: 11, color: COLORS.muted, marginBottom: 6 },
  chipRow: { flexDirection: 'row', marginBottom: 8 },
  rateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 6,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  row2: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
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
  addLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 10,
    marginBottom: 10,
    backgroundColor: '#ECFDF5',
  },
  addLineText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  detailCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 8,
  },
  detailTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  detailSub: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  metaSmall: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  splitDates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  sectionHeading: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  itemLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#EEF4F1',
  },
  itemLineName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  itemLineAmt: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  detailRowLabel: { fontSize: 12, color: COLORS.muted },
  detailRowVal: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
  },
  actionRow2: { flexDirection: 'row', gap: 10 },
  outlineDangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.warningSoft,
    borderRadius: 12,
    paddingVertical: 12,
  },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 12,
    paddingVertical: 12,
  },
  outlineBtnText: { fontSize: 13, fontWeight: '700' },
  overlayBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  overlayCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  overlayBtns: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
