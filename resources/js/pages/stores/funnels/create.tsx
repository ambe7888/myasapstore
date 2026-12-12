import React, { useRef, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { PageTemplate } from '@/components/page-template';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Rocket, Search, Package } from 'lucide-react';
import { getImageUrl } from '@/utils/image-helper';
import { useCurrencyFormatter } from '@/hooks/use-store-currency';

interface Product {
  id: number;
  name: string;
  cover_image: string;
  price: string | number;
  sale_price: string | number | null;
}

interface TemplateMeta {
  key: string;
  name: string;
  tag: string;
  style: string;
  description: string;
  accent: string;
  blocks_preview: string[];
}

interface Props {
  store: { id: number; name: string; slug?: string };
  products: Product[];
  templates?: TemplateMeta[];
}

const DEFAULT_TEMPLATES: TemplateMeta[] = [
  {
    key: 'youcan_cod',
    name: 'YouCan Express (COD)',
    tag: 'Recommandé COD',
    style: 'youcan',
    description: 'Conçu pour convertir sur mobile : fiche produit, packs 1/2/3 et formulaire rapide.',
    accent: '#16a34a',
    blocks_preview: ['Bandeau', 'Fiche produit', 'Urgence', 'Formulaire COD', 'Avis', 'FAQ'],
  },
  {
    key: 'shopify_brand',
    name: 'Shopify Marque Premium',
    tag: 'E-commerce DTC',
    style: 'shopify',
    description: 'Mise en page large façon boutique Shopify 2.0 : Hero split, chiffres clés et galerie.',
    accent: '#0f172a',
    blocks_preview: ['Hero Split', 'Chiffres clés', 'Image + Texte', 'Galerie', 'Garantie'],
  },
  {
    key: 'systeme_io',
    name: 'Systeme.io Page de Vente',
    tag: 'Haute Persuasion',
    style: 'systeme',
    description: 'Tunnel marketing long format : accroche forte, vidéo VSL, compteur et offre irrésistible.',
    accent: '#4f46e5',
    blocks_preview: ['Hero Centré', 'Vidéo VSL', 'Compteur', 'Comparatif', 'Tableau d\'offre'],
  },
  {
    key: 'blank',
    name: 'Page vierge',
    tag: 'Libre',
    style: 'blank',
    description: 'Démarrez avec une toile blanche et composez votre tunnel bloc par bloc.',
    accent: '#6366f1',
    blocks_preview: ['Composition libre'],
  },
];

