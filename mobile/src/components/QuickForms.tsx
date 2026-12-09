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
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react-native';
import { apiRequest, getStoredCompanyId } from '../api/client';
import { generateOfflineTempId, mutateWithOfflineQueue } from '../offline/syncEngine';
import { useAppTheme } from '../theme';

export const PRODUCT_UNITS = [
  { value: 'PCS', label: 'PCS (Pieces)', measurementType: 'QUANTITY' as const },
  { value: 'NOS', label: 'NOS (Numbers)', measurementType: 'QUANTITY' as const },
  { value: 'BOX', label: 'BOX (Box of items)', measurementType: 'QUANTITY' as const },
  { value: 'PAC', label: 'PAC (Packs / Pouches)', measurementType: 'QUANTITY' as const },
  { value: 'SET', label: 'SET (Sets)', measurementType: 'QUANTITY' as const },
  { value: 'DOZ', label: 'DOZ (Dozens)', measurementType: 'QUANTITY' as const },
  { value: 'PRS', label: 'PRS (Pairs)', measurementType: 'QUANTITY' as const },
  { value: 'BAG', label: 'BAG (Bags)', measurementType: 'QUANTITY' as const },
  { value: 'CTN', label: 'CTN (Cartons)', measurementType: 'QUANTITY' as const },
  { value: 'BND', label: 'BND (Bundles)', measurementType: 'QUANTITY' as const },
  { value: 'ROL', label: 'ROL (Rolls)', measurementType: 'QUANTITY' as const },
  { value: 'STR', label: 'STR (Strips)', measurementType: 'QUANTITY' as const },
  { value: 'TAB', label: 'TAB (Tablets)', measurementType: 'QUANTITY' as const },
  { value: 'UNT', label: 'UNT (Units)', measurementType: 'QUANTITY' as const },
  { value: 'KG', label: 'KG (Kilograms)', measurementType: 'WEIGHT' as const },
  { value: 'G', label: 'G (Grams)', measurementType: 'WEIGHT' as const },
  { value: 'MG', label: 'MG (Milligrams)', measurementType: 'WEIGHT' as const },
  { value: 'QTL', label: 'QTL (Quintal)', measurementType: 'WEIGHT' as const },
  { value: 'TON', label: 'TON (Metric Ton)', measurementType: 'WEIGHT' as const },
  { value: 'LTR', label: 'LTR (Litres)', measurementType: 'VOLUME' as const },
  { value: 'ML', label: 'ML (Millilitres)', measurementType: 'VOLUME' as const },
  { value: 'BTL', label: 'BTL (Bottles)', measurementType: 'VOLUME' as const },
  { value: 'CAN', label: 'CAN (Cans)', measurementType: 'VOLUME' as const },
  { value: 'JAR', label: 'JAR (Jars)', measurementType: 'VOLUME' as const },
  { value: 'TIN', label: 'TIN (Tins)', measurementType: 'VOLUME' as const },
  { value: 'MTR', label: 'MTR (Metres)', measurementType: 'QUANTITY' as const },
  { value: 'FT', label: 'FT (Feet)', measurementType: 'QUANTITY' as const },
  { value: 'SQF', label: 'SQF (Square Feet)', measurementType: 'QUANTITY' as const },
  { value: 'SQM', label: 'SQM (Square Metres)', measurementType: 'QUANTITY' as const },
  { value: 'HRS', label: 'HRS (Hours / Service)', measurementType: 'QUANTITY' as const },
];

export const GST_RATES = [0, 5, 12, 18, 28];

export const GST_RATE_OPTIONS = [
  { value: '0', rate: 0, label: '0% (Nil / Zero Rated)', subtitle: 'Without GST / Exempt goods' },
  { value: '5', rate: 5, label: '5% (CGST 2.5% + SGST 2.5%)', subtitle: 'Essential goods & food' },
  { value: '12', rate: 12, label: '12% Standard', subtitle: 'Standard GST slab' },
  { value: '18', rate: 18, label: '18% Products & Services', subtitle: 'Most products & services' },
  { value: '28', rate: 28, label: '28% Luxury', subtitle: 'Luxury / high-slab goods' },
];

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
  onManageInCatalog?: () => void;
  manageInCatalogLabel?: string;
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
  onManageInCatalog,
  manageInCatalogLabel = 'Open Catalog Page',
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
              <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>
                {emptyText}
              </Text>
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
              {onManageInCatalog && (
                <TouchableOpacity
                  onPress={onManageInCatalog}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                  }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.primary }}>
                    {manageInCatalogLabel}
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
  companyId?: string;
  editingCustomer?: any | null;
  onClose: () => void;
  onSaved: (customer: any) => void;
}

