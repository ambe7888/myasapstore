import React, { useMemo, useState } from 'react';
import { router } from '@inertiajs/react';
import {
  CheckCircle,
  Loader,
  Lock,
  Minus,
  Plus,
  User,
  Phone,
  MapPin,
  Mail,
  MessageCircle,
  Truck,
  ShieldCheck,
  Sparkles,
  Calendar,
} from 'lucide-react';
import { useCurrencyFormatter } from '@/hooks/use-store-currency';
import { getImageUrl } from '@/utils/image-helper';

interface Offer {
  label: string;
  sublabel?: string;
  qty: number;
  total: number;
  badge?: string;
  free_shipping?: boolean;
}

interface Props {
  settings: Record<string, any>;
  product: any;
  store: any;
  storeSettings: any;
  shippingMethods: any[];
  customer?: any;
  funnelId: number;
  buttonRadiusClass?: string;
  onSuccess?: (orderNumber: string) => void;
}

const inputBaseClass =
  'w-full h-11 pl-10 pr-3.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 outline-none transition-all focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10';

export default function FunnelInlineOrderForm({
  settings: s,
  product,
  store,
  storeSettings,
  shippingMethods,
  customer,
  funnelId,
  buttonRadiusClass = 'rounded-xl',
  onSuccess,
}: Props) {
  const formatAmount = useCurrencyFormatter();
  const color = s.button_color || '#16a34a';
  const unitPrice = Number(product.sale_price || product.price || 0);

  const offers: Offer[] = useMemo(
    () => (Array.isArray(s.offers) ? s.offers : []).filter((o: Offer) => Number(o.qty) > 0),
    [s.offers]
  );

  // Pre-select the "Populaire" offer when present, otherwise index 0 (YouCan conversion pattern)
  const defaultOfferIdx = useMemo(() => {
    const popularIdx = offers.findIndex((o) => o.badge && o.badge.trim().length > 0);
    return popularIdx >= 0 ? popularIdx : 0;
  }, [offers]);

  const [offerIndex, setOfferIndex] = useState(defaultOfferIdx);
  const [quantity, setQuantity] = useState(1);
  const [variant, setVariant] = useState<Record<string, string>>({});
  const [shippingId, setShippingId] = useState<string>(shippingMethods?.[0]?.id?.toString() || '');
  const [form, setForm] = useState({
    name: customer?.first_name || '',
    phone: customer?.phone || '',
    whatsapp: '',
    address: '',
    email: customer?.email || '',
    date: '',
    sameDay: true,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const setField = (key: string, value: any) => setForm((prev) => ({ ...prev, [key]: value }));

  const safeOfferIdx = offers[offerIndex] ? offerIndex : 0;
  const offer = offers.length > 0 ? offers[safeOfferIdx] : null;
  const qty = offer ? Number(offer.qty) : quantity;
  const standardTotal = unitPrice * qty;
  const subtotal = offer && Number(offer.total) > 0 ? Number(offer.total) : standardTotal;
  const bundleSavings = Math.max(0, standardTotal - subtotal);
  const shipping = shippingMethods.find((m) => m.id.toString() === shippingId);
  const rawShippingCost = Number(shipping?.cost || 0);
  const freeMinQty = Number(s.free_shipping_min_qty || 0);
  const hasFreeShipping =
    Boolean(offer?.free_shipping) || (freeMinQty > 0 && qty >= freeMinQty);
  const shippingCost = hasFreeShipping ? 0 : rawShippingCost;
  const total = subtotal + shippingCost;
  const variants: any[] = Array.isArray(product.variants) ? product.variants : [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Veuillez entrer votre nom complet.');
    if (!form.phone.trim()) return setError('Veuillez entrer votre numéro de téléphone.');
    if (!form.address.trim()) return setError('Veuillez indiquer votre ville / quartier.');
    for (const v of variants) {
      if (v?.name && Array.isArray(v.options) && v.options.length > 0 && !variant[v.name]) {
        return setError(`Veuillez choisir : ${v.name}`);
      }
    }

    setLoading(true);
    setError(null);

    const notes = [
      s.show_delivery_date
        ? form.sameDay
          ? "Livraison aujourd'hui"
          : form.date
            ? `Livraison souhaitée le ${form.date}`
            : ''
        : '',
    ]
      .filter(Boolean)
      .join(' — ');

    router.post(
      route('store.order.place', { storeSlug: store.slug }),
      {
        product_id: product.id,
        quantity: qty,
        variant: Object.keys(variant).length ? variant : null,
        shipping_id: shipping?.id,
        shipping_method_id: shipping?.id,
        payment_method: 'cod',
        first_name: form.name,
        last_name: '',
        email: form.email,
        phone: form.phone,
        whatsapp_number: form.whatsapp,
        address: form.address,
        city: shipping?.name || form.address,
        country: storeSettings?.country || '',
        notes,
        funnel_id: funnelId,
        offer_qty: offer ? Number(offer.qty) : null,
        offer_index: offer ? safeOfferIdx : null,
      } as any,
      {
        preserveState: true,
        preserveScroll: true,
        onSuccess: (page: any) => {
          const num = page.props?.flash?.order_number || 'OK';
          setDone(num);
          setLoading(false);
          onSuccess?.(num);
        },
        onError: (errors: any) => {
          setError((Object.values(errors)[0] as string) || 'Erreur lors de la validation de votre commande.');
          setLoading(false);
        },
      }
    );
  };

  if (done) {
    const cleanPhone = (store?.phone || '').replace(/[^\d]/g, '');
    const waText = encodeURIComponent(
      `Bonjour, je viens de passer commande (${done !== 'OK' && done !== 'SUCCESS' ? '#' + done + ' - ' : ''}${product.name} × ${qty}) au nom de ${form.name}.`
    );

    return (
      <div id="commander" style={{ backgroundColor: s.bg_color || '#f8fafc' }} className="py-10 px-4">
        <div className="max-w-lg mx-auto text-center bg-white rounded-2xl p-8 shadow-lg border border-emerald-100">
          <div
            className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center"
            style={{ backgroundColor: `${color}18` }}
          >
            <CheckCircle className="h-9 w-9" style={{ color }} />
          </div>
          <span
            className="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-3"
            style={{ backgroundColor: `${color}15`, color }}
          >
            Commande enregistrée
          </span>
          <h3 className="text-2xl font-extrabold text-slate-900 mb-2">Merci {form.name} !</h3>
          <p className="text-sm text-slate-600 leading-relaxed max-w-sm mx-auto">
            {s.success_message || 'Un conseiller va vous appeler très bientôt pour confirmer votre livraison.'}
          </p>

          <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-left text-xs space-y-2">
            {done !== 'OK' && done !== 'SUCCESS' && (
              <div className="flex justify-between">
                <span className="text-slate-500">N° de commande</span>
                <span className="font-mono font-bold text-slate-900">{done}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Article</span>
              <span className="font-semibold text-slate-800">{product.name} × {qty}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Adresse</span>
              <span className="font-semibold text-slate-800">{form.address}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm">
              <span className="font-bold text-slate-900">Montant à la livraison</span>
              <span className="font-extrabold" style={{ color }}>{formatAmount(total)}</span>
            </div>
          </div>

          {cleanPhone && (
            <a
              href={`https://wa.me/${cleanPhone}?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              Suivre sur WhatsApp
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div id="commander" style={{ backgroundColor: s.bg_color || '#f8fafc' }} className="py-10 px-4">
      <form
        onSubmit={submit}
        className="max-w-lg mx-auto bg-white rounded-2xl shadow-lg border border-slate-200/80 overflow-hidden"
      >
        {/* Top Accent Header (YouCan / Shopify COD Signature) */}
        <div
          className="px-5 py-4 border-b border-slate-100 text-center"
          style={{
            background: `linear-gradient(135deg, ${color}12 0%, #ffffff 70%)`,
          }}
        >
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider mb-2 bg-white border border-slate-200/80 shadow-xs text-slate-700">
            <Truck className="h-3.5 w-3.5" style={{ color }} />
            Paiement à la livraison
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {s.title || 'Commandez en 30 secondes'}
          </h2>
          {s.subtitle && (
            <p className="text-xs sm:text-sm text-slate-500 mt-1">{s.subtitle}</p>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Compact Product Mini-Summary */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-slate-200/80 shadow-xs">
            {product.cover_image && (
              <img
                src={getImageUrl(product.cover_image)}
                alt={product.name}
                className="w-12 h-12 rounded-lg object-cover border border-slate-100 flex-shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 truncate">{product.name}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-sm font-extrabold" style={{ color }}>
                  {formatAmount(unitPrice)}
                </span>
                {product.sale_price && Number(product.price) > Number(product.sale_price) && (
                  <span className="text-xs text-slate-400 line-through">
                    {formatAmount(product.price)}
                  </span>
                )}
              </div>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
              En stock
            </span>
          </div>

          {/* Step 1: Tiered Pack Offers (YouCan style) */}
          {offers.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  1. Choisissez votre offre
                </p>
                {freeMinQty > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <Truck className="h-3 w-3" />
                    Livraison gratuite dès {freeMinQty} achetés
                  </span>
                )}
              </div>
              <div className="space-y-2.5">
                {offers.map((o, i) => {
                  const fullPrice = unitPrice * Number(o.qty);
                  const offerPrice = Number(o.total) > 0 ? Number(o.total) : fullPrice;
                  const saved = Math.max(0, fullPrice - offerPrice);
                  const savedPct = fullPrice > 0 && saved > 0 ? Math.round((saved / fullPrice) * 100) : 0;
                  const offerFreeShip =
                    Boolean(o.free_shipping) || (freeMinQty > 0 && Number(o.qty) >= freeMinQty);
                  const active = i === safeOfferIdx;

                  return (
                    <button
                      type="button"
                      key={i}
                      onClick={() => setOfferIndex(i)}
                      className="relative w-full flex items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition-all cursor-pointer"
                      style={{
                        borderColor: active ? color : '#e2e8f0',
                        backgroundColor: active ? `${color}0D` : '#ffffff',
                        boxShadow: active ? `0 4px 14px -4px ${color}33` : 'none',
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors"
                          style={{ borderColor: active ? color : '#cbd5e1' }}
                        >
                          {active && (
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900">{o.label}</span>
                            {savedPct > 0 && (
                              <span
                                className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md text-white"
                                style={{ backgroundColor: color }}
                              >
                                -{savedPct}%
                              </span>
                            )}
                            {offerFreeShip && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Livraison gratuite
                              </span>
                            )}
                          </div>
                          {o.sublabel ? (
                            <p className="text-xs text-slate-500 mt-0.5">{o.sublabel}</p>
                          ) : Number(o.qty) > 1 && offerPrice > 0 ? (
                            <p className="text-xs text-slate-500 mt-0.5">
                              Soit {formatAmount(Math.round(offerPrice / Number(o.qty)))} / unité
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-extrabold text-sm sm:text-base text-slate-900 tabular-nums">
                          {formatAmount(offerPrice)}
                        </div>
                        {saved > 0 && (
                          <div className="text-[11px] text-slate-400 line-through tabular-nums">
                            {formatAmount(fullPrice)}
                          </div>
                        )}
                      </div>

                      {o.badge && (
                        <span
                          className="absolute -top-2.5 right-3 inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-white px-2.5 py-0.5 rounded-full shadow-xs"
                          style={{ backgroundColor: color }}
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          {o.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Product Variants */}
          {variants.map((v: any) =>
            Array.isArray(v?.options) && v.options.length > 0 ? (
              <div key={v.name} className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {v.name} <span className="text-rose-500">*</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {v.options.map((opt: string) => {
                    const selected = variant[v.name] === opt;
                    return (
                      <button
                        type="button"
                        key={opt}
                        onClick={() => setVariant((prev) => ({ ...prev, [v.name]: opt }))}
                        className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border-2 font-semibold transition-all cursor-pointer"
                        style={
                          selected
                            ? { borderColor: color, backgroundColor: `${color}14`, color: '#0f172a' }
                            : { borderColor: '#e2e8f0', backgroundColor: '#ffffff', color: '#475569' }
                        }
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null
          )}

          {/* Step 2: Customer Coordinates */}
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {offers.length > 0 ? '2. Vos coordonnées de livraison' : 'Vos coordonnées de livraison'}
            </p>

            <div className="relative">
              <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                className={inputBaseClass}
                placeholder="Nom complet *"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                required
              />
            </div>

            <div className="relative">
              <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                className={inputBaseClass}
                type="tel"
                placeholder="Numéro de téléphone *"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                required
              />
            </div>

            {s.show_whatsapp !== false && (
              <div className="relative">
                <MessageCircle className="h-4 w-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  className={inputBaseClass}
                  type="tel"
                  placeholder="Numéro WhatsApp (si différent)"
                  value={form.whatsapp}
                  onChange={(e) => setField('whatsapp', e.target.value)}
                />
              </div>
            )}

            {s.show_email && (
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  className={inputBaseClass}
                  type="email"
                  placeholder="Adresse e-mail"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                />
              </div>
            )}

            {shippingMethods.length > 0 && (
              <div className="relative">
                <Truck className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  className={`${inputBaseClass} appearance-none cursor-pointer`}
                  value={shippingId}
                  onChange={(e) => setShippingId(e.target.value)}
                >
                  {shippingMethods.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({Number(m.cost) === 0 ? 'Livraison gratuite' : formatAmount(m.cost)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="relative">
              <MapPin className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                className={inputBaseClass}
                placeholder="Ville, quartier & point de repère *"
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                required
              />
            </div>
          </div>

          {s.show_delivery_date && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Souhaitez-vous être livré aujourd'hui ?
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { v: true, l: "Aujourd'hui" },
                  { v: false, l: 'Choisir une date' },
                ].map((opt) => (
                  <button
                    key={opt.l}
                    type="button"
                    onClick={() => setField('sameDay', opt.v)}
                    className="h-10 rounded-xl border-2 text-xs sm:text-sm font-bold transition-all cursor-pointer"
                    style={
                      form.sameDay === opt.v
                        ? { borderColor: color, backgroundColor: `${color}12`, color: '#0f172a' }
                        : { borderColor: '#e2e8f0', color: '#475569' }
                    }
                  >
                    {opt.l}
                  </button>
                ))}
              </div>
              {!form.sameDay && (
                <div className="relative mt-2">
                  <Calendar className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    className={inputBaseClass}
                    type="date"
                    value={form.date}
                    onChange={(e) => setField('date', e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {offers.length === 0 && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5">
              <span className="text-sm font-semibold text-slate-700">Quantité</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center font-bold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(product.stock || 99, q + 1))}
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Order Total Recap */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm space-y-2">
            <div className="flex justify-between text-slate-600">
              <span>Sous-total ({qty} article{qty > 1 ? 's' : ''})</span>
              <span className="font-semibold text-slate-800 tabular-nums">{formatAmount(subtotal)}</span>
            </div>
            {bundleSavings > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Économie pack</span>
                <span className="tabular-nums">- {formatAmount(bundleSavings)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Livraison</span>
              {shippingCost === 0 ? (
                <span className="font-bold text-emerald-600">
                  {hasFreeShipping && rawShippingCost > 0 ? 'Gratuite (Offerte !)' : 'Gratuite'}
                </span>
              ) : (
                <span className="font-semibold text-slate-800 tabular-nums">{formatAmount(shippingCost)}</span>
              )}
            </div>
            <div className="border-t border-slate-200 pt-2.5 flex justify-between items-baseline">
              <span className="font-bold text-slate-900">Total à la livraison</span>
              <span className="text-lg font-extrabold tabular-nums" style={{ color }}>
                {formatAmount(total)}
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl border border-rose-200">
              {error}
            </div>
          )}

          {/* Primary High-Conversion Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className={`w-full h-14 ${buttonRadiusClass} text-white text-sm sm:text-base font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-lg transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-70 cursor-pointer`}
            style={{
              backgroundColor: color,
              boxShadow: `0 10px 24px -8px ${color}88`,
            }}
          >
            {loading && <Loader className="h-4 w-4 animate-spin" />}
            <span>
              {loading
                ? 'Validation en cours…'
                : `${s.button_text || 'CONFIRMER MA COMMANDE'} · ${formatAmount(total)}`}
            </span>
          </button>

          {/* Trust Reassurance Lines */}
          {Array.isArray(s.trust_lines) && s.trust_lines.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-1">
              {s.trust_lines.map((line: string, i: number) => (
                <span key={i} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  {i === 0 ? (
                    <Lock className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  )}
                  {line}
                </span>
              ))}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