/** Clean visual miniature schematic representing each platform style */
function TemplateWireframe({ style, accent }: { style: string; accent: string }) {
  if (style === 'youcan') {
    return (
      <div className="h-28 rounded-xl border border-slate-200/80 bg-white p-2.5 flex flex-col gap-1.5 overflow-hidden">
        <div className="h-2.5 rounded-full w-full" style={{ backgroundColor: accent }} />
        <div className="grid grid-cols-2 gap-2 flex-1">
          <div className="rounded-lg bg-emerald-50/70 border border-emerald-100" />
          <div className="flex flex-col justify-between py-0.5">
            <div className="space-y-1">
              <div className="h-2 w-4/5 rounded bg-slate-800" />
              <div className="h-2 w-1/2 rounded" style={{ backgroundColor: accent }} />
            </div>
            <div className="space-y-1">
              <div className="h-3 rounded border border-emerald-400 bg-emerald-50/60" />
              <div className="h-3.5 rounded-md w-full" style={{ backgroundColor: accent }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (style === 'shopify') {
    return (
      <div className="h-28 rounded-xl border border-slate-200/80 bg-white p-2.5 flex flex-col gap-1.5 overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="h-2 w-10 rounded bg-slate-900" />
          <div className="h-2 w-8 rounded bg-slate-900" />
        </div>
        <div className="h-11 rounded-lg bg-slate-900 p-2 flex items-center justify-between gap-2">
          <div className="space-y-1 flex-1">
            <div className="h-2 w-3/4 rounded bg-white" />
            <div className="h-1.5 w-1/2 rounded bg-white/40" />
          </div>
          <div className="w-8 h-8 rounded bg-white/15 shrink-0" />
        </div>
        <div className="grid grid-cols-3 gap-1.5 flex-1">
          <div className="rounded bg-slate-100" />
          <div className="rounded bg-slate-100" />
          <div className="rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (style === 'systeme') {
    return (
      <div className="h-28 rounded-xl border border-slate-200/80 bg-white p-2.5 flex flex-col items-center justify-between gap-1.5 overflow-hidden">
        <div className="h-2 w-2/3 rounded bg-slate-900" />
        <div className="w-3/4 h-12 rounded-lg bg-indigo-950 flex items-center justify-center">
          <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
            <div className="w-0 h-0 border-y-[3px] border-y-transparent border-l-[6px] border-l-white ml-0.5" />
          </div>
        </div>
        <div className="h-4 w-3/4 rounded-md" style={{ backgroundColor: accent }} />
      </div>
    );
  }

  return (
    <div className="h-28 rounded-xl border-2 border-dashed border-slate-200 bg-white flex items-center justify-center">
      <span className="text-[11px] font-semibold text-slate-400">Toile libre</span>
    </div>
  );
}

export default function FunnelCreate({ store, products, templates }: Props) {
  const { t } = useTranslation();
  const formatAmount = useCurrencyFormatter();
  const templateList = templates && templates.length > 0 ? templates : DEFAULT_TEMPLATES;

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [search, setSearch] = useState('');
  const detailsRef = useRef<HTMLDivElement>(null);

  const visibleProducts = products.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const { data, setData, post, processing, errors } = useForm({
    template: templateList[0]?.key || 'youcan_cod',
    name: '',
    product_id: '',
    slug: '',
  });

  const handleProductSelect = (product: Product) => {
    setSelectedProduct(product);
    setData((prev) => ({
      ...prev,
      product_id: String(product.id),
      name: prev.name || `Tunnel - ${product.name}`,
    }));
    setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    post(route('stores.funnels.store', store.id));
  };

  const pageActions = [
    {
      label: t('Retour'),
      icon: <ArrowLeft className="h-4 w-4" />,
      variant: 'outline' as const,
      onClick: () => router.visit(route('stores.funnels.index', store.id)),
    },
  ];

  const storeSlugPreview = store.slug || store.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <PageTemplate
      title={t('Créer un tunnel de vente')}
      description={t('Sélectionnez un modèle, associez votre produit et personnalisez votre page.')}
      url={route('stores.funnels.create', store.id)}
      breadcrumbs={[
        { title: t('Tableau de bord'), href: route('dashboard') },
        { title: store.name, href: route('stores.index') },
        { title: t('Tunnels de vente'), href: route('stores.funnels.index', store.id) },
        { title: t('Nouveau') },
      ]}
      actions={pageActions}
      noPadding
    >
      <form onSubmit={handleSubmit} className="max-w-5xl mx-auto space-y-6 pb-8">
        {/* Step 1: Choose Conversion Template */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Étape 1</p>
            <h2 className="text-base font-extrabold text-slate-900 mt-0.5">Choisissez un modèle de tunnel</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chaque modèle pré-remplit automatiquement vos sections avec le prix et les photos de votre produit.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {templateList.map((tpl) => {
              const selected = data.template === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => setData('template', tpl.key)}
                  className={`relative text-left rounded-2xl border-2 p-3.5 transition-all flex flex-col justify-between gap-3 cursor-pointer bg-white ${
                    selected
                      ? 'border-indigo-600 shadow-md ring-2 ring-indigo-100'
                      : 'border-slate-200/80 hover:border-indigo-300 hover:shadow-xs'
                  }`}
                >
                  <div className="space-y-3">
                    <TemplateWireframe style={tpl.style} accent={tpl.accent} />

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full text-white"
                          style={{ backgroundColor: tpl.accent }}
                        >
                          {tpl.tag}
                        </span>
                        {selected && (
                          <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-sm text-slate-900 pt-0.5">{tpl.name}</p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">{tpl.description}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                    {tpl.blocks_preview.slice(0, 4).map((b) => (
                      <span
                        key={b}
                        className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200/60"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Choose Product */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Étape 2</p>
              <h2 className="text-base font-extrabold text-slate-900 mt-0.5">Sélectionnez le produit vedette</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Les commandes passées via ce tunnel seront automatiquement liées à ce produit.
              </p>
            </div>
            {products.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  placeholder="Rechercher un produit..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-9 text-xs bg-white border-slate-200"
                />
              </div>
            )}
          </div>

          {products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Aucun produit actif trouvé. Créez ou activez d'abord un produit dans votre boutique.
            </div>
          ) : visibleProducts.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">Aucun produit trouvé.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[24rem] overflow-y-auto pr-1">
              {visibleProducts.map((product) => {
                const isSelected = selectedProduct?.id === product.id;
                const price = Number(product.price || 0);
                const sale = product.sale_price ? Number(product.sale_price) : null;
                const hasPromo = sale !== null && sale > 0 && sale < price;

                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleProductSelect(product)}
                    className={`relative text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer bg-white ${
                      isSelected
                        ? 'border-indigo-600 shadow-sm ring-2 ring-indigo-100'
                        : 'border-slate-200/80 hover:border-indigo-300'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute top-3.5 right-3.5 z-10 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                    {product.cover_image ? (
                      <img
                        src={getImageUrl(product.cover_image)}
                        alt={product.name}
                        className="w-full h-24 object-cover rounded-lg mb-2 border border-slate-100"
                      />
                    ) : (
                      <div className="w-full h-24 rounded-lg mb-2 bg-slate-50 flex items-center justify-center text-slate-300">
                        <Package className="h-7 w-7" />
                      </div>
                    )}
                    <p className="text-xs font-bold text-slate-900 truncate">{product.name}</p>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-xs font-extrabold text-indigo-600 tabular-nums">
                        {formatAmount(hasPromo ? sale! : price)}
                      </span>
                      {hasPromo && (
                        <span className="text-[10px] text-slate-400 line-through tabular-nums">
                          {formatAmount(price)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {errors.product_id && <p className="text-destructive text-xs font-medium">{errors.product_id}</p>}
        </section>

        {/* Step 3: Name & Slug */}
        <section
          ref={detailsRef}
          className="scroll-mt-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-4"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Étape 3</p>
            <h2 className="text-base font-extrabold text-slate-900 mt-0.5">Nom et adresse du tunnel</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-xs font-semibold text-slate-700">
                Nom interne <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="name"
                placeholder="Ex : Campagne Pub - Montre Luxe"
                value={data.name}
                onChange={(e) => setData('name', e.target.value)}
                className="h-10 text-sm bg-white"
              />
              {errors.name && <p className="text-destructive text-xs">{errors.name}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="slug" className="text-xs font-semibold text-slate-700">
                Lien public (optionnel)
              </Label>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden focus-within:ring-2 focus-within:ring-indigo-200 focus-within:border-indigo-400">
                <span className="text-xs text-slate-400 px-3 py-2 bg-slate-50/70 border-r border-slate-200 whitespace-nowrap font-mono">
                  /{storeSlugPreview}/funnel/
                </span>
                <input
                  id="slug"
                  placeholder="auto-genere"
                  value={data.slug}
                  onChange={(e) =>
                    setData('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))
                  }
                  className="flex-1 h-10 px-3 text-xs font-mono outline-none bg-white text-slate-900"
                />
              </div>
              {errors.slug && <p className="text-destructive text-xs">{errors.slug}</p>}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <Button
              type="submit"
              disabled={processing || !data.product_id}
              size="default"
              className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6"
            >
              <Rocket className="h-4 w-4" />
              {processing ? 'Création…' : 'Créer'}
            </Button>
          </div>
        </section>
      </form>
    </PageTemplate>
  );
}
