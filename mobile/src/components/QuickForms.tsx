import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useAppTheme } from '../theme';

export const PRODUCT_UNITS = [
  { value: 'BOX', label: 'BOX — Box of items', measurementType: 'QUANTITY' as const },
  { value: 'PAC', label: 'PAC — Packs / Pouches', measurementType: 'QUANTITY' as const },
  { value: 'PCS', label: 'PCS — Pieces / Units', measurementType: 'QUANTITY' as const },
  { value: 'KG', label: 'KG — Kilograms', measurementType: 'WEIGHT' as const },
  { value: 'G', label: 'G — Grams', measurementType: 'WEIGHT' as const },
  { value: 'LTR', label: 'LTR — Litres', measurementType: 'VOLUME' as const },
  { value: 'BTL', label: 'BTL — Bottles', measurementType: 'VOLUME' as const },
  { value: 'DOZ', label: 'DOZ — Dozens', measurementType: 'QUANTITY' as const },
  { value: 'SET', label: 'SET — Sets', measurementType: 'QUANTITY' as const },
];

export const GST_RATES = [0, 5, 12, 18, 28];

export interface PickerOption {
  value: string;
  label: string;
  subtitle?: string;
}

interface SearchablePickerModalProps {
  visible: boolean;
  title: string;
  searchPlaceholder?: string;
  options: PickerOption[];
  selectedValue?: string;
  emptyText?: string;
  onSelect: (opt: PickerOption) => void;
  onCreateNew?: () => void;
  createNewLabel?: string;
  onClose: () => void;
}

export function SearchablePickerModal({
  visible,
  title,
  searchPlaceholder = 'Search...',
  options,
  selectedValue,
  emptyText = 'No options found.',
  onSelect,
  onCreateNew,
  createNewLabel = 'Create New',
  onClose,
}: SearchablePickerModalProps) {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const filtered = options.filter((o) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      o.label.toLowerCase().includes(q) ||
      (o.subtitle || '').toLowerCase().includes(q)
    );
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingVertical: 14,
            backgroundColor: colors.card,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {onCreateNew && (
              <TouchableOpacity
                onPress={onCreateNew}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: colors.primary,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                }}
              >
                <Plus size={14} color={colors.primaryFg} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primaryFg }}>
                  {createNewLabel}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onClose}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ padding: 14, paddingBottom: 6 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 12,
              paddingHorizontal: 12,
              height: 42,
            }}
          >
            <Search size={16} color={colors.muted} />
            <TextInput
              style={{ flex: 1, fontSize: 13, color: colors.text }}
              value={query}
              onChangeText={setQuery}
              placeholder={searchPlaceholder}
              placeholderTextColor={colors.muted}
            />
          </View>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.value}
          contentContainerStyle={{ padding: 14, paddingTop: 4, gap: 8 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={{ alignItems: 'center', padding: 32, gap: 10 }}>
              <Text style={{ fontSize: 13, color: colors.muted }}>{emptyText}</Text>
              {onCreateNew && (
                <TouchableOpacity
                  onPress={onCreateNew}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: colors.primary,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 10,
                  }}
                >
                  <Plus size={15} color={colors.primaryFg} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.primaryFg }}>
                    {createNewLabel}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const active = item.value === selectedValue;
            return (
              <TouchableOpacity
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: active ? colors.primarySoft : colors.card,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                  borderRadius: 12,
                  padding: 13,
                }}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                    {item.label}
                  </Text>
                  {item.subtitle ? (
                    <Text style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>
                      {item.subtitle}
                    </Text>
                  ) : null}
                </View>
                {active && <Check size={18} color={colors.primary} />}
              </TouchableOpacity>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

interface DropdownButtonProps {
  label?: string;
  valueText: string;
  placeholder: string;
  onPress: () => void;
}

export function DropdownButton({ label, valueText, placeholder, onPress }: DropdownButtonProps) {
  const { colors } = useAppTheme();
  return (
    <View>
      {label ? (
        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text, marginTop: 12, marginBottom: 6 }}>
          {label}
        </Text>
      ) : null}
      <TouchableOpacity
        onPress={onPress}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 44,
          backgroundColor: colors.inputBg,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 10,
          paddingHorizontal: 12,
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 14,
            fontWeight: valueText ? '600' : '400',
            color: valueText ? colors.text : colors.muted,
          }}
        >
          {valueText || placeholder}
        </Text>
        <ChevronDown size={17} color={colors.muted} />
      </TouchableOpacity>
    </View>
  );
}

interface CustomerFormModalProps {
  visible: boolean;
  editingCustomer?: any | null;
  onClose: () => void;
  onSaved: (customer: any) => void;
}

