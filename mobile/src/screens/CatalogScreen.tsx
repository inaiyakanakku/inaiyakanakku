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
import { Edit2, Package, Plus, Search, Trash2, Users, X } from 'lucide-react-native';
import { apiRequest, MobileCompany } from '../api/client';
import {
  cachedFetchList,
  isTempOfflineId,
  mutateWithOfflineQueue,
} from '../offline/syncEngine';
import { formatMoney, useAppTheme } from '../theme';
import { CustomerFormModal, ProductFormModal } from '../components/QuickForms';

interface CatalogScreenProps {
  company: MobileCompany;
  initialTab?: 'customers' | 'products';
  openAddRequest?: { tab: 'customers' | 'products'; seq: number };
  openCustomerRequest?: {
    customerId?: string | null;
    customerName?: string | null;
    seq: number;
  };
  refreshSignal?: number;
  onDataChanged?: () => void;
}

export function CatalogScreen({
  company,
  initialTab = 'customers',
  openAddRequest,
  openCustomerRequest,
  refreshSignal = 0,
  onDataChanged,
}: CatalogScreenProps) {
  const { colors } = useAppTheme();

  const [tab, setTab] = useState<'customers' | 'products'>(initialTab);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Detail modal
  const [detailItem, setDetailItem] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Add / Edit modal via reusable QuickForms
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<any | null>(null);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!openAddRequest?.seq) return;
    setTab(openAddRequest.tab);
    setDetailItem(null);
    setEditingRecord(null);
    if (openAddRequest.tab === 'customers') {
      setProductFormOpen(false);
      setCustomerFormOpen(true);
    } else {
      setCustomerFormOpen(false);
      setProductFormOpen(true);
    }
  }, [openAddRequest?.seq]);

  useEffect(() => {
    if (!openCustomerRequest?.seq) return;
    let cancelled = false;
    setTab('customers');
    setCustomerFormOpen(false);
    setProductFormOpen(false);
    setEditingRecord(null);

    const resolveAndOpen = async () => {
      const targetId = openCustomerRequest.customerId ? String(openCustomerRequest.customerId) : '';
      const targetName = (openCustomerRequest.customerName || '').trim().toLowerCase();

      const findInList = (list: any[]) => {
        if (targetId) {
          const byId = list.find(
            (c) =>
              String(c.id) === targetId ||
              String(c.public_id || '') === targetId ||
              String(c.org_record_id || '') === targetId
          );
          if (byId) return byId;
        }
        if (targetName) {
          return list.find((c) => {
            const label = String(c.display_name || c.legal_name || c.name || '').trim().toLowerCase();
            return label === targetName;
          });
        }
        return null;
      };

      let found = findInList(items);
      if (!found) {
        try {
          const res = await cachedFetchList(company.id, 'customers', '/customers?limit=200', 'customer');
          found = findInList(res.items);
        } catch {
          // fallback below
        }
      }

      if (!found && targetId && !isTempOfflineId(targetId)) {
        try {
          found = await apiRequest(`/customers/${targetId}`);
        } catch {
          // ignore
        }
      }

      if (cancelled) return;
      if (found) {
        setDetailItem(found);
        if (!isTempOfflineId(found.id)) {
          setDetailLoading(true);
          try {
            const full = await apiRequest(`/customers/${found.id}`);
            if (!cancelled && full) setDetailItem(full);
          } catch {
            // keep summary match
          } finally {
            if (!cancelled) setDetailLoading(false);
          }
        } else {
          setDetailLoading(false);
        }
      } else {
        Alert.alert(
          'Customer Not Found',
          'Could not locate this customer profile. Check the Customers list or sync pending offline records.'
        );
      }
    };

    void resolveAndOpen();
    return () => {
      cancelled = true;
    };
  }, [openCustomerRequest?.seq, company.id]);

  const loadList = useCallback(async () => {
    setListError(null);
    try {
      const entity = tab === 'customers' ? 'customer' : 'product';
      const { items: nextItems } = await cachedFetchList(
        company.id,
        tab,
        tab === 'customers' ? '/customers?limit=200' : '/products?limit=1000',
        entity
      );
      setItems(nextItems);
    } catch (err: any) {
      setListError(err?.message || `Unable to load ${tab}.`);
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [company.id, tab]);

  useEffect(() => {
    setLoading(true);
    loadList();
  }, [company.id, tab, refreshSignal, loadList]);

  const openDetailModal = async (item: any) => {
    setDetailItem(item);
    if (isTempOfflineId(item?.id)) {
      setDetailLoading(false);
      return;
    }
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
    setEditingRecord(null);
    if (tab === 'customers') {
      setCustomerFormOpen(true);
    } else {
      setProductFormOpen(true);
    }
  };

  const openEditModal = (item: any) => {
    setDetailItem(null);
    setEditingRecord(item);
    setTimeout(() => {
      if (tab === 'customers') {
        setCustomerFormOpen(true);
      } else {
        setProductFormOpen(true);
      }
    }, 100);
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
            const labelName =
              item.display_name || item.legal_name || item.name || item.product_name || item.id;
            const res = await mutateWithOfflineQueue({
              companyId: company.id,
              entity: tab === 'customers' ? 'customer' : 'product',
              op: 'DELETE',
              label: `Delete ${tab === 'customers' ? 'customer' : 'product'} · ${labelName}`,
              path: tab === 'customers' ? `/customers/${item.id}` : `/products/${item.id}`,
              method: 'DELETE',
              tempId: String(item.id),
              cacheKeyToUpdate: tab,
            });
            setDetailItem(null);
            if (res.queued) {
              Alert.alert(
                'Queued Offline',
                'Deletion saved locally and will sync when you are back online.'
              );
            }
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
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.segmentWrap,
          { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.segBtn,
            tab === 'customers' && { backgroundColor: colors.card },
          ]}
          onPress={() => setTab('customers')}
        >
          <Text
            style={[
              styles.segText,
              { color: colors.muted },
              tab === 'customers' && { color: colors.primary, fontWeight: '700' },
            ]}
          >
            Customers
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.segBtn,
            tab === 'products' && { backgroundColor: colors.card },
          ]}
          onPress={() => setTab('products')}
        >
          <Text
            style={[
              styles.segText,
              { color: colors.muted },
              tab === 'products' && { color: colors.primary, fontWeight: '700' },
            ]}
          >
            Products
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.topBar}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Search size={16} color={colors.muted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder={
              tab === 'customers' ? 'Search name, phone, GSTIN...' : 'Search product name or SKU...'
            }
            placeholderTextColor={colors.muted}
          />
        </View>
        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          onPress={openAddModal}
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
                loadList();
              }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              {tab === 'customers' ? (
                <Users size={30} color={colors.muted} />
              ) : (
                <Package size={30} color={colors.muted} />
              )}
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No {tab === 'customers' ? 'customers' : 'products'} yet
              </Text>
              <Text style={[styles.emptySub, { color: colors.muted }]}>
                Tap + in the top right to create your first{' '}
                {tab === 'customers' ? 'customer' : 'product'}.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openDetailModal(item)}
            >
              <View style={styles.cardLeft}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>
                    {item.display_name || item.legal_name || item.name || item.product_name}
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
                <Text style={[styles.itemSub, { color: colors.muted }]}>
                  {tab === 'customers'
                    ? [item.phone, item.billing_city, item.customer_type].filter(Boolean).join(' · ') ||
                      item.email ||
                      'Tap to view details'
                    : `Unit: ${
                        item.pricingProfile?.unit_label ||
                        item.unit_of_measure ||
                        'PCS'
                      } · ${
                        Number(item.tax_rate || 0) > 0
                          ? `${item.tax_rate}% GST (${item.is_tax_inclusive ? 'With Tax' : 'Without Tax'})`
                          : 'Without GST'
                      }${item.sku ? ` · ${item.sku}` : ''}`}
                </Text>
              </View>
              {tab === 'products' ? (
                <Text style={[styles.price, { color: colors.primary }]}>
                  {formatMoney(
                    item.pricingProfile?.unit_rate ?? item.selling_price ?? item.unit_rate ?? 0,
                    currency
                  )}
                </Text>
              ) : (
                <View style={[styles.typeBadge, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.typeBadgeText, { color: colors.primary }]}>
                    {item.customer_type || 'RETAIL'}
                  </Text>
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
        <SafeAreaView style={[styles.modalWrap, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: colors.card, borderBottomColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {tab === 'customers' ? 'Customer Details' : 'Product Details'}
            </Text>
            <TouchableOpacity onPress={() => setDetailItem(null)}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          {detailLoading && !detailItem ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : detailItem ? (
            <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 32, gap: 12 }}>
              <View style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.detailBig, { color: colors.text }]}>
                  {detailItem.display_name ||
                    detailItem.legal_name ||
                    detailItem.name ||
                    detailItem.product_name}
                </Text>
                {tab === 'customers' ? (
                  <>
                    <DetailRow label="Customer Type" value={detailItem.customer_type || 'RETAIL'} />
                    <DetailRow
                      label="Default Discount"
                      value={`${Number(detailItem.default_discount_percent ?? 0)}%`}
                    />
                    <DetailRow label="Phone" value={detailItem.phone || '—'} />
                    <DetailRow label="Email" value={detailItem.email || '—'} />
                    <DetailRow label="GSTIN" value={detailItem.gstin || '—'} />
                    <DetailRow label="Pincode" value={detailItem.billing_pincode || '—'} />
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
                    <DetailRow
                      label="Unit of Measure"
                      value={
                        detailItem.pricingProfile?.unit_label ||
                        detailItem.unit_of_measure ||
                        'PCS'
                      }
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
                    <DetailRow
                      label="GST Mode"
                      value={
                        Number(detailItem.tax_rate || 0) > 0
                          ? `With GST (${detailItem.tax_rate}% · ${detailItem.is_tax_inclusive ? 'Tax Included' : 'Tax Extra'})`
                          : 'Without GST (0%)'
                      }
                    />
                    <DetailRow
                      label="Status"
                      value={detailItem.sale_status || 'AVAILABLE'}
                    />
                  </>
                )}
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.editBtn, { backgroundColor: colors.primarySoft }]}
                  onPress={() => openEditModal(detailItem)}
                >
                  <Edit2 size={15} color={colors.primary} />
                  <Text style={[styles.editBtnText, { color: colors.primary }]}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.deleteBtn, { backgroundColor: colors.dangerSoft }]}
                  onPress={() => handleDelete(detailItem)}
                >
                  <Trash2 size={15} color={colors.danger} />
                  <Text style={[styles.deleteBtnText, { color: colors.danger }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      <CustomerFormModal
        visible={customerFormOpen}
        companyId={company.id}
        editingCustomer={editingRecord}
        onClose={() => {
          setCustomerFormOpen(false);
          setEditingRecord(null);
        }}
        onSaved={async () => {
          await loadList();
          onDataChanged?.();
        }}
      />

      <ProductFormModal
        visible={productFormOpen}
        companyId={company.id}
        currency={currency}
        editingProduct={editingRecord}
        onClose={() => {
          setProductFormOpen(false);
          setEditingRecord(null);
        }}
        onSaved={async () => {
          await loadList();
          onDataChanged?.();
        }}
      />
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.detailRow, { borderTopColor: colors.divider }]}>
      <Text style={[styles.detailRowLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.detailRowVal, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 10,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  segText: { fontSize: 13, fontWeight: '600' },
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
  emptySub: { fontSize: 12, textAlign: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  cardLeft: { flex: 1, paddingRight: 8 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemSub: { fontSize: 12, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '800' },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  typeBadgeText: { fontSize: 10, fontWeight: '700' },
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
  detailCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  detailBig: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderTopWidth: 1,
  },
  detailRowLabel: { fontSize: 12 },
  detailRowVal: { fontSize: 13, fontWeight: '600', maxWidth: '62%', textAlign: 'right' },
  actionRow: { flexDirection: 'row', gap: 10 },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 13,
  },
  editBtnText: { fontSize: 14, fontWeight: '700' },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 13,
  },
  deleteBtnText: { fontSize: 14, fontWeight: '700' },
});
