import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ShoppingBag, CheckCircle2, Truck, ShieldCheck, Loader2 } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { generateStoreUrl, generateApiUrl } from '@/utils/store-url-helper';
import { useCurrencyFormatter, useStoreCurrency } from '@/hooks/use-store-currency';
import { getProductCoverImage, getImageUrl } from '@/utils/image-helper';
import { isCustomInputFields } from '@/utils/helpers';
import { resolveThemeColor } from '@/utils/theme-colors';
import PerUnitVariantSelector from '@/components/store/PerUnitVariantSelector';
import axios from 'axios';

interface QuickCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any;
  selectedVariants?: Record<string, string>;
  store: any;
  initialQuantity?: number;
}

export default function QuickCheckoutModal({
  isOpen,
  onClose,
  product,
  selectedVariants: propSelectedVariants,
  store,
  initialQuantity = 1
}: QuickCheckoutModalProps) {
  const { addToCart } = useCart();
  const format = useCurrencyFormatter();
  const storeCurrency = useStoreCurrency();
  
  // Parse variants safely
  const productVariants = React.useMemo(() => {
    if (!product) return [];
    const raw = product.original_variants || product.raw_variants || product.product_variants || product.variants;
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch (error) {
        return [];
      }
    }
    return [];
  }, [product]);

  const hasVariants = productVariants && productVariants.length > 0;

  const variantImageFor = (variant: any, value: string): string | null => {
    const images = variant?.images && !Array.isArray(variant.images) ? variant.images : null;
    return images?.[value] || null;
  };

  // Parse custom fields safely
  const customFields = React.useMemo(() => {
    if (!product || !product.custom_fields) return [];
    const raw = product.custom_fields;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'object') {
      return Object.entries(raw).map(([key, value]) => ({ name: key, value }));
    }
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
      if (typeof parsed === 'object') {
        return Object.entries(parsed).map(([key, value]) => ({ name: key, value }));
      }
    } catch (e) {}
    return [];
  }, [product]);

  const [customFieldInputs, setCustomFieldInputs] = useState<Record<string, string>>({});

  // Selected variants state - re-init when product changes
  const [selectedVariants, setSelectedVariants] = useState<{ [key: string]: string }>({});
  const [perUnitVariants, setPerUnitVariants] = useState<Record<string, string>[]>([]);
  
  // Re-initialize selected variants when product/modal opens
  React.useEffect(() => {
    if (isOpen) {
      if (productVariants && productVariants.length > 0) {
        const initial: { [key: string]: string } = {};
        const preSelected = propSelectedVariants || (product?.variants && !Array.isArray(product.variants) && typeof product.variants === 'object' ? product.variants : null);
        const isMandatory = store?.require_variant_selection !== false;

        productVariants.forEach((v: any) => {
          if (preSelected && preSelected[v.name]) {
            initial[v.name] = preSelected[v.name];
          } else if (!isMandatory && v.values && v.values.length > 0) {
            initial[v.name] = v.values[0];
          } else {
            initial[v.name] = '';
          }
        });
        setSelectedVariants(initial);
      } else {
        setSelectedVariants({});
      }

      const initialInputs: Record<string, string> = {};
      customFields.forEach((field: any) => {
        const { isInput } = isCustomInputFields(field.value);
        if (isInput) {
          initialInputs[field.name] = '';
        }
      });
      setCustomFieldInputs(initialInputs);
    }
  }, [isOpen, product?.id, propSelectedVariants, productVariants, customFields, store?.require_variant_selection]);

  const [quantity, setQuantity] = useState(initialQuantity);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cod');

  // Shipping methods
  const [shippingMethods, setShippingMethods] = useState<any[]>([]);
  const [selectedShippingId, setSelectedShippingId] = useState<string>('');
  const [loadingShipping, setLoadingShipping] = useState(false);

  // Payment methods
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  // Fetch shipping and payment methods
  React.useEffect(() => {
    if (isOpen && store?.id) {
      setLoadingShipping(true);
      axios.get(generateApiUrl('store.shipping-methods', store))
        .then(response => {
          setShippingMethods(response.data);
          if (response.data.length > 0) {
            setSelectedShippingId(response.data[0].id.toString());
          }
          setLoadingShipping(false);
        })
        .catch(err => {
          console.error("Erreur de chargement des modes de livraison :", err);
          setLoadingShipping(false);
        });

      setLoadingPayments(true);
      axios.get(generateApiUrl('store.payment-methods', store))
        .then(response => {
          const methods = response.data || [];
          if (methods.length > 0) {
            setPaymentMethods(methods);
            setPaymentMethod(methods[0].id);
          } else {
            const fallback = [{ id: 'cod', name: '💵 Paiement à la livraison' }];
            setPaymentMethods(fallback);
            setPaymentMethod('cod');
          }
          setLoadingPayments(false);
        })
        .catch(err => {
          console.error("Erreur de chargement des modes de paiement :", err);
          const fallback = [{ id: 'cod', name: '💵 Paiement à la livraison' }];
          setPaymentMethods(fallback);
          setPaymentMethod('cod');
          setLoadingPayments(false);
        });
    }
  }, [isOpen, store?.id]);

  const selectedVariantImage: string | null =
    (productVariants as any[]).map((variant: any) => variantImageFor(variant, selectedVariants[variant.name])).find(Boolean) || null;

  const isPerUnitMode = hasVariants && quantity >= 2;

  if (!isOpen || !product) return null;

  const unitPrice = product.sale_price && product.sale_price < product.price ? product.sale_price : product.price;
  const selectedShipping = shippingMethods.find(m => m.id.toString() === selectedShippingId);
  const shippingCost = selectedShipping ? Number(selectedShipping.cost) : 0;
  const totalPrice = (unitPrice * quantity) + shippingCost;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) {
      setError('Veuillez entrer votre nom.');
      return;
    }
    if (!phone.trim()) {
      setError('Veuillez entrer votre numéro de téléphone.');
      return;
    }
    if (!selectedShippingId) {
      setError('Veuillez sélectionner une zone de livraison.');
      return;
    }
    if (!address.trim()) {
      setError('Veuillez entrer votre adresse de livraison.');
      return;
    }

    // Validate variants selection if mandatory
    if (store?.require_variant_selection !== false && hasVariants) {
      if (isPerUnitMode) {
        if (perUnitVariants.length !== quantity || !perUnitVariants.every(unit =>
          productVariants.every((variant: any) => unit[variant.name]))) {
          setError('Veuillez sélectionner les options pour chaque article.');
          return;
        }
      } else {
        for (const variant of productVariants) {
          if (!selectedVariants[variant.name]) {
            setError(`Veuillez sélectionner une option pour "${variant.name}".`);
            return;
          }
        }
      }
    }

    // Validate custom input fields
    for (const field of customFields) {
      const { isInput, isRequired } = isCustomInputFields(field.value);
      if (isInput && isRequired && !customFieldInputs[field.name]?.trim()) {
        setError(`Le champ "${field.name}" est obligatoire.`);
        return;
      }
    }

    const mergedVariants = {
      ...(hasVariants ? selectedVariants : {}),
      ...customFieldInputs
    };

    setLoading(true);
    setError(null);

    try {
      // Step 1: Ensure product is added to cart
      if (isPerUnitMode && perUnitVariants.length > 0) {
        for (const unitVariants of perUnitVariants) {
          const merged = { ...unitVariants, ...customFieldInputs };
          await addToCart(product, merged);
        }
      } else {
        await addToCart(product, mergedVariants, quantity);
      }

      // Step 2: Submit order to store.order.place endpoint
      const orderPayload = {
        store_id: store?.id,
        product_id: product.id,
        quantity: quantity,
        variants: mergedVariants,
        customer_first_name: firstName,
        customer_last_name: lastName || '',
        customer_email: email.trim() || `${phone.replace(/\D/g, '') || 'client'}@store.local`,
        customer_phone: phone,
        shipping_address: address,
        shipping_city: selectedShipping?.name || 'Livraison',
        billing_address: address,
        billing_city: selectedShipping?.name || 'Livraison',
        payment_method: paymentMethod,
        shipping_method_id: Number(selectedShippingId),
      };

      const orderUrl = generateApiUrl('store.order.place', store);
      const response = await axios.post(orderUrl, orderPayload, {
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          'Accept': 'application/json'
        }
      });

      if (response.data && response.data.success) {
        const orderNumber = response.data.order_number;
        window.location.href = generateStoreUrl('store.order-confirmation', store, { orderNumber });
      } else {
        setError(response.data?.message || 'Erreur lors de la validation de votre commande.');
        setLoading(false);
      }
    } catch (err: any) {
      console.error('Quick Order submit error:', err);
      const msg = err.response?.data?.message || 'Erreur lors du traitement de la commande. Veuillez réessayer.';
      setError(msg);
      setLoading(false);
    }
  };

  const modalJSX = (
    <div 
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 rounded-full">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">Commande Express</h3>
              <p className="text-xs text-slate-500">Achat rapide sans inscription</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Error Message */}
          {error && (
            <div className="p-3 text-xs font-medium text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300 rounded-xl border border-rose-200 dark:border-rose-900">
              {error}
            </div>
          )}

          {/* Product Summary Card */}
          <div className="flex gap-4 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 items-center">
            <img
              src={selectedVariantImage ? getImageUrl(selectedVariantImage) : getProductCoverImage(product, store)}
              alt={product.name}
              className="w-16 h-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
              onError={(e) => {
                const storeLogo = store?.logo || store?.logo_dark || store?.logo_light;
                (e.target as HTMLImageElement).src = storeLogo ? storeLogo : '/images/logos/logo-dark.png';
              }}
            />
            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-slate-900 dark:text-white text-sm truncate">{product.name}</h4>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-bold text-base" style={{ color: resolveThemeColor(store?.primary_color) || '#10b981' }}>
                  {format(unitPrice)}
                </span>
                {product.sale_price && product.sale_price < product.price && (
                  <span className="text-xs text-slate-400 line-through">
                    {format(product.price)}
                  </span>
                )}
              </div>
            </div>

            {/* Quantity Controls */}
            <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold"
              >
                -
              </button>
              <span className="px-3 text-xs font-bold text-slate-900 dark:text-white">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity(quantity + 1)}
                className="px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold"
              >
                +
              </button>
            </div>
          </div>

          {/* Order Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Per-unit Variant Selector */}
            {isPerUnitMode && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 mb-2">
                <PerUnitVariantSelector productName={product.name}
                  variants={productVariants}
                  quantity={quantity}
                  requireSelection={store?.require_variant_selection !== false}
                  onChange={setPerUnitVariants}
                />
              </div>
            )}

            {/* Variants Selectors (single mode) */}
            {hasVariants && !isPerUnitMode && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Sélectionner les options :</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {productVariants.map((variant: any) => {
                    const hasImages = variant.values.some((val: string) => variantImageFor(variant, val));
                    return (
                      <div key={variant.name} className={`flex flex-col gap-1 ${hasImages ? 'sm:col-span-2' : ''}`}>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {variant.name}
                        </label>
                        {hasImages ? (
                          <div className="flex flex-wrap gap-2">
                            {variant.values.map((val: string) => {
                              const image = variantImageFor(variant, val);
                              const active = selectedVariants[variant.name] === val;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() => setSelectedVariants(prev => ({ ...prev, [variant.name]: val }))}
                                  className="flex flex-col items-center gap-1 border-2 bg-white p-1 text-[11px] font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                  style={{
                                    borderRadius: store?.button_radius || '0.75rem',
                                    borderColor: active ? (resolveThemeColor(store?.primary_color) || '#0f172a') : '#e2e8f0',
                                  }}
                                >
                                  {image ? (
                                    <img src={getImageUrl(image)} alt={val} className="h-12 w-12 rounded-lg object-cover" />
                                  ) : (
                                    <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-slate-400 dark:bg-slate-800">
                                      {String(val).slice(0, 3)}
                                    </span>
                                  )}
                                  <span className="max-w-[4.5rem] truncate">{val}</span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <select
                            value={selectedVariants[variant.name] || ''}
                            onChange={(e) => setSelectedVariants(prev => ({ ...prev, [variant.name]: e.target.value }))}
                            className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                            style={{ borderRadius: store?.button_radius || '0.75rem' }}
                          >
                            {store?.require_variant_selection !== false && (
                              <option value="">{`-- Choisir ${variant.name} --`}</option>
                            )}
                            {variant.values.map((val: string) => (
                              <option key={val} value={val}>{val}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom Input Fields */}
            {customFields.some(f => isCustomInputFields(f.value).isInput) && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Informations requises :</span>
                <div className="space-y-3">
                  {customFields.map((field: any) => {
                    const { isInput, isRequired } = isCustomInputFields(field.value);
                    if (!isInput) return null;
                    return (
                      <div key={field.name} className="flex flex-col gap-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {field.name} {isRequired && <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="text"
                          value={customFieldInputs[field.name] || ''}
                          onChange={(e) => setCustomFieldInputs(prev => ({ ...prev, [field.name]: e.target.value }))}
                          placeholder={`Saisir ${field.name}...`}
                          className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none animate-none"
                          style={{ borderRadius: store?.button_radius || '0.75rem' }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nom complet <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Jean Dupont"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none animate-none"
                  style={{ borderRadius: store?.button_radius || '0.75rem' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Téléphone <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  placeholder="Ex: 06 12 34 56 78"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                  style={{ borderRadius: store?.button_radius || '0.75rem' }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  placeholder="Ex: jean.dupont@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                  style={{ borderRadius: store?.button_radius || '0.75rem' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Zone de livraison <span className="text-rose-500">*</span>
                </label>
                {loadingShipping ? (
                  <div className="text-xs text-slate-500 py-2">Chargement des zones...</div>
                ) : (
                  <select
                    required
                    value={selectedShippingId}
                    onChange={(e) => setSelectedShippingId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                    style={{ borderRadius: store?.button_radius || '0.75rem' }}
                  >
                    <option value="">Sélectionnez votre zone</option>
                    {shippingMethods.map((method) => (
                      <option key={method.id} value={method.id}>
                        {method.name} ({method.cost === 0 ? 'Gratuit' : format(method.cost)})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Adresse précise (Rue, Quartier, Bâtiment...) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Rue 12, Lot 4, à côté de la pharmacie"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                style={{ borderRadius: store?.button_radius || '0.75rem' }}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mode de paiement
              </label>
              {loadingPayments ? (
                <div className="text-xs text-slate-500 py-2">Chargement des modes de paiement...</div>
              ) : (
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                  style={{ borderRadius: store?.button_radius || '0.75rem' }}
                >
                  {paymentMethods.map((method) => (
                    <option key={method.id} value={method.id}>
                      {method.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Total & Guarantee */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex justify-between items-center mb-4">
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Total à payer :</span>
                <span className="text-xl font-black" style={{ color: resolveThemeColor(store?.primary_color) || '#10b981' }}>
                  {format(totalPrice)}
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-6 active:scale-[0.98] text-white font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg animate-none"
                style={{
                  backgroundColor: store?.button_color_buy_now || resolveThemeColor(store?.primary_color) || '#10b981',
                  borderRadius: store?.button_radius || '1rem',
                  color: store?.text_button_color || '#ffffff'
                }}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Validation de la commande...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Confirmer la commande</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Trust badges */}
          <div className="flex items-center justify-center gap-4 pt-2 text-[11px] text-slate-400">
            <span className="flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-emerald-500" /> Livraison sécurisée
            </span>
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Données protégées
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalJSX, document.body);
}