export function CustomerFormModal({
  visible,
  editingCustomer,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const { colors } = useAppTheme();
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [customerType, setCustomerType] = useState<'RETAIL' | 'WHOLESALE'>('RETAIL');
  const [gstin, setGstin] = useState('');
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingCustomer) {
      setDisplayName(editingCustomer.display_name || editingCustomer.legal_name || editingCustomer.name || '');
      setPhone(editingCustomer.phone || '');
      setEmail(editingCustomer.email || '');
      setCustomerType(editingCustomer.customer_type === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL');
      setGstin(editingCustomer.gstin || '');
      setPincode(editingCustomer.billing_pincode || '');
      setCity(editingCustomer.billing_city || '');
      setState(editingCustomer.billing_state || '');
      setAddress(editingCustomer.billing_address || editingCustomer.billing_address_line1 || '');
    } else {
      setDisplayName('');
      setPhone('');
      setEmail('');
      setCustomerType('RETAIL');
      setGstin('');
      setPincode('');
      setCity('');
      setState('');
      setAddress('');
    }
  }, [visible, editingCustomer]);

  const handlePincodeChange = async (val: string) => {
    const clean = val.replace(/[^0-9]/g, '').slice(0, 6);
    setPincode(clean);
    if (clean.length === 6) {
      try {
        const res = await apiRequest<{ city?: string; state?: string }>(`/customers/pincode/${clean}`);
        if (res?.city) setCity(res.city);
        if (res?.state) setState(res.state);
      } catch {
        // optional lookup
      }
    }
  };

  const handleSave = async () => {
    if (displayName.trim().length < 2) {
      Alert.alert('Required', 'Customer name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const body = {
        displayName: displayName.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        customerType,
        gstin: gstin.trim() || undefined,
        billingPincode: pincode.trim() || undefined,
        billingCity: city.trim() || undefined,
        billingState: state.trim() || undefined,
        billingAddress: address.trim() || undefined,
      };
      const saved = editingCustomer?.id
        ? await apiRequest(`/customers/${editingCustomer.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        : await apiRequest('/customers', { method: 'POST', body: JSON.stringify(body) });
      onSaved(saved);
      onClose();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
  ];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              {editingCustomer ? 'Edit Customer' : 'Add Customer'}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1, padding: 16 }} contentContainerStyle={{ paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
            <Text style={[styles.label, { color: colors.text }]}>Customer / Business Name *</Text>
            <TextInput
              style={inputStyle}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="e.g. Sri Murugan Stores"
              placeholderTextColor={colors.muted}
            />

            <Text style={[styles.label, { color: colors.text }]}>Customer Type</Text>
            <View style={styles.chipRow}>
              {(['RETAIL', 'WHOLESALE'] as const).map((t) => {
                const active = customerType === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => setCustomerType(t)}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.primaryFg : colors.text }}>
                      {t}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.text }]}>Phone Number</Text>
            <TextInput
              style={inputStyle}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+91 98765 43210"
              placeholderTextColor={colors.muted}
            />

            <Text style={[styles.label, { color: colors.text }]}>Email</Text>
            <TextInput
              style={inputStyle}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="billing@customer.com"
              placeholderTextColor={colors.muted}
            />

            <Text style={[styles.label, { color: colors.text }]}>GSTIN (Optional)</Text>
            <TextInput
              style={inputStyle}
              value={gstin}
              onChangeText={setGstin}
              autoCapitalize="characters"
              placeholder="33AAAAA0000A1Z5"
              placeholderTextColor={colors.muted}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text }]}>Pincode (Auto-fill)</Text>
                <TextInput
                  style={inputStyle}
                  value={pincode}
                  onChangeText={handlePincodeChange}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="600001"
                  placeholderTextColor={colors.muted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text }]}>City</Text>
                <TextInput
                  style={inputStyle}
                  value={city}
                  onChangeText={setCity}
                  placeholder="Chennai"
                  placeholderTextColor={colors.muted}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.text }]}>State</Text>
            <TextInput
              style={inputStyle}
              value={state}
              onChangeText={setState}
              placeholder="Tamil Nadu"
              placeholderTextColor={colors.muted}
            />

            <Text style={[styles.label, { color: colors.text }]}>Billing Address</Text>
            <TextInput
              style={inputStyle}
              value={address}
              onChangeText={setAddress}
              placeholder="Street, Area"
              placeholderTextColor={colors.muted}
            />

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.primaryFg} />
              ) : (
                <Text style={{ color: colors.primaryFg, fontSize: 15, fontWeight: '700' }}>
                  {editingCustomer ? 'Save Changes' : 'Save Customer'}
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

interface ProductFormModalProps {
  visible: boolean;
  currency?: string;
  editingProduct?: any | null;
  onClose: () => void;
  onSaved: (product: any) => void;
}

export function ProductFormModal({
  visible,
  currency = '₹',
  editingProduct,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const { colors } = useAppTheme();
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [measurementType, setMeasurementType] = useState<'QUANTITY' | 'WEIGHT' | 'VOLUME'>('QUANTITY');
  const [unitOfMeasure, setUnitOfMeasure] = useState('BOX');
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [taxRate, setTaxRate] = useState<number>(0);
  const [isTaxInclusive, setIsTaxInclusive] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingProduct) {
      setName(editingProduct.name || editingProduct.product_name || '');
      setSku(editingProduct.sku || '');
      setHsnSac(editingProduct.hsn_sac || editingProduct.hsn_code || '');
      setMeasurementType(
        editingProduct.measurement_type === 'WEIGHT' || editingProduct.measurement_type === 'VOLUME'
          ? editingProduct.measurement_type
          : 'QUANTITY'
      );
      setUnitOfMeasure(
        editingProduct.pricingProfile?.unit_label || editingProduct.unit_of_measure || 'BOX'
      );
      const rate =
        editingProduct.pricingProfile?.unit_rate ??
        editingProduct.selling_price ??
        editingProduct.unit_rate ??
        0;
      setPrice(String(rate));
      setTaxRate(Number(editingProduct.tax_rate || 0));
      setIsTaxInclusive(Boolean(editingProduct.is_tax_inclusive));
    } else {
      setName('');
      setSku('');
      setHsnSac('');
      setMeasurementType('QUANTITY');
      setUnitOfMeasure('BOX');
      setPrice('');
      setTaxRate(0);
      setIsTaxInclusive(false);
    }
  }, [visible, editingProduct]);

  const handleSave = async () => {
    if (name.trim().length < 2) {
      Alert.alert('Required', 'Product name must be at least 2 characters.');
      return;
    }
    const priceNum = Math.max(0, parseFloat(price) || 0);
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        sku: sku.trim() || undefined,
        hsnSac: hsnSac.trim() || undefined,
        measurementType,
        sellingPrice: priceNum,
        unitRate: priceNum,
        unitOfMeasure,
        taxRate,
        isTaxInclusive,
        pricingProfile: {
          sellingMode:
            measurementType === 'WEIGHT'
              ? 'PACK_AND_WEIGHT'
              : measurementType === 'VOLUME'
              ? 'EXPLICIT_SIZES'
              : 'UNIT_RATE',
          unitRate: priceNum,
          unitLabel: unitOfMeasure,
        },
      };
      const saved = editingProduct?.id
        ? await apiRequest(`/products/${editingProduct.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        : await apiRequest('/products', { method: 'POST', body: JSON.stringify(body) });
      onSaved(saved);
      onClose();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const selectedUnitMeta = PRODUCT_UNITS.find((u) => u.value === unitOfMeasure);
  const inputStyle = [
    styles.input,
    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
  ];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              {editingProduct ? 'Edit Product' : 'Add Product'}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1, padding: 16 }} contentContainerStyle={{ paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
            <Text style={[styles.label, { color: colors.text }]}>Product Name *</Text>
            <TextInput
              style={inputStyle}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Ragi Millet Cookies 250g"
              placeholderTextColor={colors.muted}
            />

            <DropdownButton
              label="Unit of Measure *"
              valueText={selectedUnitMeta?.label || unitOfMeasure}
              placeholder="Select unit (BOX, PCS, KG...)"
              onPress={() => setUnitPickerOpen(true)}
            />

            <Text style={[styles.label, { color: colors.text }]}>Measurement Type</Text>
            <View style={styles.chipRow}>
              {(['QUANTITY', 'WEIGHT', 'VOLUME'] as const).map((m) => {
                const active = measurementType === m;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => setMeasurementType(m)}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.primaryFg : colors.text }}>
                      {m}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text }]}>Selling Price ({currency})</Text>
                <TextInput
                  style={inputStyle}
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="numeric"
                  placeholder="0.00"
                  placeholderTextColor={colors.muted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text }]}>HSN / SAC</Text>
                <TextInput
                  style={inputStyle}
                  value={hsnSac}
                  onChangeText={setHsnSac}
                  placeholder="1905"
                  placeholderTextColor={colors.muted}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.text }]}>SKU Code (Optional)</Text>
            <TextInput
              style={inputStyle}
              value={sku}
              onChangeText={setSku}
              placeholder="e.g. RMC-250"
              placeholderTextColor={colors.muted}
            />

            <Text style={[styles.label, { color: colors.text }]}>GST Rate (%)</Text>
            <View style={styles.chipRow}>
              {GST_RATES.map((r) => {
                const active = taxRate === r;
                return (
                  <TouchableOpacity
                    key={r}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => setTaxRate(r)}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.primaryFg : colors.text }}>
                      {r}%
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 14,
                padding: 12,
                borderRadius: 12,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                  Tax Inclusive Price
                </Text>
                <Text style={{ fontSize: 11, color: colors.muted }}>
                  Toggle on if selling price already includes GST
                </Text>
              </View>
              <Switch
                value={isTaxInclusive}
                onValueChange={setIsTaxInclusive}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.primaryFg} />
              ) : (
                <Text style={{ color: colors.primaryFg, fontSize: 15, fontWeight: '700' }}>
                  {editingProduct ? 'Save Changes' : 'Save Product'}
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>

          <SearchablePickerModal
            visible={unitPickerOpen}
            title="Select Unit of Measure"
            searchPlaceholder="Search unit (BOX, KG, PCS...)"
            selectedValue={unitOfMeasure}
            options={PRODUCT_UNITS.map((u) => ({ value: u.value, label: u.label }))}
            onSelect={(opt) => {
              setUnitOfMeasure(opt.value);
              const meta = PRODUCT_UNITS.find((u) => u.value === opt.value);
              if (meta) setMeasurementType(meta.measurementType);
            }}
            onClose={() => setUnitPickerOpen(false)}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  saveBtn: {
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
  },
});
