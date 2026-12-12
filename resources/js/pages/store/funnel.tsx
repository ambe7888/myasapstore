import React, { useEffect, useMemo, useState } from 'react';
import { Head } from '@inertiajs/react';
import FunnelBlockPreview from '@/components/funnel/FunnelBlockPreview';
import FunnelCheckoutPopup from '@/components/funnel/FunnelCheckoutPopup';
import { useCurrencyFormatter } from '@/hooks/use-store-currency';
import { getImageUrl } from '@/utils/image-helper';
import { ArrowRight, CheckCircle2, Lock, MessageCircle, ShieldCheck, X } from 'lucide-react';

interface Props {
  funnel: {
    id: number;
    name?: string;
    seo_title: string;
    seo_description: string;
    favicon: string;
    custom_css: string;
    settings: Record<string, any>;
    blocks: Array<{ id: number; type: string; settings: Record<string, any> }>;
  };
  product: {
    id: number;
    name: string;
    description: string;
    price: number;
    sale_price: number | null;
    cover_image: string;
    images: string;
    variants: any[];
    stock: number;
    average_rating?: number;
    reviews_count?: number;
    reviews?: any[];
  };
  store: {
    id: number;
    name: string;
    slug: string;
    phone?: string;
    logo: string;
    primary_color: string;
  };
  storeSettings: any;
  currencies: any[];
  shippingMethods: any[];
  isLoggedIn: boolean;
  customer: any;
}

const FONT_FAMILIES: Record<string, { css: string; bunnySlug?: string }> = {
  Inter: { css: "'Inter', ui-sans-serif, system-ui, sans-serif", bunnySlug: 'inter:400,500,600,700,800' },
  'Plus Jakarta Sans': {
    css: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif",
    bunnySlug: 'plus-jakarta-sans:400,500,600,700,800',
  },
  Outfit: { css: "'Outfit', ui-sans-serif, system-ui, sans-serif", bunnySlug: 'outfit:400,500,600,700,800' },
  Poppins: { css: "'Poppins', ui-sans-serif, system-ui, sans-serif", bunnySlug: 'poppins:400,500,600,700,800' },
  'Playfair Display': {
    css: "'Playfair Display', Georgia, serif",
    bunnySlug: 'playfair-display:500,600,700,800',
  },
};

const DEFAULT_RECENT_BUYERS = [
  { name: 'Aminata K.', city: 'Abidjan', mins: 3 },
  { name: 'Moussa D.', city: 'Dakar', mins: 6 },
  { name: 'Fatou S.', city: 'Douala', mins: 9 },
  { name: 'Youssef B.', city: 'Casablanca', mins: 12 },
  { name: 'Kofi A.', city: 'Lomé', mins: 15 },
];

