import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Plus, Search, X } from 'lucide-react-native';
import { apiRequest, MobileCompany } from '../api/client';
import { COLORS, formatMoney } from '../theme';

interface CatalogScreenProps {
  company: MobileCompany;
}

export function CatalogScreen({ company }: CatalogScreenProps) {
  const [tab, setTab] = useState<'customers' | 'products'>('customers');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [secondary, setSecondary] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const loadList = useCallback(async () => {
    try {
      const data = await apiRequest<any[]>(tab === 'customers' ? '/customers' : '/products');
      setItems(Array.isArray(data) ? data : (data as any)?.items || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    loadList();
  }, [company.id, tab, loadList]);

  const handleAdd = async () => {
    if (!name.trim()) {
      Alert.alert('Required', `Please enter a ${tab === 'customers' ? 'customer' : 'product'} name.`);
      return;
    }
    setSaving(true);
    try {
      if (tab === 'customers') {
        await apiRequest('/customers', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            phone: secondary.trim() || undefined,
          }),
        });
      } else {
        await apiRequest('/products', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            sellingPrice: Number(secondary) || 0,
            unitPrice: Number(secondary) || 0,
          }),
        });
      }
      setAddOpen(false);
      setName('');
      setSecondary('');
      await loadList();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save record.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = items.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      String(item.name || item.display_name || '').toLowerCase().includes(q) ||
      String(item.phone || item.sku || item.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.screen}>
      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'customers' && styles.segActive]}
          onPress={() => setTab('customers')}
        >
          <Text style={[styles.segText, tab === 'customers' && styles.segTextActive]}>Customers</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'products' && styles.segActive]}
          onPress={() => setTab('products')}
        >
          <Text style={[styles.segText, tab === 'products' && styles.segTextActive]}>Products</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.topBar}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={tab === 'customers' ? 'Search customers...' : 'Search products or SKU...'}
            placeholderTextColor={COLORS.muted}
          />
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setAddOpen(true)}>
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
                loadList();
              }}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>
                No {tab === 'customers' ? 'customers' : 'products'} yet
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardLeft}>
                <Text style={styles.itemTitle}>{item.name || item.display_name}</Text>
                <Text style={styles.itemSub}>
                  {tab === 'customers'
                    ? item.phone || item.email || 'No contact info'
                    : `SKU: ${item.sku || '—'} · GST ${item.gst_rate ?? 0}%`}
                </Text>
              </View>
              {tab === 'products' && (
                <Text style={styles.price}>
                  {formatMoney(item.selling_price ?? item.unit_price ?? 0, currency)}
                </Text>
              )}
            </View>
          )}
        />
      )}

      <Modal visible={addOpen} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modalWrap}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {tab === 'customers' ? 'Add Customer' : 'Add Product'}
            </Text>
            <TouchableOpacity onPress={() => setAddOpen(false)}>
              <X size={20} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          <View style={styles.modalBody}>
            <Text style={styles.label}>
              {tab === 'customers' ? 'Customer / Business Name' : 'Product Name'}
            </Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder={tab === 'customers' ? 'Enter name' : 'Enter item name'}
            />

            <Text style={styles.label}>
              {tab === 'customers' ? 'Phone Number' : `Selling Price (${currency})`}
            </Text>
            <TextInput
              style={styles.input}
              value={secondary}
              onChangeText={setSecondary}
              keyboardType={tab === 'customers' ? 'phone-pad' : 'numeric'}
              placeholder={tab === 'customers' ? '+91 98765 43210' : '0.00'}
            />

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              onPress={handleAdd}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>Save</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 14,
    marginTop: 12,
    backgroundColor: '#E5EFEA',
    borderRadius: 10,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  segActive: { backgroundColor: COLORS.card },
  segText: { fontSize: 13, fontWeight: '600', color: COLORS.muted },
  segTextActive: { color: COLORS.primary, fontWeight: '700' },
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
  emptyTitle: { fontSize: 14, fontWeight: '600', color: COLORS.muted },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  cardLeft: { flex: 1, paddingRight: 8 },
  itemTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  itemSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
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
