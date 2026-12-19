import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RichTextEditor } from '@/components/ui/rich-text-editor';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Number of products the edit will touch. */
  count: number;
  /** { ids: [...] } or { select_all: true, filter_category_id } */
  selection: Record<string, unknown>;
  categories: { id: number; name: string }[];
  taxes: { id: number; name: string; rate?: number }[];
  onDone: () => void;
}

type Mode = string;

function ModeRow({ label, mode, onMode, options, children }: {
  label: string;
  mode: Mode;
  onMode: (m: Mode) => void;
  options: { value: string; label: string }[];
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-gray-200 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Label className="text-sm font-semibold">{label}</Label>
        <Select value={mode} onValueChange={onMode}>
          <SelectTrigger className="h-8 w-full text-xs sm:w-[240px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="z-[60000]">
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {mode !== 'none' && children}
    </div>
  );
}

export function BulkEditDialog({ open, onOpenChange, count, selection, categories, taxes, onDone }: Props) {
  const { t } = useTranslation();

  const [label, setLabel] = useState('');
  const [priceMode, setPriceMode] = useState('none');
  const [priceValue, setPriceValue] = useState('');
  const [saleMode, setSaleMode] = useState('none');
  const [saleValue, setSaleValue] = useState('');
  const [catMode, setCatMode] = useState('none');
  const [catIds, setCatIds] = useState<number[]>([]);
  const [descMode, setDescMode] = useState('none');
  const [descValue, setDescValue] = useState('');
  const [stockMode, setStockMode] = useState('none');
  const [stockValue, setStockValue] = useState('');
  const [taxMode, setTaxMode] = useState('none');
  const [taxValue, setTaxValue] = useState('none');
  const [statusMode, setStatusMode] = useState('none');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLabel('');
    setPriceMode('none'); setPriceValue('');
    setSaleMode('none'); setSaleValue('');
    setCatMode('none'); setCatIds([]);
    setDescMode('none'); setDescValue('');
    setStockMode('none'); setStockValue('');
    setTaxMode('none'); setTaxValue('none');
    setStatusMode('none');
    setStartsAt(''); setEndsAt('');
  }, [open]);

  const changes: Record<string, unknown> = {};
  if (priceMode !== 'none' && priceValue !== '') changes.price = { mode: priceMode, value: priceValue };
  if (saleMode === 'remove') changes.sale_price = { mode: 'remove' };
  else if (saleMode !== 'none' && saleValue !== '') changes.sale_price = { mode: saleMode, value: saleValue };
  if (catMode !== 'none' && catIds.length > 0) changes.categories = { mode: catMode, ids: catIds };
  if (descMode !== 'none' && (descMode === 'replace' || descValue.replace(/<[^>]*>/g, '').trim() !== '')) {
    changes.description = { mode: descMode, value: descValue };
  }
  if (stockMode !== 'none' && stockValue !== '') changes.stock = { mode: stockMode, value: stockValue };
  if (taxMode === 'set') changes.tax_id = { mode: 'set', value: taxValue === 'none' ? null : Number(taxValue) };
  if (statusMode !== 'none') changes.is_active = { mode: 'set', value: statusMode === 'active' };

  const hasChanges = Object.keys(changes).length > 0;
  // datetime-local is the seller's local time: send it as an absolute ISO date.
  const iso = (v: string) => (v ? new Date(v).toISOString() : null);
  const scheduled = startsAt !== '' && new Date(startsAt) > new Date();

  const submit = () => {
    if (!hasChanges) return;
    setProcessing(true);
    router.post(route('products.bulk'), {
      action: 'edit',
      ...selection,
      label: label || null,
      changes,
      starts_at: iso(startsAt),
      ends_at: iso(endsAt),
    } as any, {
      preserveScroll: true,
      onSuccess: () => {
        onOpenChange(false);
        onDone();
      },
      onFinish: () => setProcessing(false),
    });
  };

  const toggleCat = (id: number) =>
    setCatIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const keep = { value: 'none', label: t('Ne pas modifier') };

  return (
    <Dialog open={open} onOpenChange={(o) => !processing && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('Modifier {{count}} produit(s)', { count })}</DialogTitle>
          <DialogDescription>
            {t("Seuls les champs choisis sont modifiés. Les anciennes valeurs sont enregistrées : vous pourrez tout restaurer depuis l'historique des modifications groupées.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="space-y-1">
            <Label className="text-sm font-semibold">{t('Nom de la modification (facultatif)')}</Label>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('Ex. : Promo Noël')} maxLength={120} />
            <p className="text-xs text-muted-foreground">{t("Pour retrouver facilement cette modification dans l'historique.")}</p>
          </div>

          <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
            <Label className="text-sm font-semibold">{t('Programmation (facultatif)')}</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">{t('Début (vide = maintenant)')}</span>
                <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">{t('Fin : retour automatique aux anciennes valeurs')}</span>
                <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
              </div>
            </div>
            {scheduled && (
              <p className="text-xs text-muted-foreground">{t('Les produits sélectionnés maintenant seront modifiés à la date de début.')}</p>
            )}
          </div>

          <ModeRow
            label={t('Prix promo')}
            mode={saleMode}
            onMode={setSaleMode}
            options={[
              keep,
              { value: 'set', label: t('Mettre le même prix promo') },
              { value: 'percent_off', label: t('Réduction en % du prix normal') },
              { value: 'remove', label: t('Retirer le prix promo (fin de promo)') },
            ]}
          >
            {saleMode !== 'remove' && (
              <Input type="number" min="0" step={saleMode === 'percent_off' ? '1' : '0.01'} max={saleMode === 'percent_off' ? '99' : undefined}
                value={saleValue} onChange={(e) => setSaleValue(e.target.value)}
                placeholder={saleMode === 'percent_off' ? t('Ex. : 20 (pour -20 %)') : t('Nouveau prix promo')} />
            )}
            <p className="text-xs text-muted-foreground">
              {saleMode === 'remove'
                ? t('Les produits reviennent à leur prix normal, qui n’a pas été modifié.')
                : t('Le prix normal ne change pas : il reste affiché barré. Les produits dont le prix normal est déjà inférieur ou égal sont ignorés.')}
            </p>
          </ModeRow>

          <ModeRow
            label={t('Prix normal')}
            mode={priceMode}
            onMode={setPriceMode}
            options={[
              keep,
              { value: 'set', label: t('Mettre le même prix') },
              { value: 'increase_percent', label: t('Augmenter de %') },
              { value: 'decrease_percent', label: t('Baisser de %') },
              { value: 'increase_amount', label: t("Augmenter d'un montant") },
              { value: 'decrease_amount', label: t("Baisser d'un montant") },
            ]}
          >
            <Input type="number" min="0" step="0.01" value={priceValue} onChange={(e) => setPriceValue(e.target.value)}
              placeholder={priceMode.endsWith('percent') ? t('Pourcentage') : t('Montant')} />
            <p className="text-xs text-muted-foreground">{t('Pour une promo, utilisez plutôt le prix promo : la fin de la promo sera plus simple.')}</p>
          </ModeRow>

          <ModeRow
            label={t('Catégories')}
            mode={catMode}
            onMode={setCatMode}
            options={[
              keep,
              { value: 'replace', label: t('Remplacer par') },
              { value: 'add', label: t('Ajouter') },
              { value: 'remove', label: t('Retirer') },
            ]}
          >
            <div className="grid max-h-40 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {categories.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={catIds.includes(c.id)} onCheckedChange={() => toggleCat(c.id)} />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
            {catMode === 'replace' && catIds.length > 0 && (
              <p className="text-xs text-muted-foreground">{t('La première catégorie cochée devient la catégorie principale.')}</p>
            )}
          </ModeRow>

          <ModeRow
            label={t('Description')}
            mode={descMode}
            onMode={setDescMode}
            options={[
              keep,
              { value: 'replace', label: t('Remplacer') },
              { value: 'prepend', label: t('Ajouter au début') },
              { value: 'append', label: t('Ajouter à la fin') },
            ]}
          >
            <RichTextEditor key={`bulk-desc-${open}`} value={descValue} onChange={setDescValue} placeholder={t('Texte...')} />
          </ModeRow>

          <ModeRow
            label={t('Stock')}
            mode={stockMode}
            onMode={setStockMode}
            options={[
              keep,
              { value: 'set', label: t('Mettre à') },
              { value: 'increase', label: t('Ajouter') },
              { value: 'decrease', label: t('Retirer') },
            ]}
          >
            <Input type="number" min="0" step="1" value={stockValue} onChange={(e) => setStockValue(e.target.value)} placeholder={t('Quantité')} />
          </ModeRow>

          <ModeRow
            label={t('Taxe')}
            mode={taxMode}
            onMode={setTaxMode}
            options={[keep, { value: 'set', label: t('Appliquer') }]}
          >
            <Select value={taxValue} onValueChange={setTaxValue}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[60000]">
                <SelectItem value="none">{t('Aucune taxe')}</SelectItem>
                {taxes.map((tax) => (
                  <SelectItem key={tax.id} value={String(tax.id)}>
                    {tax.name}{tax.rate !== undefined ? ` (${tax.rate}%)` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ModeRow>

          <ModeRow
            label={t('Statut')}
            mode={statusMode}
            onMode={setStatusMode}
            options={[keep, { value: 'active', label: t('Actif') }, { value: 'inactive', label: t('Inactif') }]}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={processing}>{t('Cancel')}</Button>
          <Button onClick={submit} disabled={!hasChanges || processing}>
            {processing ? t('Modification...') : scheduled ? t('Programmer pour {{count}} produit(s)', { count }) : t('Appliquer à {{count}} produit(s)', { count })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