export function CustomerFormModal({
  visible,
  companyId,
  editingCustomer,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const { colors } = useAppTheme();
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [customerType, setCustomerType] = useState<'RETAIL' | 'WHOLESALE'>('RETAIL');
  const [defaultDiscountPercent, setDefaultDiscountPercent] = useState('0');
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
      setDefaultDiscountPercent(
        String(Number(editingCustomer.default_discount_percent ?? 0))
      );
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
      setDefaultDiscountPercent('0');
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
    const phoneDigits = phone.replace(/[^0-9]/g, '');
    if (phoneDigits.length < 7 || /^0+$/.test(phoneDigits)) {
      Alert.alert('Required', 'Please enter a valid customer phone number.');
      return;
    }
    const trimmedGstin = gstin.trim().toUpperCase();
    if (trimmedGstin && trimmedGstin.length !== 15) {
      Alert.alert('Invalid GSTIN', 'GSTIN must be exactly 15 characters when provided.');
      return;
    }
    const parsedDisc = Number(defaultDiscountPercent === '' ? 0 : defaultDiscountPercent);
    if (!Number.isFinite(parsedDisc) || parsedDisc < 0 || parsedDisc > 100) {
      Alert.alert('Invalid Discount', 'Default discount percentage must be between 0 and 100.');
      return;
    }
    const cleanDefaultDiscount = Math.round(parsedDisc * 100) / 100;
    setSaving(true);
    try {
      const body = {
        displayName: displayName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        customerType,
        defaultDiscountPercent: cleanDefaultDiscount,
        gstin: trimmedGstin || undefined,
        billingPincode: pincode.trim() || undefined,
        billingCity: city.trim() || undefined,
        billingState: state.trim() || undefined,
        billingAddress: address.trim() || undefined,
      };
      const cid = companyId || (await getStoredCompanyId()) || '';
      const isEdit = Boolean(editingCustomer?.id);
      const tempId = isEdit ? String(editingCustomer.id) : generateOfflineTempId('customer');
      const optimisticRecord = {
        id: tempId,
        display_name: body.displayName,
        legal_name: body.displayName,
        phone: body.phone,
        email: body.email || null,
        customer_type: body.customerType,
        default_discount_percent: cleanDefaultDiscount,
        gstin: body.gstin || null,
        billing_pincode: body.billingPincode || null,
        billing_city: body.billingCity || null,
        billing_state: body.billingState || null,
        billing_address: body.billingAddress || null,
      };
      const res = await mutateWithOfflineQueue({
        companyId: cid,
        entity: 'customer',
        op: isEdit ? 'UPDATE' : 'CREATE',
        label: `${isEdit ? 'Update' : 'Create'} customer · ${body.displayName}`,
        path: isEdit ? `/customers/${editingCustomer.id}` : '/customers',
        method: isEdit ? 'PATCH' : 'POST',
        body,
        tempId,
        optimisticRecord,
        cacheKeyToUpdate: 'customers',
      });
      if (res.queued) {
        Alert.alert(
          'Saved Offline',
          'Customer saved locally on this device and will sync automatically when online.'
        );
      }
      onSaved(res.data);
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

            <Text style={[styles.label, { color: colors.text }]}>Phone Number *</Text>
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

            <Text style={[styles.label, { color: colors.text }]}>Default Discount (%)</Text>
            <TextInput
              style={inputStyle}
              value={defaultDiscountPercent}
              onChangeText={setDefaultDiscountPercent}
              keyboardType="decimal-pad"
              placeholder="0"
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
  companyId?: string;
  currency?: string;
  editingProduct?: any | null;
  onClose: () => void;
  onSaved: (product: any) => void;
}

export function ProductFormModal({
  visible,
  companyId,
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
  const [gstPickerOpen, setGstPickerOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [taxRate, setTaxRate] = useState<number>(5);
  const [isTaxInclusive, setIsTaxInclusive] = useState(true);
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
      setPurchasePrice(
        editingProduct.purchase_price !== null && editingProduct.purchase_price !== undefined
          ? String(editingProduct.purchase_price)
          : ''
      );
      setTaxRate(Number(editingProduct.tax_rate || 0));
      setIsTaxInclusive(Boolean(editingProduct.is_tax_inclusive));
    } else {
      setName('');
      setSku('');
      setHsnSac('');
      setMeasurementType('QUANTITY');
      setUnitOfMeasure('BOX');
      setPrice('');
      setPurchasePrice('');
      setTaxRate(5);
      setIsTaxInclusive(true);
    }
  }, [visible, editingProduct]);

  const handleSave = async () => {
    if (name.trim().length < 2) {
      Alert.alert('Required', 'Product name must be at least 2 characters.');
      return;
    }
    const priceNum = parseFloat(price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      Alert.alert('Required', 'Selling price is required and must be greater than 0.');
      return;
    }
    const purchaseNum = parseFloat(purchasePrice);
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        sku: sku.trim() || undefined,
        hsnSac: hsnSac.trim() || undefined,
        measurementType,
        sellingPrice: priceNum,
        purchasePrice: Number.isFinite(purchaseNum) && purchaseNum >= 0 ? purchaseNum : undefined,
        unitRate: priceNum,
        unitOfMeasure,
        taxRate,
        isTaxInclusive: taxRate > 0 ? isTaxInclusive : false,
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
      const cid = companyId || (await getStoredCompanyId()) || '';
      const isEdit = Boolean(editingProduct?.id);
      const tempId = isEdit ? String(editingProduct.id) : generateOfflineTempId('product');
      const optimisticRecord = {
        id: tempId,
        name: body.name,
        product_name: body.name,
        sku: body.sku || null,
        hsn_sac: body.hsnSac || null,
        measurement_type: body.measurementType,
        selling_price: body.sellingPrice,
        purchase_price: body.purchasePrice ?? null,
        unit_rate: body.unitRate,
        unit_of_measure: body.unitOfMeasure,
        tax_rate: body.taxRate,
        is_tax_inclusive: body.isTaxInclusive,
        pricingProfile: {
          selling_mode: body.pricingProfile.sellingMode,
          unit_rate: body.unitRate,
          unit_label: body.unitOfMeasure,
        },
      };
      const res = await mutateWithOfflineQueue({
        companyId: cid,
        entity: 'product',
        op: isEdit ? 'UPDATE' : 'CREATE',
        label: `${isEdit ? 'Update' : 'Create'} product · ${body.name}`,
        path: isEdit ? `/products/${editingProduct.id}` : '/products',
        method: isEdit ? 'PATCH' : 'POST',
        body,
        tempId,
        optimisticRecord,
        cacheKeyToUpdate: 'products',
      });
      if (res.queued) {
        Alert.alert(
          'Saved Offline',
          'Product saved locally on this device and will sync automatically when online.'
        );
      }
      onSaved(res.data);
      onClose();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const selectedUnitMeta = PRODUCT_UNITS.find((u) => u.value === unitOfMeasure);
  const selectedGstMeta = GST_RATE_OPTIONS.find((g) => g.rate === taxRate);
  const parsedPrice = parseFloat(price);
  const hasValidPrice = Number.isFinite(parsedPrice) && parsedPrice > 0;
  const previewBase =
    hasValidPrice && taxRate > 0 && isTaxInclusive
      ? parsedPrice / (1 + taxRate / 100)
      : hasValidPrice
      ? parsedPrice
      : 0;
  const previewTax =
    hasValidPrice && taxRate > 0
      ? isTaxInclusive
        ? parsedPrice - previewBase
        : parsedPrice * (taxRate / 100)
      : 0;
  const previewTotal = previewBase + previewTax;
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
            <Text style={[styles.label, { color: colors.text }]}>Product / Item Name *</Text>
            <TextInput
              style={inputStyle}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Ragi Millet Cookies 250g"
              placeholderTextColor={colors.muted}
            />

            <DropdownButton
              label="Primary Unit (KG, BOX, PAC...) *"
              valueText={selectedUnitMeta?.label || unitOfMeasure}
              placeholder="Select unit (BOX, PAC, KG, PCS...)"
              onPress={() => setUnitPickerOpen(true)}
            />

            <Text style={[styles.label, { color: colors.text }]}>GST Applicability *</Text>
            <View style={styles.chipRow}>
              <TouchableOpacity
                style={[
                  styles.chip,
                  {
                    flex: 1,
                    alignItems: 'center',
                    backgroundColor: taxRate === 0 ? colors.primary : colors.card,
                    borderColor: taxRate === 0 ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => {
                  setTaxRate(0);
                  setIsTaxInclusive(false);
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: taxRate === 0 ? colors.primaryFg : colors.text }}>
                  Without GST (0%)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.chip,
                  {
                    flex: 1,
                    alignItems: 'center',
                    backgroundColor: taxRate > 0 ? colors.primary : colors.card,
                    borderColor: taxRate > 0 ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => {
                  if (taxRate === 0) {
                    setTaxRate(5);
                    setIsTaxInclusive(true);
                  }
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: taxRate > 0 ? colors.primaryFg : colors.text }}>
                  With GST ({taxRate > 0 ? `${taxRate}%` : '5%–28%'})
                </Text>
              </TouchableOpacity>
            </View>

            {taxRate > 0 && (
              <DropdownButton
                label="Tax % (GST) *"
                valueText={selectedGstMeta?.label || `${taxRate}% GST`}
                placeholder="Select GST slab (5%, 12%, 18%, 28%)"
                onPress={() => setGstPickerOpen(true)}
              />
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.label, { color: colors.text }]}>
                    Selling Price ({currency}) *
                  </Text>
                  {taxRate > 0 && (
                    <TouchableOpacity
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      onPress={() => setIsTaxInclusive((v) => !v)}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: colors.primary,
                          textDecorationLine: 'underline',
                          marginTop: 12,
                          marginBottom: 6,
                        }}
                      >
                        {isTaxInclusive ? 'Includes GST' : 'Excludes GST'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                <TextInput
                  style={inputStyle}
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="numeric"
                  placeholder="165.00"
                  placeholderTextColor={colors.muted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text }]}>Purchase Price ({currency})</Text>
                <TextInput
                  style={inputStyle}
                  value={purchasePrice}
                  onChangeText={setPurchasePrice}
                  keyboardType="numeric"
                  placeholder="120.00"
                  placeholderTextColor={colors.muted}
                />
              </View>
            </View>

            {hasValidPrice && taxRate > 0 && (
              <View
                style={{
                  marginTop: 10,
                  padding: 10,
                  borderRadius: 10,
                  backgroundColor: colors.primarySoft,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.primary }}>
                  Base: {currency}{previewBase.toFixed(2)} + GST ({taxRate}%): {currency}{previewTax.toFixed(2)} = Total: {currency}{previewTotal.toFixed(2)} / {unitOfMeasure}
                </Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text }]}>HSN / SAC Code</Text>
                <TextInput
                  style={inputStyle}
                  value={hsnSac}
                  onChangeText={setHsnSac}
                  placeholder="e.g. 1905"
                  placeholderTextColor={colors.muted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text }]}>Barcode / SKU</Text>
                <TextInput
                  style={inputStyle}
                  value={sku}
                  onChangeText={setSku}
                  placeholder="e.g. RMC-250"
                  placeholderTextColor={colors.muted}
                />
              </View>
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
                  {editingProduct ? 'Save Changes' : 'Save & Add Item'}
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>

          <SearchablePickerModal
            visible={unitPickerOpen}
            title="Select Primary Unit"
            searchPlaceholder="Search unit (BOX, PAC, KG, PCS, LTR...)"
            selectedValue={unitOfMeasure}
            options={PRODUCT_UNITS.map((u) => ({ value: u.value, label: u.label }))}
            onSelect={(opt) => {
              setUnitOfMeasure(opt.value);
              const meta = PRODUCT_UNITS.find((u) => u.value === opt.value);
              if (meta) setMeasurementType(meta.measurementType);
            }}
            onClose={() => setUnitPickerOpen(false)}
          />

          <SearchablePickerModal
            visible={gstPickerOpen}
            title="Select GST Rate (%)"
            searchPlaceholder="Search tax rate..."
            selectedValue={String(taxRate)}
            options={GST_RATE_OPTIONS.map((g) => ({
              value: g.value,
              label: g.label,
              subtitle: g.subtitle,
            }))}
            onSelect={(opt) => {
              const rate = Number(opt.value) || 0;
              setTaxRate(rate);
              if (rate === 0) setIsTaxInclusive(false);
            }}
            onClose={() => setGstPickerOpen(false)}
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
