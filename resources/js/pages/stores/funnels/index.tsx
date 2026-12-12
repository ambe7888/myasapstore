import React, { useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { PageTemplate } from '@/components/page-template';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/custom-toast';
import { getImageUrl } from '@/utils/image-helper';
import { useCurrencyFormatter } from '@/hooks/use-store-currency';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  TrendingUp,
  MousePointerClick,
  ShoppingBag,
  BarChart2,
  ExternalLink,
  Copy,
  CopyPlus,
  Search,
  Layers,
  Globe,
} from 'lucide-react';

interface Funnel {
  id: number;
  name: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  template?: string | null;
  blocks_count?: number;
  product: {
    id: number;
    name: string;
    cover_image: string;
    price: string | number;
    sale_price?: string | number | null;
  } | null;
  views_count: number;
  clicks_count: number;
  orders_count: number;
  conversion_rate: number;
  public_url: string;
  created_at: string;
}

interface Props {
  store: { id: number; name: string; slug: string };
  funnels: Funnel[];
  can_create: boolean;
  max_funnels: number;
}

const TEMPLATE_LABELS: Record<string, { label: string; className: string }> = {
  youcan_cod: { label: 'YouCan COD', className: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
  shopify_brand: { label: 'Shopify DTC', className: 'bg-slate-900 text-white border-slate-900' },
  systeme_io: { label: 'Systeme.io', className: 'bg-indigo-50 text-indigo-700 border-indigo-200/80' },
  blank: { label: 'Libre', className: 'bg-white text-slate-600 border-slate-200' },
};

export default function FunnelIndex({ store, funnels, can_create, max_funnels }: Props) {
  const { t } = useTranslation();
  const formatAmount = useCurrencyFormatter();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [deleteTarget, setDeleteTarget] = useState<Funnel | null>(null);
  const [deleting, setDeleting] = useState(false);

  const stats = useMemo(() => {
    const totalViews = funnels.reduce((sum, f) => sum + (f.views_count || 0), 0);
    const totalOrders = funnels.reduce((sum, f) => sum + (f.orders_count || 0), 0);
    const publishedCount = funnels.filter((f) => f.status === 'published').length;
    const avgConv = totalViews > 0 ? ((totalOrders / totalViews) * 100).toFixed(2) : '0.00';
    return { totalViews, totalOrders, publishedCount, avgConv };
  }, [funnels]);

  const filteredFunnels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return funnels.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.slug.toLowerCase().includes(q) ||
        (f.product?.name || '').toLowerCase().includes(q)
      );
    });
  }, [funnels, search, statusFilter]);

  const statusBadge = (status: string) => {
    if (status === 'published') {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-semibold">
          {t('Publié')}
        </Badge>
      );
    }
    if (status === 'archived') {
      return (
        <Badge className="bg-slate-50 text-slate-600 border border-slate-200 font-semibold">
          {t('Archivé')}
        </Badge>
      );
    }
    return (
      <Badge className="bg-amber-50 text-amber-700 border border-amber-200/80 font-semibold">
        {t('Brouillon')}
      </Badge>
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setDeleting(true);
    router.delete(route('stores.funnels.destroy', [store.id, deleteTarget.id]), {
      onSuccess: () => {
        setDeleting(false);
        setDeleteTarget(null);
      },
      onError: () => {
        setDeleting(false);
        toast.error('Impossible de supprimer ce tunnel.');
      },
    });
  };

  const duplicateFunnel = (id: number) => {
    router.post(route('stores.funnels.duplicate', [store.id, id]));
  };

  const togglePublish = (id: number) => {
    router.put(route('stores.funnels.publish', [store.id, id]), {}, { preserveScroll: true });
  };

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    toast.success('Lien du tunnel copié');
  };

  const pageActions = [
    ...(can_create
      ? [
          {
            label: t('Créer'),
            icon: <Plus className="h-4 w-4" />,
            variant: 'default' as const,
            onClick: () => router.visit(route('stores.funnels.create', store.id)),
          },
        ]
      : []),
  ];

  return (
    <PageTemplate
      title={t('Tunnels de vente')}
      description={t('Concevez des pages produits haute conversion inspirées de Shopify, YouCan et Systeme.io.')}
      url={route('stores.funnels.index', store.id)}
      breadcrumbs={[
        { title: t('Tableau de bord'), href: route('dashboard') },
        { title: store.name, href: route('stores.index') },
        { title: t('Tunnels de vente') },
      ]}
      actions={pageActions}
      noPadding
    >
      <div className="space-y-5">
        {/* Top KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Tunnels actifs</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                {stats.publishedCount}
                <span className="text-xs font-semibold text-slate-400 ml-1">/ {funnels.length}</span>
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Globe className="h-5 w-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Vues totales</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                {stats.totalViews.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Eye className="h-5 w-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Commandes générées</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                {stats.totalOrders.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <ShoppingBag className="h-5 w-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Taux de conversion</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                {stats.avgConv}%
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
        </div>

        {/* Main Panel */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {funnels.length > 0 && (
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  placeholder="Rechercher un tunnel ou un produit..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-sm bg-white border-slate-200"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-white">
                  {[
                    { id: 'all', label: 'Tous', count: funnels.length },
                    { id: 'published', label: 'Publiés', count: stats.publishedCount },
                    { id: 'draft', label: 'Brouillons', count: funnels.filter((f) => f.status === 'draft').length },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id as any)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        statusFilter === tab.id
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>

                <span className="text-xs font-medium text-slate-500 px-2.5 py-1 rounded-lg border border-slate-200 bg-white">
                  Quota : {funnels.length} / {max_funnels === -1 ? 'Illimité' : max_funnels}
                </span>
              </div>
            </div>
          )}

          {funnels.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <TrendingUp className="h-7 w-7" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 mb-1.5">
                {t('Aucun tunnel de vente')}
              </h3>
              <p className="text-sm text-slate-500 mb-6 max-w-md">
                Lancez une page produit dédiée avec formulaire COD, packs dégressifs, preuve sociale et compte à rebours en moins de 2 minutes.
              </p>
              {can_create && (
                <Link href={route('stores.funnels.create', store.id)}>
                  <Button size="default" className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white">
                    <Plus className="h-4 w-4" />
                    {t('Créer un tunnel')}
                  </Button>
                </Link>
              )}
            </div>
          ) : filteredFunnels.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Aucun tunnel ne correspond à votre recherche.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredFunnels.map((funnel) => {
                const tplMeta = funnel.template ? TEMPLATE_LABELS[funnel.template] : null;
                const displayPrice = funnel.product?.sale_price || funnel.product?.price;

                return (
                  <div
                    key={funnel.id}
                    className="p-4 sm:p-5 hover:bg-slate-50/50 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    {/* Left: Thumbnail + Info */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {funnel.product?.cover_image ? (
                        <img
                          src={getImageUrl(funnel.product.cover_image)}
                          alt={funnel.product.name}
                          className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200/80 shadow-2xs"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-indigo-50 text-indigo-500 flex items-center justify-center shrink-0">
                          <ShoppingBag className="h-6 w-6" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={route('stores.funnels.edit', [store.id, funnel.id])}
                            className="font-bold text-slate-900 hover:text-indigo-600 transition-colors text-sm sm:text-base truncate"
                          >
                            {funnel.name}
                          </Link>
                          {statusBadge(funnel.status)}
                          {tplMeta && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${tplMeta.className}`}
                            >
                              {tplMeta.label}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                          <span className="font-medium text-slate-700 truncate max-w-xs">
                            {funnel.product?.name || t('Aucun produit associé')}
                          </span>
                          {displayPrice && (
                            <>
                              <span>·</span>
                              <span className="font-bold text-slate-900">{formatAmount(displayPrice)}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="font-mono text-[11px] text-slate-400">/{funnel.slug}</span>
                          {typeof funnel.blocks_count === 'number' && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <Layers className="h-3 w-3" />
                                {funnel.blocks_count} sections
                              </span>
                            </>
                          )}
                        </div>

                        {/* Metrics strip */}
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-0.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <Eye className="h-3.5 w-3.5 text-slate-400" />
                            <strong className="text-slate-900 tabular-nums">
                              {funnel.views_count.toLocaleString()}
                            </strong>{' '}
                            vues
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <MousePointerClick className="h-3.5 w-3.5 text-slate-400" />
                            <strong className="text-slate-900 tabular-nums">
                              {funnel.clicks_count.toLocaleString()}
                            </strong>{' '}
                            clics
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
                            <strong className="text-slate-900 tabular-nums">
                              {funnel.orders_count.toLocaleString()}
                            </strong>{' '}
                            commandes
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            <BarChart2 className="h-3 w-3" />
                            {funnel.conversion_rate}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Concise Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                      <a href={funnel.public_url} target="_blank" rel="noopener noreferrer">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5 border-slate-200"
                          title="Voir la page"
                        >
                          <ExternalLink className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Voir</span>
                        </Button>
                      </a>

                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs gap-1.5 border-slate-200"
                        onClick={() => copyUrl(funnel.public_url)}
                        title="Copier le lien"
                      >
                        <Copy className="h-3.5 w-3.5 text-sky-600" />
                        <span>Copier</span>
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs border-slate-200"
                        onClick={() => togglePublish(funnel.id)}
                      >
                        {funnel.status === 'published' ? 'Dépublier' : 'Publier'}
                      </Button>

                      {can_create && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5 border-slate-200"
                          onClick={() => duplicateFunnel(funnel.id)}
                          title="Dupliquer"
                        >
                          <CopyPlus className="h-3.5 w-3.5 text-slate-600" />
                          <span className="hidden sm:inline">Dupliquer</span>
                        </Button>
                      )}

                      <Link href={route('stores.funnels.edit', [store.id, funnel.id])}>
                        <Button size="sm" className="h-8 text-xs gap-1.5 bg-slate-900 hover:bg-slate-800 text-white">
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>Éditer</span>
                        </Button>
                      </Link>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        onClick={() => setDeleteTarget(funnel)}
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Dialog (replaces native confirm()) */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Supprimer ce tunnel ?</DialogTitle>
            <DialogDescription>
              Le tunnel « {deleteTarget?.name} » et toutes ses sections seront supprimés définitivement.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Annuler
            </Button>
            <Button variant="destructive" size="sm" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Suppression…' : 'Supprimer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTemplate>
  );
}