export default function FunnelPage({
  funnel,
  product,
  store,
  storeSettings,
  currencies,
  shippingMethods,
  isLoggedIn,
  customer,
}: Props) {
  const formatAmount = useCurrencyFormatter();
  const [showCheckout, setShowCheckout] = useState(false);
  const [showDesktopSticky, setShowDesktopSticky] = useState(false);
  const [proofDismissed, setProofDismissed] = useState(false);
  const [proofIndex, setProofIndex] = useState(-1);

  const settings = funnel.settings || {};
  const hasInlineForm = funnel.blocks.some((b) => b.type === 'order_form');
  const orderFormBlock = funnel.blocks.find((b) => b.type === 'order_form');

  const accentColor =
    settings.accent_color ||
    orderFormBlock?.settings?.button_color ||
    '#16a34a';
  const stickyCtaText =
    orderFormBlock?.settings?.button_text ||
    'COMMANDER MAINTENANT';
  const bgColor = settings.bg_color || '#ffffff';
  const maxWidth = settings.max_width || '860px';
  const fontChoice = FONT_FAMILIES[settings.font_family] || FONT_FAMILIES.Inter;
  const stickyBarEnabled = settings.sticky_bar !== false;
  const showHeader = !!settings.show_header;
  const showSocialProof = !!settings.social_proof_popup && !proofDismissed;
  const whatsappPhone = (settings.whatsapp_phone || store?.phone || '').replace(/[^\d]/g, '');
  const showWhatsappFloat = !!settings.whatsapp_float && whatsappPhone.length >= 6;

  const displayPrice =
    product.sale_price && product.sale_price > 0 && product.sale_price < product.price
      ? product.sale_price
      : product.price;
  const hasPromo = Boolean(product.sale_price && product.sale_price > 0 && product.sale_price < product.price);

  const recentBuyers = useMemo(() => {
    const raw = typeof settings.social_proof_entries === 'string' ? settings.social_proof_entries : '';
    const parsed = raw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, i) => {
        const [name, city] = line.split('-').map((p) => p.trim());
        return { name: name || 'Client', city: city || '', mins: 2 + i * 3 };
      });
    return parsed.length > 0 ? parsed : DEFAULT_RECENT_BUYERS;
  }, [settings.social_proof_entries]);

  // Track view
  useEffect(() => {
    fetch(route('store.funnel.track-view', { storeSlug: store.slug, funnelId: funnel.id }), {
      method: 'POST',
      headers: {
        'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
      },
    }).catch(() => {});
  }, [funnel.id, store.slug]);

  // Reveal desktop sticky conversion bar after scrolling past the hero
  useEffect(() => {
    if (!stickyBarEnabled) return;
    const onScroll = () => setShowDesktopSticky(window.scrollY > 360);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [stickyBarEnabled]);

  // Cycle YouCan/Shopify social proof popup gently
  useEffect(() => {
    if (!showSocialProof) return;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const startTimer = setTimeout(() => {
      setProofIndex(0);
      hideTimer = setTimeout(() => setProofIndex(-1), 6000);
    }, 6000);

    const interval = setInterval(() => {
      setProofIndex((prev) => {
        const next = (prev < 0 ? 0 : prev + 1) % recentBuyers.length;
        return next;
      });
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setProofIndex(-1), 6000);
    }, 20000);

    return () => {
      clearTimeout(startTimer);
      clearInterval(interval);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [showSocialProof, recentBuyers.length]);

  const handleCta = () => {
    fetch(route('store.funnel.track-click', { storeSlug: store.slug, funnelId: funnel.id }), {
      method: 'POST',
      headers: {
        'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
      },
    }).catch(() => {});

    const form = document.getElementById('commander');
    if (hasInlineForm && form) {
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setShowCheckout(true);
  };

  const handleOrderSuccess = () => {
    fetch(route('store.funnel.track-order', { storeSlug: store.slug, funnelId: funnel.id }), {
      method: 'POST',
      headers: {
        'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
      },
    }).catch(() => {});
  };

  const activeBuyer = proofIndex >= 0 ? recentBuyers[proofIndex % recentBuyers.length] : null;
  const waPrefill = encodeURIComponent(`Bonjour ${store.name}, je souhaite commander : ${product.name}`);

  return (
    <>
      <Head>
        <title>{funnel.seo_title || product.name}</title>
        {funnel.seo_description && <meta name="description" content={funnel.seo_description} />}
        {funnel.favicon && <link rel="icon" href={getImageUrl(funnel.favicon)} />}
        {fontChoice.bunnySlug && (
          <link
            rel="stylesheet"
            href={`https://fonts.bunny.net/css?family=${fontChoice.bunnySlug}&display=swap`}
          />
        )}
        {funnel.custom_css && <style>{funnel.custom_css}</style>}
      </Head>

      <div
        style={{
          backgroundColor: bgColor,
          fontFamily: fontChoice.css,
          minHeight: '100vh',
          paddingBottom: stickyBarEnabled ? '5.25rem' : 0,
        }}
        className="text-slate-900 antialiased"
      >
        {/* Optional Minimal Shopify-Style Sticky Store Header */}
        {showHeader && (
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs">
            <div
              style={{ maxWidth }}
              className="mx-auto px-4 h-14 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {store.logo ? (
                  <img
                    src={getImageUrl(store.logo)}
                    alt={store.name}
                    className="h-8 w-auto max-w-[120px] object-contain"
                  />
                ) : (
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-extrabold shrink-0"
                    style={{ backgroundColor: accentColor }}
                  >
                    {store.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <span className="font-extrabold text-sm text-slate-900 truncate">{store.name}</span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Paiement à la livraison
                </span>
                <button
                  type="button"
                  onClick={handleCta}
                  className="px-4 py-2 rounded-lg text-xs font-extrabold text-white shadow-xs transition-all hover:brightness-105 cursor-pointer"
                  style={{ backgroundColor: accentColor }}
                >
                  Commander
                </button>
              </div>
            </div>
          </header>
        )}

        {/* Funnel Page Body */}
        <main style={{ maxWidth, margin: '0 auto' }}>
          {funnel.blocks.map((block) => (
            <BlockWithCtaHandler
              key={block.id}
              block={block}
              product={product}
              store={store}
              pageSettings={settings}
              onCtaClick={handleCta}
              orderContext={{
                store,
                storeSettings,
                shippingMethods,
                customer,
                funnelId: funnel.id,
                onSuccess: handleOrderSuccess,
              }}
            />
          ))}
        </main>

        {/* Clean Minimal Trust Footer */}
        <footer style={{ maxWidth }} className="mx-auto px-4 py-8 text-center border-t border-slate-100 mt-4">
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500 mb-2">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              Commande sécurisée
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Service client réactif
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            © {new Date().getFullYear()} {store.name}. Tous droits réservés.
          </p>
        </footer>
      </div>

      {/* Live Social Proof Purchase Notification (YouCan / Shopify) */}
      {showSocialProof && activeBuyer && (
        <div className="fixed bottom-20 sm:bottom-24 left-3 sm:left-5 z-40 max-w-xs bg-white rounded-2xl border border-slate-200 shadow-xl p-3 flex items-center gap-3 animate-in slide-in-from-bottom-4 duration-300">
          {product.cover_image ? (
            <img
              src={getImageUrl(product.cover_image)}
              alt={product.name}
              className="w-11 h-11 rounded-xl object-cover shrink-0 border border-slate-100"
            />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            </div>
          )}
          <div className="min-w-0 flex-1 pr-4">
            <p className="text-xs font-bold text-slate-900 truncate">
              {activeBuyer.name}
              {activeBuyer.city ? ` · ${activeBuyer.city}` : ''}
            </p>
            <p className="text-[11px] text-slate-600 truncate">
              Vient de commander <span className="font-semibold">{product.name}</span>
            </p>
            <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">
              Il y a {activeBuyer.mins} min · Achat vérifié
            </p>
          </div>
          <button
            type="button"
            onClick={() => setProofDismissed(true)}
            className="absolute top-2 right-2 p-1 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Optional Floating WhatsApp Button */}
      {showWhatsappFloat && (
        <a
          href={`https://wa.me/${whatsappPhone}?text=${waPrefill}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Commander sur WhatsApp"
          className="fixed bottom-20 sm:bottom-24 right-4 z-40 w-12 h-12 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-xl flex items-center justify-center transition-transform hover:scale-105"
        >
          <MessageCircle className="h-6 w-6" />
        </a>
      )}

      {/* Smart Sticky Conversion Bar (Mobile always + Desktop after scroll) */}
      {stickyBarEnabled && (
        <div
          className={`fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg transition-transform duration-300 ${
            showDesktopSticky ? 'translate-y-0' : 'translate-y-0 sm:translate-y-full'
          }`}
        >
          <div style={{ maxWidth }} className="mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {product.cover_image && (
                <img
                  src={getImageUrl(product.cover_image)}
                  alt={product.name}
                  className="w-10 h-10 rounded-lg object-cover border border-slate-100 shrink-0 hidden xs:block sm:block"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-slate-900 truncate max-w-[140px] sm:max-w-xs">
                  {product.name}
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-extrabold tabular-nums" style={{ color: accentColor }}>
                    {formatAmount(displayPrice)}
                  </span>
                  {hasPromo && (
                    <span className="text-[11px] text-slate-400 line-through tabular-nums">
                      {formatAmount(product.price)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCta}
              className="flex-1 sm:flex-initial px-4 sm:px-6 h-11 rounded-xl text-white text-xs sm:text-sm font-extrabold tracking-wide flex items-center justify-center gap-1.5 shadow-md hover:brightness-105 transition-all cursor-pointer shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <span className="truncate">{stickyCtaText}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* Checkout Popup (fallback when funnel has no inline order form) */}
      {showCheckout && (
        <FunnelCheckoutPopup
          product={product}
          store={store}
          storeSettings={storeSettings}
          currencies={currencies}
          shippingMethods={shippingMethods}
          isLoggedIn={isLoggedIn}
          customer={customer}
          funnelId={funnel.id}
          onClose={() => setShowCheckout(false)}
          onSuccess={handleOrderSuccess}
        />
      )}
    </>
  );
}

// ─── Block wrapper that intercepts only real conversion CTA button clicks ────

function BlockWithCtaHandler({
  block,
  product,
  store,
  pageSettings,
  onCtaClick,
  orderContext,
}: {
  block: { type: string; settings: Record<string, any> };
  product: any;
  store: any;
  pageSettings: Record<string, any>;
  onCtaClick: () => void;
  orderContext: any;
}) {
  return (
    <div
      className="funnel-block-wrapper"
      onClick={(e) => {
        if (block.type === 'order_form') return;
        const target = e.target as HTMLElement;
        if (target.closest('[data-funnel-ignore-cta="true"]')) return;
        if (target.closest('a')) return;
        if (target.tagName === 'BUTTON' || target.closest('button')) {
          e.preventDefault();
          onCtaClick();
        }
      }}
    >
      <FunnelBlockPreview
        block={block as any}
        product={product}
        store={store}
        pageSettings={pageSettings}
        isMobile={false}
        orderContext={orderContext}
      />
    </div>
  );
}
