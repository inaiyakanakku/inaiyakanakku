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
import { Edit2, Package, Plus, Search, Trash2, Users, X } from 'lucide-react-native';
import { apiRequest, extractArray, MobileCompany } from '../api/client';
import { COLORS, formatMoney } from '../theme';

interface CatalogScreenProps {
  company: MobileCompany;
  initialTab?: 'customers' | 'products';
  refreshSignal?: number;
  onDataChanged?: () => void;
}

const MEASUREMENT_TYPES = ['QUANTITY', 'WEIGHT', 'VOLUME'] as const;
const GST_RATES = [0, 5, 12, 18, 28];

export function CatalogScreen({
  company,
  initialTab = 'customers',
  refreshSignal = 0,
  onDataChanged,
}: CatalogScreenProps) {
  const [tab, setTab] = useState<'customers' | 'products'>(initialTab);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Detail modal
  const [detailItem, setDetailItem] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Customer fields
  const [custDisplayName, setCustDisplayName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custType, setCustType] = useState<'RETAIL' | 'WHOLESALE'>('RETAIL');
  const [custGstin, setCustGstin] = useState('');
  const [custCity, setCustCity] = useState('');
  const [custState, setCustState] = useState('');
  const [custAddress, setCustAddress] = useState('');

  // Product fields
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodHsn, setProdHsn] = useState('');
  const [prodType, setProdType] = useState<'QUANTITY' | 'WEIGHT' | 'VOLUME'>('QUANTITY');
  const [prodPrice, setProdPrice] = useState('');
  const [prodUnit, setProdUnit] = useState('PCS');
  const [prodTaxRate, setProdTaxRate] = useState<number>(0);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadList = useCallback(async () => {
    setListError(null);
    try {
      const data = await apiRequest(
        tab === 'customers' ? '/customers?limit=200' : '/products?limit=200'
      );
      setItems(extractArray(data));
    } catch (err: any) {
      setListError(err?.message || `Unable to load ${tab}.`);
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    loadList();
  }, [company.id, tab, refreshSignal, loadList]);

  const openDetailModal = async (item: any) => {
    setDetailItem(item);
    setDetailLoading(true);
    try {
      const endpoint = tab === 'customers' ? `/customers/${item.id}` : `/products/${item.id}`;
      const full = await apiRequest(endpoint);
      setDetailItem(full);
    } catch {
      // keep list item summary if detail lookup fails
    } finally {
      setDetailLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setCustDisplayName('');
    setCustPhone('');
    setCustEmail('');
    setCustType('RETAIL');
    setCustGstin('');
    setCustCity('');
    setCustState('');
    setCustAddress('');

    setProdName('');
    setProdSku('');
    setProdHsn('');
    setProdType('QUANTITY');
    setProdPrice('');
    setProdUnit('PCS');
    setProdTaxRate(0);
    setFormOpen(true);
  };

  const openEditModal = (item: any) => {
    setDetailItem(null);
    setEditingId(item.id);
    if (tab === 'customers') {
      setCustDisplayName(item.display_name || item.legal_name || item.name || '');
      setCustPhone(item.phone || '');
      setCustEmail(item.email || '');
      setCustType(item.customer_type === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL');
      setCustGstin(item.gstin || '');
      setCustCity(item.billing_city || '');
      setCustState(item.billing_state || '');
      setCustAddress(item.billing_address || item.billing_address_line1 || '');
    } else {
      setProdName(item.name || item.product_name || '');
      setProdSku(item.sku || '');
      setProdHsn(item.hsn_sac || item.hsn_code || '');
      setProdType(
        item.measurement_type === 'WEIGHT' || item.measurement_type === 'VOLUME'
          ? item.measurement_type
          : 'QUANTITY'
      );
      const rate =
        item.pricingProfile?.unit_rate ?? item.selling_price ?? item.unit_rate ?? 0;
      setProdPrice(String(rate));
      setProdUnit(item.pricingProfile?.unit_label || item.unit_of_measure || 'PCS');
      setProdTaxRate(Number(item.tax_rate || 0));
    }
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (tab === 'customers') {
      if (custDisplayName.trim().length < 2) {
        Alert.alert('Required', 'Customer name must be at least 2 characters.');
        return;
      }
      setSaving(true);
      try {
        const body = {
          displayName: custDisplayName.trim(),
          phone: custPhone.trim() || undefined,
          email: custEmail.trim() || undefined,
          customerType: custType,
          gstin: custGstin.trim() || undefined,
          billingCity: custCity.trim() || undefined,
          billingState: custState.trim() || undefined,
          billingAddress: custAddress.trim() || undefined,
        };
        if (editingId) {
          await apiRequest(`/customers/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          });
        } else {
          await apiRequest('/customers', {
            method: 'POST',
            body: JSON.stringify(body),
          });
        }
        setFormOpen(false);
        await loadList();
        onDataChanged?.();
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to save customer.');
      } finally {
        setSaving(false);
      }
    } else {
      if (prodName.trim().length < 2) {
        Alert.alert('Required', 'Product name must be at least 2 characters.');
        return;
      }
      const priceNum = Math.max(0, parseFloat(prodPrice) || 0);
      setSaving(true);
      try {
        const body = {
          name: prodName.trim(),
          sku: prodSku.trim() || undefined,
          hsnSac: prodHsn.trim() || undefined,
          measurementType: prodType,
          sellingPrice: priceNum,
          unitRate: priceNum,
          unitOfMeasure: prodUnit.trim() || 'PCS',
          taxRate: prodTaxRate,
          pricingProfile: {
            sellingMode:
              prodType === 'WEIGHT'
                ? 'PACK_AND_WEIGHT'
                : prodType === 'VOLUME'
                ? 'EXPLICIT_SIZES'
                : 'UNIT_RATE',
            unitRate: priceNum,
            unitLabel: prodUnit.trim() || 'PCS',
          },
        };
        if (editingId) {
          await apiRequest(`/products/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          });
        } else {
          await apiRequest('/products', {
            method: 'POST',
            body: JSON.stringify(body),
          });
        }
        setFormOpen(false);
        await loadList();
        onDataChanged?.();
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to save product.');
      } finally {
        setSaving(false);
      }
    }
  };

  const handleDelete = (item: any) => {
    const title = tab === 'customers' ? 'Delete Customer?' : 'Delete Product?';
    Alert.alert(title, 'Move this record to Recycle Bin?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(
              tab === 'customers' ? `/customers/${item.id}` : `/products/${item.id}`,
              { method: 'DELETE' }
            );
            setDetailItem(null);
            await loadList();
            onDataChanged?.();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Failed to delete record.');
          }
        },
      },
    ]);
  };

  const filtered = items.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      String(item.display_name || item.legal_name || item.name || item.product_name || '')
        .toLowerCase()
        .includes(q) ||
      String(item.phone || item.sku || item.email || item.gstin || '')
        .toLowerCase()
        .includes(q)
    );
  });

  return (
    <View style={styles.screen}>
      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'customers' && styles.segActive]}
          onPress={() => setTab('customers')}
        >
          <Text style={[styles.segText, tab === 'customers' && styles.segTextActive]}>
            Customers
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'products' && styles.segActive]}
          onPress={() => setTab('products')}
        >
          <Text style={[styles.segText, tab === 'products' && styles.segTextActive]}>
            Products
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.topBar}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={
              tab === 'customers' ? 'Search name, phone, GSTIN...' : 'Search product name or SKU...'
            }
            placeholderTextColor={COLORS.muted}
          />
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={openAddModal}>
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
                loadList();
              }}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              {tab === 'customers' ? (
                <Users size={30} color={COLORS.muted} />
              ) : (
                <Package size={30} color={COLORS.muted} />
              )}
              <Text style={styles.emptyTitle}>
                No {tab === 'customers' ? 'customers' : 'products'} yet
              </Text>
              <Text style={styles.emptySub}>
                Tap + in the top right to create your first {tab === 'customers' ? 'customer' : 'product'}.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => openDetailModal(item)}>
              <View style={styles.cardLeft}>
                <Text style={styles.itemTitle}>
                  {item.display_name || item.legal_name || item.name || item.product_name}
                </Text>
                <Text style={styles.itemSub}>
                  {tab === 'customers'
                    ? [item.phone, item.billing_city, item.customer_type].filter(Boolean).join(' · ') ||
                      item.email ||
                      'Tap to view details'
                    : `SKU: ${item.sku || '—'} · GST ${item.tax_rate ?? 0}% · ${item.unit_of_measure || item.measurement_type}`}
                </Text>
              </View>
              {tab === 'products' ? (
                <Text style={styles.price}>
                  {formatMoney(item.selling_price ?? item.unit_rate ?? 0, currency)}
                </Text>
              ) : (
                <View style={styles.typeBadge}>
                  <Text style={styles.typeBadgeText}>{item.customer_type || 'RETAIL'}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
        />
      )}

      {/* DETAIL / VIEW MODAL */}
      <Modal
        visible={!!detailItem}
        animationType="slide"
        onRequestClose={() => setDetailItem(null)}
      >
        <SafeAreaView style={styles.modalWrap} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {tab === 'customers' ? 'Customer Details' : 'Product Details'}
            </Text>
            <TouchableOpacity onPress={() => setDetailItem(null)}>
              <X size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          {detailLoading && !detailItem ? (
            <View style={styles.center}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : detailItem ? (
            <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 32, gap: 12 }}>
              <View style={styles.detailCard}>
                <Text style={styles.detailBig}>
                  {detailItem.display_name ||
                    detailItem.legal_name ||
                    detailItem.name ||
                    detailItem.product_name}
                </Text>
                {tab === 'customers' ? (
                  <>
                    <DetailRow label="Customer Type" value={detailItem.customer_type || 'RETAIL'} />
                    <DetailRow label="Phone" value={detailItem.phone || '—'} />
                    <DetailRow label="Email" value={detailItem.email || '—'} />
                    <DetailRow label="GSTIN" value={detailItem.gstin || '—'} />
                    <DetailRow label="City" value={detailItem.billing_city || '—'} />
                    <DetailRow label="State" value={detailItem.billing_state || '—'} />
                    <DetailRow
                      label="Billing Address"
                      value={detailItem.billing_address || '—'}
                    />
                  </>
                ) : (
                  <>
                    <DetailRow
                      label="Selling Price"
                      value={formatMoney(
                        detailItem.pricingProfile?.unit_rate ??
                          detailItem.selling_price ??
                          detailItem.unit_rate ??
                          0,
                        currency
                      )}
                    />
                    <DetailRow label="SKU" value={detailItem.sku || '—'} />
                    <DetailRow
                      label="HSN / SAC"
                      value={detailItem.hsn_sac || detailItem.hsn_code || '—'}
                    />
                    <DetailRow
                      label="Measurement"
                      value={detailItem.measurement_type || 'QUANTITY'}
                    />
                    <DetailRow label="GST Rate" value={`${detailItem.tax_rate ?? 0}%`} />
                    <DetailRow
                      label="Status"
                      value={detailItem.sale_status || 'AVAILABLE'}
                    />
                  </>
                )}
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.editBtn}
                  onPress={() => openEditModal(detailItem)}
                >
                  <Edit2 size={15} color={COLORS.primary} />
                  <Text style={styles.editBtnText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDelete(detailItem)}
                >
                  <Trash2 size={15} color={COLORS.danger} />
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* ADD / EDIT MODAL */}
      <Modal
        visible={formOpen}
        animationType="slide"
        onRequestClose={() => setFormOpen(false)}
      >
        <SafeAreaView style={styles.modalWrap} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingId
                  ? tab === 'customers'
                    ? 'Edit Customer'
                    : 'Edit Product'
                  : tab === 'customers'
                  ? 'Add Customer'
                  : 'Add Product'}
              </Text>
              <TouchableOpacity onPress={() => setFormOpen(false)}>
                <X size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={{ paddingBottom: 36 }}
              keyboardShouldPersistTaps="handled"
            >
              {tab === 'customers' ? (
                <>
                  <Text style={styles.label}>Customer / Business Name *</Text>
                  <TextInput
                    style={styles.input}
                    value={custDisplayName}
                    onChangeText={setCustDisplayName}
                    placeholder="e.g. Sri Murugan Stores"
                    placeholderTextColor={COLORS.muted}
                  />

                  <Text style={styles.label}>Customer Type</Text>
                  <View style={styles.chipRow}>
                    {(['RETAIL', 'WHOLESALE'] as const).map((t) => (
                      <TouchableOpacity
                        key={t}
                        style={[styles.chip, custType === t && styles.chipActive]}
                        onPress={() => setCustType(t)}
                      >
                        <Text style={[styles.chipText, custType === t && styles.chipTextActive]}>
                          {t}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Phone Number</Text>
                  <TextInput
                    style={styles.input}
                    value={custPhone}
                    onChangeText={setCustPhone}
                    keyboardType="phone-pad"
                    placeholder="+91 98765 43210"
                    placeholderTextColor={COLORS.muted}
                  />

                  <Text style={styles.label}>Email</Text>
                  <TextInput
                    style={styles.input}
                    value={custEmail}
                    onChangeText={setCustEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="billing@customer.com"
                    placeholderTextColor={COLORS.muted}
                  />

                  <Text style={styles.label}>GSTIN (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    value={custGstin}
                    onChangeText={setCustGstin}
                    autoCapitalize="characters"
                    placeholder="33AAAAA0000A1Z5"
                    placeholderTextColor={COLORS.muted}
                  />

                  <View style={styles.row2}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>City</Text>
                      <TextInput
                        style={styles.input}
                        value={custCity}
                        onChangeText={setCustCity}
                        placeholder="Chennai"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>State</Text>
                      <TextInput
                        style={styles.input}
                        value={custState}
                        onChangeText={setCustState}
                        placeholder="Tamil Nadu"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>Billing Address</Text>
                  <TextInput
                    style={styles.input}
                    value={custAddress}
                    onChangeText={setCustAddress}
                    placeholder="Street, Area, Pincode"
                    placeholderTextColor={COLORS.muted}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.label}>Product Name *</Text>
                  <TextInput
                    style={styles.input}
                    value={prodName}
                    onChangeText={setProdName}
                    placeholder="e.g. Ragi Millet Cookies 250g"
                    placeholderTextColor={COLORS.muted}
                  />

                  <Text style={styles.label}>Measurement Type</Text>
                  <View style={styles.chipRow}>
                    {MEASUREMENT_TYPES.map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[styles.chip, prodType === m && styles.chipActive]}
                        onPress={() => {
                          setProdType(m);
                          if (m === 'WEIGHT') setProdUnit('KG');
                          else if (m === 'VOLUME') setProdUnit('L');
                          else setProdUnit('PCS');
                        }}
                      >
                        <Text style={[styles.chipText, prodType === m && styles.chipTextActive]}>
                          {m}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.row2}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Selling Price ({currency})</Text>
                      <TextInput
                        style={styles.input}
                        value={prodPrice}
                        onChangeText={setProdPrice}
                        keyboardType="numeric"
                        placeholder="0.00"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Unit (PCS / BOX / KG)</Text>
                      <TextInput
                        style={styles.input}
                        value={prodUnit}
                        onChangeText={setProdUnit}
                        placeholder="PCS"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  </View>

                  <View style={styles.row2}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>SKU</Text>
                      <TextInput
                        style={styles.input}
                        value={prodSku}
                        onChangeText={setProdSku}
                        placeholder="SKU-001"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>HSN / SAC</Text>
                      <TextInput
                        style={styles.input}
                        value={prodHsn}
                        onChangeText={setProdHsn}
                        placeholder="1905"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>GST Rate (%)</Text>
                  <View style={styles.chipRow}>
                    {GST_RATES.map((r) => (
                      <TouchableOpacity
                        key={r}
                        style={[styles.chip, prodTaxRate === r && styles.chipActive]}
                        onPress={() => setProdTaxRate(r)}
                      >
                        <Text style={[styles.chipText, prodTaxRate === r && styles.chipTextActive]}>
                          {r}%
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {editingId ? 'Save Changes' : tab === 'customers' ? 'Save Customer' : 'Save Product'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailRowLabel}>{label}</Text>
      <Text style={styles.detailRowVal}>{value}</Text>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.muted, textAlign: 'center' },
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
  typeBadge: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  typeBadgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primary },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  row2: { flexDirection: 'row', gap: 10 },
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
  detailBig: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: '#EEF4F1',
  },
  detailRowLabel: { fontSize: 12, color: COLORS.muted },
  detailRowVal: { fontSize: 13, fontWeight: '600', color: COLORS.text, maxWidth: '62%', textAlign: 'right' },
  actionRow: { flexDirection: 'row', gap: 10 },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 12,
    paddingVertical: 13,
  },
  editBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 12,
    paddingVertical: 13,
  },
  deleteBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.danger },
});
