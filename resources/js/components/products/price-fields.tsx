import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency } from '@/utils/helpers';

interface PriceFieldsProps {
  price: string | number;
  salePrice: string | number;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/** Returns an error message when the promo price is not below the normal price, else null. */
export function salePriceError(price: string | number, salePrice: string | number): string | null {
  if (salePrice === '' || salePrice === null || salePrice === undefined) return null;
  const normal = Number(price);
  const promo = Number(salePrice);
  if (!Number.isFinite(promo) || promo <= 0) return null;
  if (!Number.isFinite(normal) || normal <= 0) return 'Indiquez d’abord le prix normal.';
  if (promo >= normal) return 'Le prix promo doit être inférieur au prix normal. Sans promotion, laissez ce champ vide.';
  return null;
}

/**
 * Normal price + promo price, with plain-French labels and a live preview of
 * how the price will look in the store (sellers used to swap the two fields).
 */
export default function PriceFields({ price, salePrice, onChange }: PriceFieldsProps) {
  const normal = Number(price);
  const promo = Number(salePrice);
  const error = salePriceError(price, salePrice);
  const hasPromo = !error && salePrice !== '' && promo > 0 && normal > 0;
  const percent = hasPromo ? Math.round(((normal - promo) / normal) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="price">Prix normal *</Label>
          <Input id="price" name="price" type="number" step="0.01" min="0" value={price} onChange={onChange} placeholder="Ex : 10000" />
          <p className="mt-1 text-xs text-muted-foreground">Le prix habituel du produit. S’il y a une promo, il s’affiche barré.</p>
        </div>
        <div>
          <Label htmlFor="sale_price">Prix promo (facultatif)</Label>
          <Input
            id="sale_price" name="sale_price" type="number" step="0.01" min="0" value={salePrice} onChange={onChange} placeholder="Ex : 6000"
            aria-invalid={!!error} className={error ? 'border-red-500 focus-visible:ring-red-500' : ''}
          />
          <p className={`mt-1 text-xs ${error ? 'text-red-600' : 'text-muted-foreground'}`}>
            {error || 'Le prix réduit que le client paie. Laissez vide s’il n’y a pas de promotion.'}
          </p>
        </div>
      </div>

      {normal > 0 && (
        <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
          <span className="text-muted-foreground mr-2">Aperçu dans la boutique :</span>
          {hasPromo ? (
            <>
              <span className="font-semibold text-foreground">{formatCurrency(promo)}</span>
              <span className="ml-2 text-muted-foreground line-through">{formatCurrency(normal)}</span>
              <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-700">-{percent}%</span>
              <span className="ml-2 text-muted-foreground">· le client paie {formatCurrency(promo)}</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-foreground">{formatCurrency(normal)}</span>
              <span className="ml-2 text-muted-foreground">· le client paie {formatCurrency(normal)}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
