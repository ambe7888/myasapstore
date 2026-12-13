import React, { useEffect, useMemo, useState } from 'react';
import { getImageUrl } from '@/utils/image-helper';
import { useCurrencyFormatter } from '@/hooks/use-store-currency';
import FunnelInlineOrderForm from '@/components/funnel/FunnelInlineOrderForm';
import {
  Check,
  X,
  Star,
  Truck,
  Shield,
  ShieldCheck,
  Lock,
  RefreshCw,
  Award,
  Sparkles,
  Zap,
  Heart,
  Clock,
  Gift,
  Headphones,
  CreditCard,
  ChevronDown,
  MessageCircle,
  Play,
  Flame,
  BadgeCheck,
  ArrowRight,
  Package,
  User,
  Phone,
  MapPin,
} from 'lucide-react';

interface Block {
  type: string;
  settings: Record<string, any>;
  is_visible?: boolean;
}

interface Props {
  block: Block;
  product: any;
  store?: any;
  pageSettings?: Record<string, any>;
  isMobile?: boolean;
  /** Live storefront context; when absent (builder preview) the order form is rendered as a realistic non-submitting preview. */
  orderContext?: {
    store: any;
    storeSettings: any;
    shippingMethods: any[];
    customer?: any;
    funnelId: number;
    onSuccess?: (orderNumber: string) => void;
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pad = (n: number) => String(Math.max(0, n)).padStart(2, '0');

const ICON_COMPONENTS: Record<string, React.FC<{ className?: string; style?: React.CSSProperties }>> = {
  check: Check,
  truck: Truck,
  shield: ShieldCheck,
  lock: Lock,
  'refresh-cw': RefreshCw,
  award: Award,
  sparkles: Sparkles,
  zap: Zap,
  heart: Heart,
  clock: Clock,
  star: Star,
  gift: Gift,
  headphones: Headphones,
  'credit-card': CreditCard,
  package: Package,
};

function renderIcon(name: string | undefined, className = 'w-5 h-5', style?: React.CSSProperties) {
  const Comp = (name && ICON_COMPONENTS[name]) || Check;
  return <Comp className={className} style={style} />;
}

function getButtonRadiusClass(radius?: string): string {
  switch (radius) {
    case 'sm':
      return 'rounded-md';
    case 'lg':
      return 'rounded-lg';
    case 'full':
      return 'rounded-full';
    case 'xl':
    default:
      return 'rounded-xl';
  }
}

/**
 * Strictly validate and convert YouTube / Vimeo URLs into safe embed URLs.
 * Blocks javascript:, data:, or arbitrary third-party iframe hosts.
 */
function getSafeVideoEmbedUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    // YouTube standard, shorts, embed, and youtu.be
    let ytId: string | null = null;
    if (host === 'youtu.be') {
      ytId = parsed.pathname.slice(1).split('/')[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        ytId = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/embed/')) {
        ytId = parsed.pathname.split('/')[2] || null;
      } else if (parsed.pathname.startsWith('/shorts/')) {
        ytId = parsed.pathname.split('/')[2] || null;
      }
    }

    if (ytId && /^[A-Za-z0-9_-]{6,20}$/.test(ytId)) {
      return `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`;
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
      if (match?.[1]) {
        return `https://player.vimeo.com/video/${match[1]}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Strictly allow safe link protocols (https, http, relative /, anchor #).
 */
function getSafeHref(url: string | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

/**
 * Collect deduplicated product image paths from cover_image + comma-separated images field.
 */
function getProductImages(product: any): string[] {
  const list: string[] = [];
  if (product?.cover_image && typeof product.cover_image === 'string') {
    list.push(product.cover_image.trim());
  }
  if (product?.images) {
    const rawArr = Array.isArray(product.images)
      ? product.images
      : typeof product.images === 'string'
        ? product.images.split(',')
        : [];
    rawArr.forEach((img: string) => {
      const clean = (img || '').trim();
      if (clean && !list.includes(clean)) list.push(clean);
    });
  }
  return list;
}

/**
 * Safe HTML-to-React renderer using DOMParser with strict tag allow-list.
 * Completely avoids dangerouslySetInnerHTML so arbitrary scripts or event handlers can never execute.
 */
const ALLOWED_HTML_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'p', 'strong', 'b', 'em', 'i', 'u',
  'ul', 'ol', 'li', 'br', 'blockquote', 'span', 'div',
]);

function renderSafeNode(node: ChildNode, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, i) => renderSafeNode(child, `${key}-${i}`));

  if (!ALLOWED_HTML_TAGS.has(tag)) {
    return <React.Fragment key={key}>{children}</React.Fragment>;
  }

  switch (tag) {
    case 'h1':
      return <h1 key={key} className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-3">{children}</h1>;
    case 'h2':
      return <h2 key={key} className="text-xl sm:text-2xl font-bold tracking-tight mb-2.5">{children}</h2>;
    case 'h3':
      return <h3 key={key} className="text-lg font-bold mb-2">{children}</h3>;
    case 'h4':
      return <h4 key={key} className="text-base font-semibold mb-1.5">{children}</h4>;
    case 'p':
      return <p key={key} className="mb-3 leading-relaxed">{children}</p>;
    case 'strong':
    case 'b':
      return <strong key={key} className="font-bold">{children}</strong>;
    case 'em':
    case 'i':
      return <em key={key} className="italic">{children}</em>;
    case 'u':
      return <u key={key} className="underline">{children}</u>;
    case 'ul':
      return <ul key={key} className="list-disc pl-5 mb-3 space-y-1.5">{children}</ul>;
    case 'ol':
      return <ol key={key} className="list-decimal pl-5 mb-3 space-y-1.5">{children}</ol>;
    case 'li':
      return <li key={key} className="leading-relaxed">{children}</li>;
    case 'blockquote':
      return (
        <blockquote key={key} className="border-l-4 border-slate-300 pl-4 italic opacity-85 my-3">
          {children}
        </blockquote>
      );
    case 'br':
      return <br key={key} />;
    default:
      return <div key={key}>{children}</div>;
  }
}

function SafeRichText({ html }: { html: string }) {
  const nodes = useMemo(() => {
    if (typeof window === 'undefined' || !html) return html;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      return Array.from(doc.body.childNodes).map((child, idx) => renderSafeNode(child, `n-${idx}`));
    } catch {
      return html.replace(/<[^>]*>/g, '');
    }
  }, [html]);

  return <>{nodes}</>;
}

// ─── Sub-components with local interactive state ──────────────────────────────

function Countdown({ s }: { s: Record<string, any> }) {
  const fixed = s.mode === 'fixed_date' && s.end_date;
  const durationMs = Math.max(1, Number(s.duration_hours) || 6) * 3600 * 1000;
  const storageKey = `funnel_cd_${durationMs}_${s.title || ''}`;

  const computeEnd = () => {
    if (fixed) return new Date(s.end_date).getTime();
    try {
      const saved = Number(localStorage.getItem(storageKey));
      if (saved && saved > Date.now()) return saved;
      const end = Date.now() + durationMs;
      localStorage.setItem(storageKey, String(end));
      return end;
    } catch {
      return Date.now() + durationMs;
    }
  };

  const [end, setEnd] = useState<number>(computeEnd);
  const [now, setNow] = useState<number>(Date.now());

  useEffect(() => {
    setEnd(computeEnd());
  }, [s.mode, s.end_date, s.duration_hours]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  let left = Math.max(0, end - now);
  if (left === 0 && !fixed) {
    const next = Date.now() + durationMs;
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      /* ignore */
    }
    setTimeout(() => setEnd(next), 0);
    left = durationMs;
  }

  const sec = Math.floor(left / 1000);
  const parts = [
    { v: Math.floor(sec / 86400), l: 'Jours' },
    { v: Math.floor((sec % 86400) / 3600), l: 'Heures' },
    { v: Math.floor((sec % 3600) / 60), l: 'Min' },
    { v: sec % 60, l: 'Sec' },
  ];
  const text = s.text_color || '#ffffff';
  const style = s.style || 'cards';

  if (style === 'banner') {
    return (
      <div
        style={{ backgroundColor: s.bg_color || '#0f172a', color: text }}
        className="px-4 py-3.5 flex flex-wrap items-center justify-center gap-3 text-center"
      >
        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold">
          <Clock className="h-4 w-4 shrink-0" />
          {s.title || 'Offre limitée — se termine dans :'}
        </span>
        <div className="inline-flex items-center gap-1.5 font-mono text-sm font-extrabold">
          {parts.map((p, i) => (
            <React.Fragment key={i}>
              <span className="px-2 py-1 rounded-md bg-white/15 tabular-nums">
                {pad(p.v)}
                <span className="text-[10px] font-normal opacity-80 ml-0.5">{p.l[0].toLowerCase()}</span>
              </span>
              {i < parts.length - 1 && <span className="opacity-60">:</span>}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: s.bg_color || '#0f172a' }}
      className="py-7 px-5 text-center"
    >
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-bold uppercase tracking-wider mb-3" style={{ color: text }}>
        <Flame className="h-3.5 w-3.5" style={{ color: s.accent_color || '#fbbf24' }} />
        {s.title || 'Offre promotionnelle — se termine dans :'}
      </div>
      <div className="flex items-center justify-center gap-2 sm:gap-3">
        {parts.map((p, i) => (
          <React.Fragment key={i}>
            <div className="text-center">
              <div
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center ${
                  style === 'minimal'
                    ? 'border border-white/25 bg-white/5'
                    : 'bg-white/15 backdrop-blur-xs shadow-inner border border-white/10'
                }`}
              >
                <span className="text-2xl sm:text-3xl font-extrabold tabular-nums" style={{ color: text }}>
                  {pad(p.v)}
                </span>
              </div>
              {s.show_labels !== false && (
                <p className="text-[10px] uppercase tracking-wider font-semibold mt-1.5 opacity-75" style={{ color: text }}>
                  {p.l}
                </p>
              )}
            </div>
            {i < parts.length - 1 && (
              <span className="text-xl font-bold opacity-50 -mt-5" style={{ color: text }}>
                :
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function Urgency({ s, product }: { s: Record<string, any>; product: any }) {
  const min = Number(s.visitors_min) || 14;
  const max = Math.max(min, Number(s.visitors_max) || 38);
  const [visitors, setVisitors] = useState(() => min + Math.floor(Math.random() * (max - min + 1)));

  useEffect(() => {
    const id = setInterval(() => {
      setVisitors((v) => Math.min(max, Math.max(min, v + (Math.random() > 0.5 ? 1 : -1))));
    }, 5500);
    return () => clearInterval(id);
  }, [min, max]);

  const stock = Number(s.fake_stock) > 0 ? Number(s.fake_stock) : Number(product?.stock) || 7;
  const accent = s.accent_color || '#dc2626';
  const pct = Math.min(95, Math.max(8, Number(s.stock_percent) || Math.min(85, stock * 4)));

  return (
    <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-4 px-4">
      <div
        className="max-w-xl mx-auto rounded-2xl border p-4 space-y-3 bg-white shadow-xs"
        style={{ borderColor: `${accent}30` }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {s.show_visitors !== false && (
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                  style={{ backgroundColor: accent }}
                />
                <span
                  className="relative inline-flex h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: accent }}
                />
              </span>
              <span>
                <strong className="tabular-nums">{visitors}</strong> personnes consultent cette offre
              </span>
            </div>
          )}

          {s.show_stock !== false && stock > 0 && (
            <span
              className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-full"
              style={{ backgroundColor: `${accent}14`, color: accent }}
            >
              <Flame className="h-3.5 w-3.5" />
              Plus que {stock} en stock
            </span>
          )}
        </div>

        {s.show_stock !== false && stock > 0 && (
          <div className="space-y-1.5">
            <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: `${accent}18` }}>
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${pct}%`, backgroundColor: accent }}
              />
            </div>
            <p className="text-xs font-medium text-slate-600">
              {(s.stock_text || 'Stock limité — Plus que {stock} exemplaires disponibles').replace(
                '{stock}',
                String(stock)
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function ProductShowcase({
  s,
  product,
  isMobile,
  btnRadius,
}: {
  s: Record<string, any>;
  product: any;
  isMobile?: boolean;
  btnRadius: string;
}) {
  const formatAmount = useCurrencyFormatter();
  const images = useMemo(() => getProductImages(product), [product]);
  const [activeImg, setActiveImg] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<Record<string, string>>({});

  const price = Number(product?.price || 0);
  const salePrice = product?.sale_price ? Number(product.sale_price) : null;
  const hasPromo = salePrice !== null && salePrice > 0 && price > salePrice;
  const discountPct = hasPromo ? Math.round(((price - salePrice!) / price) * 100) : 0;
  const ctaColor = s.cta_color || '#16a34a';
  const variants: any[] = Array.isArray(product?.variants) ? product.variants : [];
  const highlights: string[] = Array.isArray(s.highlights) ? s.highlights : [];
  const rating = product?.average_rating || 4.9;
  const reviewsCount = product?.reviews_count || 128;

  const currentImg = images[activeImg] || images[0];

  return (
    <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-8 sm:py-10 px-4 sm:px-6">
      <div
        className={`grid gap-6 sm:gap-8 items-start ${
          isMobile ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-12'
        }`}
      >
        {/* Left: Interactive Image Gallery */}
        <div
          className={`${isMobile ? '' : 'md:col-span-6'} ${
            !isMobile && s.layout === 'image-right' ? 'md:order-2' : ''
          }`}
        >
          <div className="relative rounded-2xl overflow-hidden border border-slate-100 bg-white shadow-sm aspect-square">
            {currentImg ? (
              <img
                src={getImageUrl(currentImg)}
                alt={product?.name || 'Produit'}
                className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-slate-50 text-slate-300">
                <Package className="h-16 w-16" />
              </div>
            )}
            {hasPromo && (
              <span
                className="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-extrabold text-white shadow-md"
                style={{ backgroundColor: '#ef4444' }}
              >
                -{discountPct}%
              </span>
            )}
          </div>

          {s.show_gallery !== false && images.length > 1 && (
            <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
              {images.slice(0, 6).map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-funnel-ignore-cta="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImg(idx);
                  }}
                  className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    activeImg === idx ? 'shadow-sm' : 'border-slate-200 opacity-70 hover:opacity-100'
                  }`}
                  style={activeImg === idx ? { borderColor: ctaColor } : undefined}
                >
                  <img src={getImageUrl(img)} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Buy Box */}
        <div
          className={`${isMobile ? '' : 'md:col-span-6'} space-y-4 ${
            !isMobile && s.layout === 'image-right' ? 'md:order-1' : ''
          }`}
        >
          {s.eyebrow && (
            <span
              className="inline-block text-[11px] font-extrabold uppercase tracking-widest px-2.5 py-1 rounded-full"
              style={{ backgroundColor: `${ctaColor}14`, color: ctaColor }}
            >
              {s.eyebrow}
            </span>
          )}

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
            {product?.name || 'Nom du produit'}
          </h1>

          {s.show_rating !== false && (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5 text-amber-400">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className="w-4 h-4 fill-amber-400" />
                ))}
              </div>
              <span className="text-xs font-bold text-slate-800">{rating}/5</span>
              <span className="text-xs text-slate-500">({reviewsCount} avis vérifiés)</span>
            </div>
          )}

          {s.show_price !== false && (
            <div className="flex items-baseline flex-wrap gap-2.5 pt-1">
              <span className="text-3xl font-extrabold tabular-nums" style={{ color: ctaColor }}>
                {formatAmount(hasPromo ? salePrice! : price)}
              </span>
              {hasPromo && (
                <>
                  <span className="text-base text-slate-400 line-through tabular-nums">
                    {formatAmount(price)}
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-600">
                    Économisez {formatAmount(price - salePrice!)}
                  </span>
                </>
              )}
            </div>
          )}

          {s.show_stock !== false && (
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              En stock · Expédition rapide 24h - 48h
            </div>
          )}

          {s.show_description !== false && product?.description && (
            <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
              {String(product.description).replace(/<[^>]*>/g, '')}
            </p>
          )}

          {highlights.length > 0 && (
            <ul className="space-y-2 pt-1">
              {highlights.map((h, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: `${ctaColor}18`, color: ctaColor }}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}

          {s.show_variants !== false && variants.length > 0 && (
            <div className="space-y-2.5 pt-1">
              {variants.map((v: any) =>
                Array.isArray(v?.options) && v.options.length > 0 ? (
                  <div key={v.name}>
                    <p className="text-xs font-bold text-slate-600 mb-1.5">{v.name}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {v.options.map((opt: string) => {
                        const active = selectedVariant[v.name] === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            data-funnel-ignore-cta="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedVariant((prev) => ({ ...prev, [v.name]: opt }));
                            }}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg border-2 transition-all cursor-pointer"
                            style={
                              active
                                ? { borderColor: ctaColor, backgroundColor: `${ctaColor}14`, color: '#0f172a' }
                                : { borderColor: '#e2e8f0', color: '#475569' }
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
            </div>
          )}

          <div className="pt-2 space-y-2">
            <button
              type="button"
              className={`w-full py-3.5 px-6 ${btnRadius} font-extrabold text-sm sm:text-base text-white flex items-center justify-center gap-2 shadow-lg transition-all hover:brightness-105 cursor-pointer`}
              style={{
                backgroundColor: ctaColor,
                boxShadow: `0 10px 24px -8px ${ctaColor}80`,
              }}
            >
              <span>{s.cta_text || 'Je commande maintenant'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[11px] text-center text-slate-500">
              Paiement à la livraison · Vérification à la réception
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function FaqAccordion({ s }: { s: Record<string, any> }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const items: any[] = Array.isArray(s.items) ? s.items : [];

  return (
    <div style={{ backgroundColor: s.bg_color || '#f8fafc' }} className="py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-6">
          {s.title && <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{s.title}</h2>}
          {s.subtitle && <p className="text-sm text-slate-500 mt-1">{s.subtitle}</p>}
        </div>
        <div className="space-y-2.5">
          {items.map((item, i) => {
            const isOpen = openIdx === i;
            return (
              <div
                key={i}
                className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden transition-all"
              >
                <button
                  type="button"
                  data-funnel-ignore-cta="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenIdx(isOpen ? null : i);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer hover:bg-slate-50/60 transition-colors"
                >
                  <span className="font-bold text-sm text-slate-900">{item.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-slate-900' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 pt-0 text-sm text-slate-600 leading-relaxed border-t border-slate-100/80">
                    <p className="pt-3">{item.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ImageGallery({
  s,
  product,
  isMobile,
}: {
  s: Record<string, any>;
  product: any;
  isMobile?: boolean;
}) {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const customImages: string[] = Array.isArray(s.images) ? s.images.filter(Boolean) : [];
  const productImages = getProductImages(product);
  const displayImages =
    s.use_product_images !== false && customImages.length === 0 ? productImages : customImages.length > 0 ? customImages : productImages;

  const cols = isMobile ? 2 : Math.min(4, Math.max(2, Number(s.columns) || 3));
  const colClass =
    cols === 2 ? 'grid-cols-2' : cols === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3';

  return (
    <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        {(s.title || s.subtitle) && (
          <div className="text-center mb-6">
            {s.title && <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{s.title}</h2>}
            {s.subtitle && <p className="text-sm text-slate-500 mt-1">{s.subtitle}</p>}
          </div>
        )}

        {displayImages.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
            Ajoutez des images dans le panneau de droite ou activez les photos du produit.
          </div>
        ) : (
          <div className={`grid ${colClass} gap-3`}>
            {displayImages.map((img, i) => {
              const url = getImageUrl(img);
              return (
                <button
                  key={i}
                  type="button"
                  data-funnel-ignore-cta="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxUrl(url);
                  }}
                  className="aspect-square rounded-2xl overflow-hidden border border-slate-100 shadow-xs group cursor-pointer bg-white"
                >
                  <img
                    src={url}
                    alt={`${product?.name || 'Galerie'} ${i + 1}`}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxUrl(null);
          }}
        >
          <button
            type="button"
            data-funnel-ignore-cta="true"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxUrl(null);
            }}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Aperçu"
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}

// ─── Main Preview Component ───────────────────────────────────────────────────

export default function FunnelBlockPreview({
  block,
  product,
  store,
  pageSettings,
  isMobile,
  orderContext,
}: Props) {
  const formatAmount = useCurrencyFormatter();
  const s = block.settings || {};
  const btnRadius = getButtonRadiusClass(pageSettings?.button_radius);

  switch (block.type) {
    // ── Announcement Bar ─────────────────────────────────────────────────────
    case 'announcement':
      return (
        <div
          style={{ backgroundColor: s.bg_color || '#0f172a', color: s.text_color || '#ffffff' }}
          className="px-4 py-2.5 text-center text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-center gap-2"
        >
          {s.badge && (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/20"
            >
              {s.badge}
            </span>
          )}
          <span>{s.text || 'Livraison rapide · Paiement à la livraison'}</span>
        </div>
      );

    // ── Hero Banner (Shopify / Systeme.io style) ─────────────────────────────
    case 'hero': {
      const isCentered = s.image_position === 'center';
      const heroImg = s.custom_image ? getImageUrl(s.custom_image) : product?.cover_image ? getImageUrl(product.cover_image) : '';
      const price = Number(product?.price || 0);
      const salePrice = product?.sale_price ? Number(product.sale_price) : null;
      const hasPromo = salePrice !== null && salePrice > 0 && price > salePrice;
      const ctaColor = s.cta_color || '#16a34a';
      const textColor = s.text_color || '#ffffff';
      const padClass =
        s.padding === 'small' ? 'py-8 px-5 sm:px-8' : s.padding === 'medium' ? 'py-12 px-5 sm:px-8' : 'py-14 sm:py-20 px-5 sm:px-10';

      return (
        <div style={{ backgroundColor: s.bg_color || '#0f172a' }} className={`relative overflow-hidden ${padClass}`}>
          {/* Subtle atmospheric highlight */}
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
            style={{ backgroundColor: ctaColor }}
          />

          <div
            className={`relative z-10 max-w-4xl mx-auto ${
              isCentered
                ? 'flex flex-col items-center text-center space-y-5'
                : `flex items-center gap-8 ${
                    isMobile
                      ? 'flex-col text-center'
                      : s.image_position === 'left'
                        ? 'flex-col md:flex-row-reverse'
                        : 'flex-col md:flex-row'
                  }`
            }`}
          >
            <div className={isCentered ? 'max-w-2xl space-y-4' : 'flex-1 space-y-4'}>
              <div className={`flex flex-wrap items-center gap-2 ${isCentered || isMobile ? 'justify-center' : ''}`}>
                {s.badge && (
                  <span
                    className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full text-white"
                    style={{ backgroundColor: ctaColor }}
                  >
                    {s.badge}
                  </span>
                )}
                {s.show_rating !== false && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10"
                    style={{ color: textColor }}
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {s.rating_text || `${product?.average_rating || 4.9}/5 · Clients vérifiés`}
                  </span>
                )}
              </div>

              <h1
                className={`${
                  isMobile ? 'text-2xl' : 'text-3xl sm:text-4xl'
                } font-extrabold tracking-tight leading-[1.12]`}
                style={{ color: textColor }}
              >
                {s.headline || product?.name || 'Votre titre accrocheur ici'}
              </h1>

              <p
                className="text-sm sm:text-base opacity-85 leading-relaxed"
                style={{ color: textColor }}
              >
                {s.subheadline || 'Commandez maintenant et recevez votre colis rapidement avec paiement à la livraison.'}
              </p>

              {s.show_price !== false && price > 0 && (
                <div className={`flex items-baseline gap-2.5 ${isCentered || isMobile ? 'justify-center' : ''}`}>
                  <span className="text-2xl font-extrabold tabular-nums" style={{ color: textColor }}>
                    {formatAmount(hasPromo ? salePrice! : price)}
                  </span>
                  {hasPromo && (
                    <span className="text-sm line-through opacity-60 tabular-nums" style={{ color: textColor }}>
                      {formatAmount(price)}
                    </span>
                  )}
                </div>
              )}

              <div className={`pt-1 space-y-2 ${isCentered || isMobile ? 'flex flex-col items-center' : ''}`}>
                <button
                  type="button"
                  className={`inline-flex items-center justify-center gap-2 px-7 py-3.5 ${btnRadius} font-extrabold text-sm sm:text-base shadow-lg transition-all hover:brightness-105 cursor-pointer`}
                  style={{
                    backgroundColor: ctaColor,
                    color: s.cta_text_color || '#ffffff',
                    boxShadow: `0 12px 26px -8px ${ctaColor}99`,
                  }}
                >
                  <span>{s.cta_text || 'Commander maintenant'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                {s.secondary_text && (
                  <p className="text-xs opacity-75" style={{ color: textColor }}>
                    {s.secondary_text}
                  </p>
                )}
              </div>
            </div>

            {s.show_image !== false && heroImg && (
              <div
                className={
                  isCentered
                    ? 'w-full max-w-md pt-2'
                    : isMobile
                      ? 'w-full max-w-xs'
                      : 'w-full md:w-[44%] shrink-0'
                }
              >
                <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-white/15 aspect-square bg-white">
                  <img
                    src={heroImg}
                    alt={product?.name || 'Produit'}
                    className="w-full h-full object-cover"
                  />
                  {hasPromo && (
                    <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-extrabold shadow-lg">
                      -{Math.round(((price - salePrice!) / price) * 100)}%
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    // ── Product Showcase (Shopify / YouCan Buy Box) ──────────────────────────
    case 'product_showcase':
      return (
        <ProductShowcase s={s} product={product} isMobile={isMobile} btnRadius={btnRadius} />
      );

    // ── Feature Split (NEW Shopify Image + Text Section) ─────────────────────
    case 'feature_split': {
      const splitImg = s.image ? getImageUrl(s.image) : product?.cover_image ? getImageUrl(product.cover_image) : '';
      const bullets: string[] = Array.isArray(s.bullets) ? s.bullets : [];
      const ctaColor = s.cta_color || '#0f172a';
      const imgRight = s.layout === 'image-right';

      return (
        <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-10 sm:py-14 px-5 sm:px-8">
          <div
            className={`max-w-4xl mx-auto grid gap-8 items-center ${
              isMobile ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            <div className={!isMobile && imgRight ? 'md:order-2' : ''}>
              <div className="rounded-2xl overflow-hidden border border-slate-100 shadow-md bg-white aspect-[4/3]">
                {splitImg ? (
                  <img src={splitImg} alt={s.title || ''} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-50 text-slate-300">
                    <Package className="h-14 w-14" />
                  </div>
                )}
              </div>
            </div>

            <div className={`space-y-4 ${!isMobile && imgRight ? 'md:order-1' : ''}`}>
              {s.badge && (
                <span
                  className="inline-block text-[11px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full"
                  style={{ backgroundColor: `${ctaColor}14`, color: ctaColor }}
                >
                  {s.badge}
                </span>
              )}
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                {s.title || 'Titre de votre section'}
              </h2>
              {s.description && (
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{s.description}</p>
              )}
              {bullets.length > 0 && (
                <ul className="space-y-2.5 pt-1">
                  {bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 font-medium">
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-white"
                        style={{ backgroundColor: ctaColor }}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
              {s.show_cta !== false && s.cta_text && (
                <div className="pt-2">
                  <button
                    type="button"
                    className={`inline-flex items-center gap-2 px-6 py-3 ${btnRadius} text-sm font-bold text-white shadow-sm hover:brightness-105 transition-all cursor-pointer`}
                    style={{ backgroundColor: ctaColor }}
                  >
                    <span>{s.cta_text}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // ── Comparison Table (NEW YouCan / Shopify "Us vs Others") ───────────────
    case 'comparison': {
      const accent = s.accent_color || '#16a34a';
      const rows: any[] = Array.isArray(s.rows) ? s.rows : [];

      return (
        <div style={{ backgroundColor: s.bg_color || '#f8fafc' }} className="py-10 sm:py-12 px-4 sm:px-6">
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-6">
              {s.title && <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{s.title}</h2>}
              {s.subtitle && <p className="text-sm text-slate-500 mt-1">{s.subtitle}</p>}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="grid grid-cols-12 items-center border-b border-slate-100 text-xs font-extrabold uppercase tracking-wider">
                <div className="col-span-6 px-4 py-3.5 text-slate-500">Critères</div>
                <div
                  className="col-span-3 px-2 py-3.5 text-center text-white truncate"
                  style={{ backgroundColor: accent }}
                >
                  {s.our_label || 'Notre produit'}
                </div>
                <div className="col-span-3 px-2 py-3.5 text-center text-slate-400 truncate">
                  {s.other_label || 'Autres'}
                </div>
              </div>

              {rows.map((row, i) => (
                <div
                  key={i}
                  className="grid grid-cols-12 items-center border-b last:border-b-0 border-slate-100 text-xs sm:text-sm"
                >
                  <div className="col-span-6 px-4 py-3.5 font-semibold text-slate-800">{row.feature}</div>
                  <div
                    className="col-span-3 py-3.5 flex justify-center"
                    style={{ backgroundColor: `${accent}0D` }}
                  >
                    {row.us !== false ? (
                      <span
                        className="w-6 h-6 rounded-full text-white flex items-center justify-center"
                        style={{ backgroundColor: accent }}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-rose-100 text-rose-500 flex items-center justify-center">
                        <X className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="col-span-3 py-3.5 flex justify-center">
                    {row.others ? (
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                        <X className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // ── Stats Bar (NEW Systeme.io / Shopify Social Proof Metrics) ────────────
    case 'stats_bar': {
      const items: any[] = Array.isArray(s.items) ? s.items : [];
      const textColor = s.text_color || '#ffffff';
      const accentColor = s.accent_color || '#34d399';

      return (
        <div style={{ backgroundColor: s.bg_color || '#0f172a' }} className="py-8 px-4 sm:px-6">
          <div
            className={`max-w-4xl mx-auto grid gap-4 ${
              isMobile ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {items.map((item, i) => (
              <div key={i} className="text-center px-2 py-2">
                <div
                  className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums"
                  style={{ color: accentColor }}
                >
                  {item.value}
                </div>
                <div className="text-xs sm:text-sm font-medium mt-1 opacity-85" style={{ color: textColor }}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // ── Image Gallery (NEW Shopify / YouCan Multi-Image Grid) ────────────────
    case 'image_gallery':
      return <ImageGallery s={s} product={product} isMobile={isMobile} />;

    // ── WhatsApp Direct CTA (NEW YouCan / WhatsClick) ────────────────────────
    case 'whatsapp_cta': {
      const phone = (s.phone || store?.phone || orderContext?.store?.phone || '').replace(/[^\d]/g, '');
      const msg = (s.prefill_message || 'Bonjour, je souhaite commander : {product}').replace(
        '{product}',
        product?.name || 'ce produit'
      );
      const waHref = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : '#commander';
      const accent = s.accent_color || '#16a34a';

      return (
        <div style={{ backgroundColor: s.bg_color || '#f0fdf4' }} className="py-8 px-4 sm:px-6">
          <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-emerald-200/80 shadow-sm p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div className="flex flex-col sm:flex-row items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
                style={{ backgroundColor: accent }}
              >
                <MessageCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  {s.title || 'Commandez directement sur WhatsApp'}
                </h3>
                {s.subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{s.subtitle}</p>}
              </div>
            </div>
            <a
              href={waHref}
              target={phone ? '_blank' : undefined}
              rel={phone ? 'noopener noreferrer' : undefined}
              data-funnel-ignore-cta="true"
              onClick={(e) => {
                if (!orderContext) e.preventDefault();
              }}
              className={`inline-flex items-center justify-center gap-2 px-5 py-3 ${btnRadius} text-white text-sm font-bold shrink-0 shadow-sm hover:brightness-105 transition-all`}
              style={{ backgroundColor: accent }}
            >
              <MessageCircle className="w-4 h-4" />
              {s.button_text || 'Commander sur WhatsApp'}
            </a>
          </div>
        </div>
      );
    }

    // ── Benefits / Features ──────────────────────────────────────────────────
    case 'benefits': {
      const items: any[] = Array.isArray(s.items) ? s.items : [];
      const accent = s.accent_color || '#16a34a';
      const isCards = (s.layout || 'cards') === 'cards';

      return (
        <div style={{ backgroundColor: s.bg_color || '#f8fafc' }} className="py-10 sm:py-12 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto">
            {(s.title || s.subtitle) && (
              <div className="text-center mb-7">
                {s.title && <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{s.title}</h2>}
                {s.subtitle && <p className="text-sm text-slate-500 mt-1">{s.subtitle}</p>}
              </div>
            )}

            {isCards ? (
              <div
                className={`grid gap-4 ${
                  isMobile ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                }`}
              >
                {items.map((item, i) => (
                  <div
                    key={i}
                    className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-sm space-y-2.5"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: `${accent}16`, color: accent }}
                    >
                      {renderIcon(item.icon, 'w-5 h-5')}
                    </div>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="max-w-2xl mx-auto space-y-3">
                {items.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3.5 bg-white rounded-xl p-4 border border-slate-200/70 shadow-xs"
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${accent}16`, color: accent }}
                    >
                      {renderIcon(item.icon, 'w-4 h-4')}
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-900">{item.title}</p>
                      <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ── Testimonials (Shopify / YouCan Verified Reviews) ─────────────────────
    case 'testimonials': {
      const productReviews: any[] = Array.isArray(product?.reviews) ? product.reviews : [];
      const items: any[] =
        s.use_product_reviews && productReviews.length > 0
          ? productReviews
          : Array.isArray(s.items)
            ? s.items
            : [];
      const avg =
        items.length > 0
          ? (items.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / items.length).toFixed(1)
          : '4.9';
      const isGrid = (s.layout || 'grid') === 'grid';

      return (
        <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-10 sm:py-12 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-7 space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/70">
                <div className="flex gap-0.5 text-amber-400">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="w-3.5 h-3.5 fill-amber-400" />
                  ))}
                </div>
                <span className="text-xs font-extrabold text-amber-800">{avg} / 5</span>
              </div>
              {s.title && <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{s.title}</h2>}
              {s.subtitle && <p className="text-sm text-slate-500">{s.subtitle}</p>}
            </div>

            <div
              className={`grid gap-4 ${
                isMobile || !isGrid ? 'grid-cols-1 max-w-xl mx-auto' : 'grid-cols-1 md:grid-cols-3'
              }`}
            >
              {items.map((item, i) => {
                const initials = (item.name || 'C')
                  .split(' ')
                  .map((w: string) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <div
                    key={i}
                    className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex gap-0.5 text-amber-400">
                          {[...Array(Math.min(5, Math.max(1, Number(item.rating) || 5)))].map((_, j) => (
                            <Star key={j} className="w-3.5 h-3.5 fill-amber-400" />
                          ))}
                        </div>
                        {item.verified !== false && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            <BadgeCheck className="w-3 h-3" />
                            Vérifié
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">« {item.text} »</p>
                    </div>

                    <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100">
                      <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                        {item.city && <p className="text-[11px] text-slate-400 truncate">{item.city}</p>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    // ── Countdown Timer ──────────────────────────────────────────────────────
    case 'countdown':
      return <Countdown s={s} />;

    // ── Urgency (Live Visitors + Depleting Stock Bar) ────────────────────────
    case 'urgency':
      return <Urgency s={s} product={product} />;

    // ── Inline COD Order Form ────────────────────────────────────────────────
    case 'order_form': {
      if (orderContext) {
        return (
          <FunnelInlineOrderForm
            settings={s}
            product={product}
            store={orderContext.store}
            storeSettings={orderContext.storeSettings}
            shippingMethods={orderContext.shippingMethods}
            customer={orderContext.customer}
            funnelId={orderContext.funnelId}
            buttonRadiusClass={btnRadius}
            onSuccess={orderContext.onSuccess}
          />
        );
      }

      // Realistic builder preview matching live FunnelInlineOrderForm
      const color = s.button_color || '#16a34a';
      const unitPrice = Number(product?.sale_price || product?.price || 0);
      const offers: any[] = Array.isArray(s.offers) ? s.offers : [];

      return (
        <div style={{ backgroundColor: s.bg_color || '#f8fafc' }} className="py-8 px-4">
          <div className="max-w-lg mx-auto bg-white rounded-2xl shadow-lg border border-slate-200/80 overflow-hidden">
            <div
              className="px-5 py-4 border-b border-slate-100 text-center"
              style={{ background: `linear-gradient(135deg, ${color}12 0%, #ffffff 70%)` }}
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider mb-1.5 bg-white border border-slate-200/80 text-slate-700">
                <Truck className="h-3.5 w-3.5" style={{ color }} />
                Paiement à la livraison
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">{s.title || 'Commandez en 30 secondes'}</h2>
              {s.subtitle && <p className="text-xs text-slate-500 mt-1">{s.subtitle}</p>}
            </div>

            <div className="p-5 space-y-4">
              {offers.length > 0 && (
                <div className="space-y-2">
                  {Number(s.free_shipping_min_qty) > 0 && (
                    <div className="flex justify-end">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        <Truck className="h-3 w-3" />
                        Livraison gratuite dès {s.free_shipping_min_qty} achetés
                      </span>
                    </div>
                  )}
                  {offers.map((o: any, i: number) => {
                    const firstBadged = offers.findIndex((x) => x.badge && x.badge.trim().length > 0);
                    const active = firstBadged >= 0 ? i === firstBadged : i === 0;
                    const full = unitPrice * (Number(o.qty) || 1);
                    const val = Number(o.total) > 0 ? Number(o.total) : full;
                    const freeShip =
                      Boolean(o.free_shipping) ||
                      (Number(s.free_shipping_min_qty) > 0 && Number(o.qty) >= Number(s.free_shipping_min_qty));
                    return (
                      <div
                        key={i}
                        className="relative flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left"
                        style={{
                          borderColor: active ? color : '#e2e8f0',
                          backgroundColor: active ? `${color}0D` : '#ffffff',
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-4 h-4 rounded-full border-2 flex items-center justify-center"
                            style={{ borderColor: active ? color : '#cbd5e1' }}
                          >
                            {active && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-bold text-slate-900">{o.label || `Offre ${i + 1}`}</p>
                              {freeShip && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Livraison gratuite
                                </span>
                              )}
                            </div>
                            {o.sublabel && <p className="text-[11px] text-slate-500">{o.sublabel}</p>}
                          </div>
                        </div>
                        <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {val > 0 ? formatAmount(val) : '—'}
                        </span>
                        {o.badge && (
                          <span
                            className="absolute -top-2.5 right-3 text-[10px] font-extrabold uppercase text-white px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: color }}
                          >
                            {o.badge}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="space-y-2.5">
                {[
                  { icon: User, label: 'Nom complet *' },
                  { icon: Phone, label: 'Numéro de téléphone *' },
                  ...(s.show_whatsapp !== false ? [{ icon: MessageCircle, label: 'Numéro WhatsApp' }] : []),
                  { icon: MapPin, label: 'Ville, quartier & point de repère *' },
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.label}
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 flex items-center gap-2.5 text-xs text-slate-400"
                    >
                      <Icon className="h-3.5 w-3.5 text-slate-400" />
                      <span>{f.label}</span>
                    </div>
                  );
                })}
              </div>

              <div
                className={`h-13 ${btnRadius} flex items-center justify-center text-white text-sm font-extrabold tracking-wide shadow-md`}
                style={{ backgroundColor: color }}
              >
                {s.button_text || 'CONFIRMER MA COMMANDE'}
              </div>

              {Array.isArray(s.trust_lines) && s.trust_lines.length > 0 && (
                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  {s.trust_lines.map((line: string, i: number) => (
                    <span key={i} className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Lock className="w-3 h-3 text-emerald-600" />
                      {line}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // ── Delivery & Payment Info ──────────────────────────────────────────────
    case 'delivery_info': {
      const methods = (s.payment_methods || '')
        .split('·')
        .map((m: string) => m.trim())
        .filter(Boolean);

      return (
        <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-10 px-4 sm:px-6">
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-6">
              {s.title && <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{s.title}</h2>}
              {s.subtitle && <p className="text-sm text-slate-500 mt-1">{s.subtitle}</p>}
            </div>

            <div className="rounded-2xl border border-slate-200/80 overflow-hidden bg-white shadow-sm text-sm">
              <div className="grid grid-cols-3 bg-slate-50 px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-200/70">
                <span>Zone</span>
                <span className="text-center">Délai estimé</span>
                <span className="text-right">Tarif</span>
              </div>
              {(s.rows || []).map((r: any, i: number) => {
                const isFree = /gratuit|offert|0/i.test(String(r.price || ''));
                return (
                  <div
                    key={i}
                    className="grid grid-cols-3 items-center px-4 py-3.5 border-t border-slate-100 first:border-t-0 text-slate-700"
                  >
                    <span className="font-semibold text-slate-900 flex items-center gap-2">
                      <Truck className="w-4 h-4 text-emerald-600 shrink-0 hidden sm:block" />
                      {r.zone}
                    </span>
                    <span className="text-center text-xs sm:text-sm text-slate-600">{r.delay}</span>
                    <span className="text-right">
                      {isFree ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                          {r.price}
                        </span>
                      ) : (
                        <span className="font-semibold text-slate-800">{r.price}</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            {methods.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {methods.map((m: string, i: number) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 shadow-xs"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                    {m}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ── Video (VSL — Safe YouTube & Vimeo Embed) ─────────────────────────────
    case 'video': {
      const embedUrl = getSafeVideoEmbedUrl(s.url);
      const textColor = s.text_color || (s.bg_color === '#ffffff' ? '#0f172a' : '#ffffff');

      return (
        <div style={{ backgroundColor: s.bg_color || '#0f172a' }} className="py-10 px-4 sm:px-6">
          <div className="max-w-3xl mx-auto space-y-5">
            {(s.title || s.subtitle) && (
              <div className="text-center space-y-1">
                {s.title && (
                  <h2 className="text-xl sm:text-2xl font-extrabold" style={{ color: textColor }}>
                    {s.title}
                  </h2>
                )}
                {s.subtitle && (
                  <p className="text-sm opacity-75" style={{ color: textColor }}>
                    {s.subtitle}
                  </p>
                )}
              </div>
            )}
            {embedUrl ? (
              <div className="aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10">
                <iframe
                  src={embedUrl}
                  title={s.title || 'Vidéo de présentation'}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="aspect-video rounded-2xl bg-slate-900 border border-white/10 flex flex-col items-center justify-center gap-3 text-slate-300">
                <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center">
                  <Play className="w-7 h-7 text-white ml-0.5" />
                </div>
                <p className="text-xs font-medium text-slate-400">
                  Collez un lien YouTube ou Vimeo dans les réglages
                </p>
              </div>
            )}
          </div>
        </div>
      );
    }

    // ── Text Block (XSS-Safe Parser) ─────────────────────────────────────────
    case 'text_block': {
      const padClass =
        s.padding === 'small' ? 'py-5 px-5' : s.padding === 'large' ? 'py-12 px-6 sm:px-10' : 'py-8 px-6';
      return (
        <div
          style={{
            backgroundColor: s.bg_color || '#ffffff',
            color: s.text_color || '#0f172a',
            textAlign: (s.text_align as any) || 'left',
          }}
          className={padClass}
        >
          <div className="max-w-3xl mx-auto text-sm sm:text-base">
            <SafeRichText html={s.content || '<h2>Votre titre ici</h2><p>Votre texte...</p>'} />
          </div>
        </div>
      );
    }

    // ── Image Block ──────────────────────────────────────────────────────────
    case 'image_block': {
      const safeLink = getSafeHref(s.link);
      const isContained = s.width !== 'full';
      const imgEl = s.image ? (
        <img
          src={getImageUrl(s.image)}
          alt={s.alt || ''}
          className={`w-full object-cover ${isContained && s.rounded !== false ? 'rounded-2xl shadow-sm' : ''}`}
        />
      ) : (
        <div className="h-44 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Package className="w-8 h-8 opacity-40" />
          <span className="text-xs">Sélectionnez une image dans le panneau de droite</span>
        </div>
      );

      return (
        <div
          style={{ backgroundColor: s.bg_color || '#ffffff' }}
          className={isContained ? 'py-6 px-4 sm:px-6' : ''}
        >
          <div className={isContained ? 'max-w-3xl mx-auto' : ''}>
            {safeLink && s.image ? (
              <a
                href={safeLink}
                target={safeLink.startsWith('http') ? '_blank' : undefined}
                rel={safeLink.startsWith('http') ? 'noopener noreferrer' : undefined}
                data-funnel-ignore-cta="true"
                onClick={(e) => {
                  if (!orderContext) e.preventDefault();
                }}
              >
                {imgEl}
              </a>
            ) : (
              imgEl
            )}
            {s.caption && <p className="text-xs text-center text-slate-500 mt-2.5">{s.caption}</p>}
          </div>
        </div>
      );
    }

    // ── FAQ Accordion (Real Interactive Collapsible) ─────────────────────────
    case 'faq':
      return <FaqAccordion s={s} />;

    // ── Trust Badges (Real Lucide Icons) ─────────────────────────────────────
    case 'trust_badges': {
      const accent = s.accent_color || '#0f172a';
      const items: any[] = Array.isArray(s.items) ? s.items : [];

      return (
        <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-7 px-4 sm:px-6 border-y border-slate-100">
          <div
            className={`max-w-4xl mx-auto grid gap-4 ${
              isMobile ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {items.map((item, i) => (
              <div
                key={i}
                className="flex flex-col items-center gap-2 text-center p-3 rounded-xl bg-white border border-slate-100 shadow-xs"
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${accent}12`, color: accent }}
                >
                  {renderIcon(item.icon, 'w-5 h-5')}
                </div>
                <span className="text-xs font-bold text-slate-800 leading-tight">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // ── Guarantee Seal (Systeme.io / Shopify Certificate Card) ───────────────
    case 'guarantee': {
      const borderCol = s.border_color || '#16a34a';
      const textCol = s.text_color || '#14532d';

      return (
        <div style={{ backgroundColor: '#ffffff' }} className="py-8 px-4 sm:px-6">
          <div
            className="max-w-2xl mx-auto rounded-2xl p-6 sm:p-7 border-2 shadow-sm flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left"
            style={{ backgroundColor: s.bg_color || '#f0fdf4', borderColor: `${borderCol}55` }}
          >
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-md"
              style={{ backgroundColor: borderCol }}
            >
              <ShieldCheck className="w-9 h-9" />
            </div>
            <div className="space-y-1.5 flex-1">
              {s.badge_text && (
                <span
                  className="inline-block text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full text-white"
                  style={{ backgroundColor: borderCol }}
                >
                  Garantie {s.badge_text}
                </span>
              )}
              <h3 className="font-extrabold text-lg" style={{ color: textCol }}>
                {s.title || 'Garantie Satisfait ou Remboursé'}
              </h3>
              <p className="text-sm opacity-90 leading-relaxed" style={{ color: textCol }}>
                {s.description}
              </p>
            </div>
          </div>
        </div>
      );
    }

    // ── Price / Offer Card (Systeme.io High-Converting Offer Box) ────────────
    case 'price_table': {
      const ctaColor = s.cta_color || '#16a34a';
      const origNum = parseFloat(String(s.original_price || '').replace(/[^\d.]/g, '')) || 0;
      const saleNum = parseFloat(String(s.sale_price || '').replace(/[^\d.]/g, '')) || 0;
      const saved = origNum > saleNum && saleNum > 0 ? Math.round(origNum - saleNum) : 0;
      const savedPct = origNum > 0 && saved > 0 ? Math.round((saved / origNum) * 100) : 0;
      const features: string[] = Array.isArray(s.features) ? s.features : [];

      return (
        <div style={{ backgroundColor: s.bg_color || '#ffffff' }} className="py-10 px-4 sm:px-6">
          <div
            className="max-w-md mx-auto rounded-2xl bg-white border-2 shadow-xl overflow-hidden text-center"
            style={{ borderColor: ctaColor }}
          >
            {s.label && (
              <div
                className="py-2 px-4 text-xs font-extrabold uppercase tracking-widest text-white"
                style={{ backgroundColor: ctaColor }}
              >
                {s.label}
              </div>
            )}
            <div className="p-6 sm:p-7 space-y-5">
              {s.title && <h3 className="text-xl font-extrabold text-slate-900">{s.title}</h3>}

              <div className="space-y-1">
                {s.original_price && (
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-lg text-slate-400 line-through tabular-nums">
                      {s.original_price} {s.currency_symbol}
                    </span>
                    {savedPct > 0 && (
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600">
                        -{savedPct}%
                      </span>
                    )}
                  </div>
                )}
                <div className="text-4xl font-extrabold text-slate-900 tabular-nums">
                  {s.sale_price || (product?.sale_price || product?.price ? formatAmount(product.sale_price || product.price) : '---')}{' '}
                  {s.sale_price && <span className="text-lg font-bold text-slate-600">{s.currency_symbol}</span>}
                </div>
                {saved > 0 && s.savings_text && (
                  <p className="text-xs font-bold text-emerald-700">
                    {s.savings_text.replace('{amount}', `${saved.toLocaleString()} ${s.currency_symbol || ''}`)}
                  </p>
                )}
              </div>

              {features.length > 0 && (
                <ul className="space-y-2.5 text-left border-t border-b border-slate-100 py-4">
                  {features.map((f, i) => (
                    <li key={i} className="flex items-center gap-2.5 text-sm text-slate-700 font-medium">
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-white"
                        style={{ backgroundColor: ctaColor }}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                className={`w-full py-3.5 px-6 ${btnRadius} font-extrabold text-base text-white shadow-lg flex items-center justify-center gap-2 hover:brightness-105 transition-all cursor-pointer`}
                style={{
                  backgroundColor: ctaColor,
                  boxShadow: `0 10px 24px -8px ${ctaColor}88`,
                }}
              >
                <span>{s.cta_text || "Profiter de l'offre"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    // ── CTA Button ───────────────────────────────────────────────────────────
    case 'cta_button': {
      const color = s.color || '#16a34a';
      return (
        <div
          style={{ backgroundColor: s.bg_color || '#ffffff' }}
          className={`${s.padding === 'large' ? 'py-10' : 'py-6'} px-5 text-center`}
        >
          <div className="max-w-lg mx-auto">
            <button
              type="button"
              className={`inline-flex items-center justify-center gap-2 font-extrabold tracking-wide shadow-lg transition-all hover:brightness-105 cursor-pointer ${btnRadius} ${
                s.size === 'large' ? 'text-base sm:text-lg py-4 px-10' : 'text-sm sm:text-base py-3 px-8'
              } ${s.width === 'full' ? 'w-full' : ''}`}
              style={{
                backgroundColor: color,
                color: s.text_color || '#ffffff',
                boxShadow: `0 12px 24px -8px ${color}80`,
              }}
            >
              <span>{s.text || 'Commander maintenant'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {s.subtext && <p className="text-xs text-slate-500 mt-2.5 font-medium">{s.subtext}</p>}
          </div>
        </div>
      );
    }

    // ── Spacer ───────────────────────────────────────────────────────────────
    case 'spacer':
      return <div style={{ height: `${s.height || 48}px`, backgroundColor: s.bg_color || '#ffffff' }} />;

    // ── Divider ──────────────────────────────────────────────────────────────
    case 'divider':
      return (
        <div
          style={{ backgroundColor: s.bg_color || '#ffffff' }}
          className={s.margin === 'medium' ? 'py-4 px-6' : 'py-2 px-6'}
        >
          <hr
            style={{
              borderColor: s.color || '#e2e8f0',
              borderWidth: `${s.thickness || 1}px`,
              borderStyle: s.style || 'solid',
            }}
          />
        </div>
      );

    default:
      return (
        <div className="p-6 bg-white border border-dashed border-slate-200 text-center text-sm text-slate-400">
          Bloc : {block.type}
        </div>
      );
  }
}
