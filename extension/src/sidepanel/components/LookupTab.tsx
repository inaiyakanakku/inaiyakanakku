import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Search } from 'lucide-react';
import { apiRequest, extractArray } from '../../shared/api';
import { ExtensionCompany } from '../../shared/storage';
import { formatMoney } from '../../shared/themes';

interface LookupTabProps {
  company: ExtensionCompany;
  contextQuery?: string | null;
  onConsumeContext?: () => void;
  onBillCustomer: (customer: any) => void;
  onBillProduct: (product: any) => void;
}

export function LookupTab({
  company,
  contextQuery,
  onConsumeContext,
  onBillCustomer,
  onBillProduct,
}: LookupTabProps) {
  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;
  const [mode, setMode] = useState<'customers' | 'products'>('customers');
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        apiRequest('/customers?limit=200').catch(() => []),
        apiRequest('/products?limit=200').catch(() => []),
      ]);
      setCustomers(extractArray(cRes));
      setProducts(extractArray(pRes));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [company.id, loadData]);

  useEffect(() => {
    if (contextQuery && contextQuery.trim()) {
      setQuery(contextQuery.trim());
      onConsumeContext?.();
    }
  }, [contextQuery, onConsumeContext]);

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.display_name, c.legal_name, c.phone, c.email, c.gstin, c.billing_city]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [customers, query]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name, p.sku, p.hsn_sac, p.category_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [products, query]);

  const copyValue = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="panel-scroll">
      <div className="card">
        <div className="row-2">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'customers' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setMode('customers')}
          >
            Customers ({customers.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'products' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setMode('products')}
          >
            Products ({products.length})
          </button>
        </div>

        <div style={{ position: 'relative' }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--muted)',
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder={
              mode === 'customers'
                ? 'Search customer name, phone, GSTIN…'
                : 'Search product name, SKU, HSN…'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="card item-sub">Loading {mode}…</div>
      ) : mode === 'customers' ? (
        filteredCustomers.length === 0 ? (
          <div className="card item-sub">No customers match "{query}".</div>
        ) : (
          filteredCustomers.slice(0, 40).map((c) => {
            const label = String(c.display_name || c.legal_name || c.name || 'Customer');
            const copyKey = `c-${c.id}`;
            const summaryText = [label, c.phone, c.gstin, c.billing_address]
              .filter(Boolean)
              .join(' · ');
            return (
              <div key={c.id} className="list-item">
                <div className="list-item-head">
                  <div>
                    <div className="item-title">{label}</div>
                    <div className="item-sub">
                      {[c.phone, c.gstin || 'No GSTIN', c.billing_city].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {Number(c.outstanding_balance || 0) > 0 && (
                    <span className="pill pill-danger">
                      Due {formatMoney(c.outstanding_balance, currency)}
                    </span>
                  )}
                </div>
                <div className="row-2">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => copyValue(copyKey, summaryText)}
                  >
                    {copiedId === copyKey ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId === copyKey ? 'Copied' : 'Copy Info'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => onBillCustomer(c)}
                  >
                    Bill Customer <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )
      ) : filteredProducts.length === 0 ? (
        <div className="card item-sub">No products match "{query}".</div>
      ) : (
        filteredProducts.slice(0, 40).map((p) => {
          const rate =
            p.pricing?.unitRate ?? p.pricing?.unit_rate ?? p.unit_rate ?? p.selling_price ?? 0;
          const copyKey = `p-${p.id}`;
          return (
            <div key={p.id} className="list-item">
              <div className="list-item-head">
                <div>
                  <div className="item-title">{p.name}</div>
                  <div className="item-sub">
                    {formatMoney(rate, currency)} · GST {p.tax_rate ?? 0}%
                    {p.hsn_sac ? ` · HSN ${p.hsn_sac}` : ''}
                  </div>
                </div>
                <span className="pill">
                  {p.sale_status === 'AVAILABLE' ? 'Active' : p.sale_status || 'Active'}
                </span>
              </div>
              <div className="row-2">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    copyValue(copyKey, `${p.name} - ${formatMoney(rate, currency)}`)
                  }
                >
                  {copiedId === copyKey ? <Check size={12} /> : <Copy size={12} />}
                  {copiedId === copyKey ? 'Copied' : 'Copy Rate'}
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => onBillProduct(p)}
                >
                  Add to Bill <ArrowRight size={12} />
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
