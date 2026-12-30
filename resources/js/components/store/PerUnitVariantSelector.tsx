import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface ProductVariant {
  name: string;
  values: string[];
}

interface PerUnitVariantSelectorProps {
  variants: ProductVariant[];
  quantity: number;
  requireSelection: boolean;
  onChange: (perUnit: Record<string, string>[]) => void;
  onVariantImageChange?: (variantName: string, value: string) => void;
  productName?: string;
}

export default function PerUnitVariantSelector({
  variants,
  quantity,
  requireSelection,
  onChange,
  onVariantImageChange,
  productName,
}: PerUnitVariantSelectorProps) {
  const { t } = useTranslation();

  const makeDefault = (): Record<string, string> => {
    const entry: Record<string, string> = {};
    if (!requireSelection) {
      variants.forEach((v) => {
        if (v.values.length > 0) entry[v.name] = v.values[0];
      });
    }
    return entry;
  };

  const [selections, setSelections] = useState<Record<string, string>[]>(() =>
    Array.from({ length: quantity }, makeDefault),
  );

  useEffect(() => {
    setSelections((prev) => {
      if (prev.length === quantity) return prev;
      if (quantity > prev.length) {
        return [...prev, ...Array.from({ length: quantity - prev.length }, makeDefault)];
      }
      return prev.slice(0, quantity);
    });
  }, [quantity]);

  useEffect(() => {
    onChange(selections);
  }, [selections]);

  const handleChange = (unitIndex: number, variantName: string, value: string) => {
    setSelections((prev) => {
      const next = prev.map((s) => ({ ...s }));
      next[unitIndex] = { ...next[unitIndex], [variantName]: value };
      return next;
    });
    onVariantImageChange?.(variantName, value);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-gray-700">
        {t('Choisir les options pour chaque article')}
      </p>
      {selections.map((unitSelection, unitIndex) => (
        <div
          key={unitIndex}
          className="border border-gray-200 rounded-lg p-4 bg-gray-50/50"
        >
          <p className="text-sm font-semibold text-gray-800 mb-3">
            {productName || t('Article')} {unitIndex + 1}
          </p>
          <div className="space-y-3">
            {variants.map((variant) => (
              <div key={variant.name}>
                <label className="text-xs font-medium text-gray-600 mb-1.5 block">
                  {variant.name}
                </label>
                <div className="flex flex-wrap gap-2">
                  {variant.values.map((value) => {
                    const isSelected = unitSelection[variant.name] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => handleChange(unitIndex, variant.name, value)}
                        className={`px-3 py-1.5 text-xs rounded-md border transition-all ${
                          isSelected
                            ? 'border-black bg-black text-white'
                            : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
                        }`}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
