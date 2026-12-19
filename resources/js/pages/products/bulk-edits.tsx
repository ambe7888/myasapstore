import React, { useState } from 'react';
import { PageTemplate } from '@/components/page-template';
import { ArrowLeft, CalendarClock, History, RotateCcw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from 'react-i18next';
import { router, usePage } from '@inertiajs/react';
import { formatCurrency } from '@/utils/helpers';
import { Pagination } from '@/components/pagination';
import { Input } from '@/components/ui/input';

export default function ProductBulkEdits() {
  const { t } = useTranslation();
  const { edits, categoryNames, taxNames } = usePage().props as any;
  const [toRevert, setToRevert] = useState<any | null>(null);
  const [processing, setProcessing] = useState(false);
  const [endFor, setEndFor] = useState<any | null>(null);
  const [endValue, setEndValue] = useState('');

  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString() : '');
  // ISO date → value for <input type="datetime-local"> in the seller's local time
  const toLocalInput = (d?: string | null) => {
    if (!d) return '';
    const date = new Date(d);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };

  const openEnd = (edit: any) => {
    setEndFor(edit);
    setEndValue(toLocalInput(edit.ends_at));
  };

  const saveEnd = (clear = false) => {
    if (!endFor) return;
    setProcessing(true);
    router.post(route('products.bulk-edits.end', endFor.id), { ends_at: clear || !endValue ? null : new Date(endValue).toISOString() }, {
      preserveScroll: true,
      onSuccess: () => setEndFor(null),
      onFinish: () => setProcessing(false),
    });
  };

  const catName = (id: number) => categoryNames?.[id] ?? `#${id}`;

  const describe = (changes: Record<string, any>): string[] => {
    const lines: string[] = [];
    const c = changes || {};
    if (c.sale_price) {
      if (c.sale_price.mode === 'remove') lines.push(t('Prix promo retiré'));
      else if (c.sale_price.mode === 'set') lines.push(t('Prix promo : {{value}}', { value: formatCurrency(c.sale_price.value) }));
      else lines.push(t('Prix promo : -{{value}} % du prix normal', { value: c.sale_price.value }));
    }
    if (c.price) {
      const v = c.price.value;
      const map: Record<string, string> = {
        set: t('Prix normal : {{value}}', { value: formatCurrency(v) }),
        increase_percent: t('Prix normal : +{{value}} %', { value: v }),
        decrease_percent: t('Prix normal : -{{value}} %', { value: v }),
        increase_amount: t('Prix normal : +{{value}}', { value: formatCurrency(v) }),
        decrease_amount: t('Prix normal : -{{value}}', { value: formatCurrency(v) }),
      };
      lines.push(map[c.price.mode]);
    }
    if (c.categories) {
      const names = (c.categories.ids || []).map(catName).join(', ');
      const map: Record<string, string> = {
        replace: t('Catégories remplacées par : {{names}}', { names }),
        add: t('Catégories ajoutées : {{names}}', { names }),
        remove: t('Catégories retirées : {{names}}', { names }),
      };
      lines.push(map[c.categories.mode]);
    }
    if (c.description) {
      const map: Record<string, string> = {
        replace: t('Description remplacée'),
        prepend: t('Texte ajouté au début de la description'),
        append: t('Texte ajouté à la fin de la description'),
      };
      lines.push(map[c.description.mode]);
    }
    if (c.stock) {
      const map: Record<string, string> = {
        set: t('Stock mis à {{value}}', { value: c.stock.value }),
        increase: t('Stock +{{value}}', { value: c.stock.value }),
        decrease: t('Stock -{{value}}', { value: c.stock.value }),
      };
      lines.push(map[c.stock.mode]);
    }
    if (c.tax_id) {
      lines.push(c.tax_id.value ? t('Taxe : {{name}}', { name: taxNames?.[c.tax_id.value] ?? `#${c.tax_id.value}` }) : t('Taxe retirée'));
    }
    if (c.is_active) {
      lines.push(c.is_active.value ? t('Produits activés') : t('Produits désactivés'));
    }
    return lines.filter(Boolean);
  };

  const revert = () => {
    if (!toRevert) return;
    setProcessing(true);
    router.post(route('products.bulk-edits.revert', toRevert.id), {}, {
      preserveScroll: true,
      onFinish: () => {
        setProcessing(false);
        setToRevert(null);
      },
    });
  };

  const list = edits?.data || [];

  return (
    <PageTemplate
      title={t('Historique des modifications groupées')}
      description={t('Annulez une modification groupée (fin de promo, changement de prix ou de catégorie)')}
      url="/products/bulk-edits"
      actions={[{
        label: t('Retour aux produits'),
        icon: <ArrowLeft className="h-4 w-4" />,
        variant: 'outline' as const,
        onClick: () => router.visit(route('products.index')),
      }]}
      breadcrumbs={[
        { title: 'Dashboard', href: route('dashboard') },
        { title: 'Products', href: route('products.index') },
        { title: t('Historique des modifications groupées') },
      ]}
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('Modifications groupées')}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('« Restaurer » remet les produits dans l’état où ils étaient avant la modification (par exemple à la fin d’une promo). Un produit modifié à la main entre-temps n’est pas écrasé.')}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {list.length === 0 ? (
            <div className="py-8 text-center">
              <History className="mx-auto mb-3 h-12 w-12 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">{t('Aucune modification groupée pour le moment.')}</p>
            </div>
          ) : (
            list.map((edit: any) => (
              <div key={edit.id} className="flex flex-col justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-gray-900">{edit.label || t('Modification groupée')}</h3>
                    <Badge variant="secondary" className="text-[11px]">{t('{{count}} produit(s)', { count: edit.product_count })}</Badge>
                    {edit.status === 'reverted' && (
                      <Badge variant="outline" className="text-[11px]">{t('Restaurée le {{date}}', { date: fmt(edit.reverted_at) })}</Badge>
                    )}
                    {edit.status === 'scheduled' && (
                      <Badge className="bg-blue-600 text-[11px]">{t('Programmée : début le {{date}}', { date: fmt(edit.starts_at) })}</Badge>
                    )}
                    {edit.status === 'cancelled' && (
                      <Badge variant="outline" className="text-[11px]">{t('Annulée')}</Badge>
                    )}
                    {edit.ends_at && ['applied', 'scheduled'].includes(edit.status) && (
                      <Badge className="bg-amber-500 text-[11px]">{t('Fin automatique le {{date}}', { date: fmt(edit.ends_at) })}</Badge>
                    )}
                  </div>
                  <ul className="list-inside list-disc text-xs text-gray-700">
                    {describe(edit.changes).map((line, i) => <li key={i}>{line}</li>)}
                  </ul>
                  <p className="text-xs text-muted-foreground">
                    {new Date(edit.created_at).toLocaleString()}{edit.user?.name ? ` • ${edit.user.name}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {['applied', 'scheduled'].includes(edit.status) && (
                    <Button variant="outline" size="sm" onClick={() => openEnd(edit)} className="flex items-center gap-1.5">
                      <CalendarClock className="h-4 w-4" />
                      {edit.ends_at ? t('Changer la fin') : t('Programmer la fin')}
                    </Button>
                  )}
                  <Button variant="outline" size="sm" disabled={!['applied', 'scheduled'].includes(edit.status)} onClick={() => setToRevert(edit)} className="flex items-center gap-1.5">
                    <RotateCcw className="h-4 w-4" />
                    {edit.status === 'scheduled' ? t('Annuler la programmation') : t('Restaurer')}
                  </Button>
                </div>
              </div>
            ))
          )}

          {edits?.links && edits.total > edits.per_page && (
            <Pagination
              links={edits.links}
              from={edits.from}
              to={edits.to}
              total={edits.total}
              entityName="modifications"
              className="mt-4 rounded-none border-x-0 border-b-0 border-t border-gray-100"
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={!!toRevert} onOpenChange={(open) => !open && !processing && setToRevert(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{toRevert?.status === 'scheduled' ? t('Annuler la programmation ?') : t('Restaurer les produits ?')}</DialogTitle>
            <DialogDescription>
              {toRevert?.status === 'scheduled'
                ? t('« {{label}} » ne sera pas appliquée. Les produits ne sont pas modifiés.', { label: toRevert?.label || t('Modification groupée') })
                : t('Les {{count}} produit(s) de « {{label}} » vont reprendre les valeurs qu’ils avaient avant cette modification.', {
                    count: toRevert?.product_count ?? 0,
                    label: toRevert?.label || t('Modification groupée'),
                  })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToRevert(null)} disabled={processing}>{t('Cancel')}</Button>
            <Button onClick={revert} disabled={processing}>{processing ? t('Patientez...') : t('Confirmer')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!endFor} onOpenChange={(open) => !open && !processing && setEndFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('Fin automatique')}</DialogTitle>
            <DialogDescription>
              {t('À cette date, les produits de « {{label}} » reprennent automatiquement leurs anciennes valeurs.', { label: endFor?.label || t('Modification groupée') })}
            </DialogDescription>
          </DialogHeader>
          <Input type="datetime-local" value={endValue} onChange={(e) => setEndValue(e.target.value)} />
          <DialogFooter className="gap-2">
            {endFor?.ends_at && (
              <Button variant="outline" onClick={() => saveEnd(true)} disabled={processing}>{t('Supprimer la fin automatique')}</Button>
            )}
            <Button onClick={() => saveEnd(false)} disabled={processing || !endValue}>{t('Enregistrer')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTemplate>
  );
}
