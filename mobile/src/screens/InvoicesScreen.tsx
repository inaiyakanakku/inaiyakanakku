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
import { Plus, Search, X } from 'lucide-react-native';
import { apiRequest, MobileCompany } from '../api/client';
import { COLORS, formatMoney, formatShortDate } from '../theme';

interface InvoicesScreenProps {
  company: MobileCompany;
}

export function InvoicesScreen({ company }: InvoicesScreenProps) {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const loadInvoices = useCallback(async () => {
    try {
      const data = await apiRequest<any[]>('/invoices');
      setInvoices(Array.isArray(data) ? data : (data as any)?.items || []);
    } catch {
      setInvoices([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    loadInvoices();
  }, [company.id, loadInvoices]);

  const openCreateModal = async () => {
    setCreateOpen(true);
    try {
      const [cData, pData] = await Promise.all([
        apiRequest<any[]>('/customers'),
        apiRequest<any[]>('/products'),
      ]);
      const cList = Array.isArray(cData) ? cData : (cData as any)?.items || [];
      const pList = Array.isArray(pData) ? pData : (pData as any)?.items || [];
      setCustomers(cList);
      setProducts(pList);
      if (cList[0]) setSelectedCustomerId(cList[0].id);
      if (pList[0]) {
        setSelectedProductId(pList[0].id);
        setUnitPrice(String(pList[0].selling_price || pList[0].unit_price || 0));
      }
    } catch {
      // ignore
    }
  };

  const handleCreateInvoice = async () => {
    const cust = customers.find((c) => c.id === selectedCustomerId);
    const prod = products.find((p) => p.id === selectedProductId);
    const quantity = Math.max(1, Number(qty) || 1);
    const rate = Math.max(0, Number(unitPrice) || 0);
    if (!cust) {
      Alert.alert('Select Customer', 'Please add or select a customer first.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId: cust.id,
          customerName: cust.name || cust.display_name || 'Customer',
          items: [
            {
              productId: prod?.id || null,
              productName: prod?.name || 'Item',
              quantity,
              unitPrice: rate,
              taxRate: Number(prod?.gst_rate || 0),
            },
          ],
          status: 'ISSUED',
        }),
      });
      setCreateOpen(false);
      await loadInvoices();
      Alert.alert('Success', 'Invoice created successfully.');
    } catch (err: any) {
      Alert.alert(
        err?.upgradeRequired ? 'Plan Limit Reached' : 'Error',
        err?.message || 'Failed to create invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  const filtered = invoices.filter((inv) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      String(inv.invoice_number || inv.invoiceNumber || '').toLowerCase().includes(q) ||
      String(inv.customer_name || inv.customerName || '').toLowerCase().includes(q)
    );
  });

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
              <Text style={styles.emptyTitle}>No invoices found</Text>
              <Text style={styles.emptySub}>Tap + to create your first GST invoice.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardLeft}>
                <Text style={styles.invNum}>{item.invoice_number || item.invoiceNumber}</Text>
                <Text style={styles.custName}>{item.customer_name || item.customerName}</Text>
                <Text style={styles.dateText}>
                  Issued {formatShortDate(item.issue_date || item.issueDate)}
                </Text>
              </View>
              <View style={styles.cardRight}>
                <Text style={styles.amount}>
                  {formatMoney(item.grand_total ?? item.grandTotal ?? 0, currency)}
                </Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{String(item.status || 'ISSUED')}</Text>
                </View>
              </View>
            </View>
          )}
        />
      )}

      <Modal visible={createOpen} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modalWrap}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>New Invoice</Text>
            <TouchableOpacity onPress={() => setCreateOpen(false)}>
              <X size={20} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody}>
            <Text style={styles.label}>Customer</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              {customers.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.chip, selectedCustomerId === c.id && styles.chipActive]}
                  onPress={() => setSelectedCustomerId(c.id)}
                >
                  <Text
                    style={[styles.chipText, selectedCustomerId === c.id && styles.chipTextActive]}
                  >
                    {c.name || c.display_name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.label}>Product / Item</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              {products.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.chip, selectedProductId === p.id && styles.chipActive]}
                  onPress={() => {
                    setSelectedProductId(p.id);
                    setUnitPrice(String(p.selling_price || p.unit_price || 0));
                  }}
                >
                  <Text
                    style={[styles.chipText, selectedProductId === p.id && styles.chipTextActive]}
                  >
                    {p.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.row2}>
              <View style={styles.col}>
                <Text style={styles.label}>Quantity</Text>
                <TextInput
                  style={styles.input}
                  value={qty}
                  onChangeText={setQty}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>Unit Price ({currency})</Text>
                <TextInput
                  style={styles.input}
                  value={unitPrice}
                  onChangeText={setUnitPrice}
                  keyboardType="numeric"
                />
              </View>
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
        </View>
      </Modal>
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
  listContent: { padding: 14, paddingTop: 6, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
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
  badge: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primary },
  modalWrap: { flex: 1, backgroundColor: COLORS.bg },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  modalBody: { padding: 16 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginTop: 12, marginBottom: 6 },
  chipRow: { flexDirection: 'row', marginBottom: 6 },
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
  row2: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  input: {
    height: 42,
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
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
