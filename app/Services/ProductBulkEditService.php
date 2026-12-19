<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductBulkEdit;
use App\Models\ProductBulkEditItem;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Applies one bulk edit (price, promo price, categories, description, stock,
 * tax, status) to a set of products and records, per product, the values
 * before and after the edit so the whole batch can be restored later.
 */
class ProductBulkEditService
{
    /** Fields recorded in the history, in the order they are restored. */
    public const FIELDS = ['price', 'sale_price', 'category_id', 'categories', 'description', 'stock', 'tax_id', 'is_active'];

    /**
     * Apply $changes to every product of $query and store the history.
     *
     * @return array{bulk_edit: ?ProductBulkEdit, updated: int, skipped_sale: int, skipped_activation: int}
     */
    public function apply(Builder $query, array $changes, int $storeId, User $user, ?string $label = null): array
    {
        $changes = $this->normalizeChanges($changes, $storeId);

        $result = ['bulk_edit' => null, 'updated' => 0, 'skipped_sale' => 0, 'skipped_activation' => 0];
        if (empty($changes)) {
            return $result;
        }

        DB::transaction(function () use ($query, $changes, $storeId, $user, $label, &$result) {
            $bulkEdit = ProductBulkEdit::create([
                'store_id' => $storeId,
                'user_id' => $user->id,
                'label' => $label ?: null,
                'changes' => $changes,
                'product_count' => 0,
            ]);

            (clone $query)->where('store_id', $storeId)
                ->with('categories:id')
                ->chunkById(200, function ($products) use ($changes, $storeId, $user, $bulkEdit, &$result) {
                    foreach ($products as $product) {
                        $item = $this->applyToProduct($product, $changes, $storeId, $user, $result);
                        if ($item) {
                            $bulkEdit->items()->create($item);
                            $result['updated']++;
                        }
                    }
                });

            if ($result['updated'] === 0) {
                $bulkEdit->delete();
                return;
            }

            $bulkEdit->update(['product_count' => $result['updated']]);
            $result['bulk_edit'] = $bulkEdit;
        });

        return $result;
    }

    /**
     * Put back the values recorded before $bulkEdit. A field the seller has
     * changed again since the bulk edit is left alone (not overwritten).
     *
     * @return array{restored: int, conflicts: int, missing: int}
     */
    public function revert(ProductBulkEdit $bulkEdit): array
    {
        $result = ['restored' => 0, 'conflicts' => 0, 'missing' => 0];

        DB::transaction(function () use ($bulkEdit, &$result) {
            $bulkEdit->items()->with(['product' => fn ($q) => $q->with('categories:id')])
                ->chunkById(200, function ($items) use ($bulkEdit, &$result) {
                    foreach ($items as $item) {
                        $product = $item->product;
                        if (!$product || (int) $product->store_id !== (int) $bulkEdit->store_id) {
                            $result['missing']++;
                            continue;
                        }

                        $current = $this->snapshot($product);
                        $restore = [];
                        $conflict = false;
                        foreach ($item->before as $field => $value) {
                            if ($this->same($field, $current[$field] ?? null, $item->after[$field] ?? null)) {
                                $restore[$field] = $value;
                            } else {
                                $conflict = true;
                            }
                        }

                        if ($restore) {
                            try {
                                $this->write($product, $restore);
                                $result['restored']++;
                            } catch (\Throwable $e) {
                                // e.g. re-activation refused by the plan's product limit
                                $conflict = true;
                            }
                        }
                        if ($conflict) {
                            $result['conflicts']++;
                        }
                    }
                });

            $bulkEdit->update(['reverted_at' => now()]);
        });

        return $result;
    }

    /**
     * Keep only the operations that actually change something, with clean values.
     */
    private function normalizeChanges(array $changes, int $storeId): array
    {
        $clean = [];

        $price = $changes['price'] ?? null;
        if ($price && in_array($price['mode'] ?? '', ['set', 'increase_percent', 'decrease_percent', 'increase_amount', 'decrease_amount'], true)
            && is_numeric($price['value'] ?? null)) {
            $clean['price'] = ['mode' => $price['mode'], 'value' => (float) $price['value']];
        }

        $sale = $changes['sale_price'] ?? null;
        if ($sale && ($sale['mode'] ?? '') === 'remove') {
            $clean['sale_price'] = ['mode' => 'remove'];
        } elseif ($sale && in_array($sale['mode'] ?? '', ['set', 'percent_off'], true) && is_numeric($sale['value'] ?? null)) {
            $clean['sale_price'] = ['mode' => $sale['mode'], 'value' => (float) $sale['value']];
        }

        $cats = $changes['categories'] ?? null;
        if ($cats && in_array($cats['mode'] ?? '', ['replace', 'add', 'remove'], true)) {
            $ids = Category::where('store_id', $storeId)
                ->whereIn('id', array_map('intval', (array) ($cats['ids'] ?? [])))
                ->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
            if ($ids) {
                $clean['categories'] = ['mode' => $cats['mode'], 'ids' => $ids];
            }
        }

        $desc = $changes['description'] ?? null;
        if ($desc && in_array($desc['mode'] ?? '', ['replace', 'prepend', 'append'], true)) {
            $value = (string) ($desc['value'] ?? '');
            if ($value !== '' || $desc['mode'] === 'replace') {
                $clean['description'] = ['mode' => $desc['mode'], 'value' => $value];
            }
        }

        $stock = $changes['stock'] ?? null;
        if ($stock && in_array($stock['mode'] ?? '', ['set', 'increase', 'decrease'], true) && is_numeric($stock['value'] ?? null)) {
            $clean['stock'] = ['mode' => $stock['mode'], 'value' => (int) $stock['value']];
        }

        $tax = $changes['tax_id'] ?? null;
        if ($tax && ($tax['mode'] ?? '') === 'set') {
            $taxId = $tax['value'] ?? null;
            if ($taxId === null || $taxId === '' || $taxId === 'none') {
                $clean['tax_id'] = ['mode' => 'set', 'value' => null];
            } elseif (\App\Models\Tax::where('store_id', $storeId)->where('id', (int) $taxId)->exists()) {
                $clean['tax_id'] = ['mode' => 'set', 'value' => (int) $taxId];
            }
        }

        $active = $changes['is_active'] ?? null;
        if ($active && ($active['mode'] ?? '') === 'set' && isset($active['value'])) {
            $clean['is_active'] = ['mode' => 'set', 'value' => filter_var($active['value'], FILTER_VALIDATE_BOOLEAN)];
        }

        return $clean;
    }

    /**
     * Compute and save the new values of one product. Returns the history row
     * (before/after of the fields that changed), or null when nothing changed.
     */
    private function applyToProduct(Product $product, array $changes, int $storeId, User $user, array &$result): ?array
    {
        $before = $this->snapshot($product);
        $new = $before;

        if (isset($changes['price'])) {
            $v = $changes['price']['value'];
            $p = (float) $before['price'];
            $new['price'] = $this->money(match ($changes['price']['mode']) {
                'set' => $v,
                'increase_percent' => $p * (1 + $v / 100),
                'decrease_percent' => $p * (1 - $v / 100),
                'increase_amount' => $p + $v,
                'decrease_amount' => $p - $v,
            });
        }

        if (isset($changes['sale_price'])) {
            $mode = $changes['sale_price']['mode'];
            if ($mode === 'remove') {
                $new['sale_price'] = null;
            } else {
                $v = $changes['sale_price']['value'];
                $sale = $mode === 'set' ? $this->money($v) : $this->money($new['price'] * (1 - $v / 100));
                // A promo must stay below the normal price: products already
                // cheaper than the promo price are left as they were.
                if ($sale > 0 && $sale < $new['price']) {
                    $new['sale_price'] = $sale;
                } else {
                    $result['skipped_sale']++;
                }
            }
        }

        // A new normal price at or below the existing promo makes the promo meaningless.
        if ($new['sale_price'] !== null && $new['sale_price'] >= $new['price']) {
            $new['sale_price'] = null;
        }

        if (isset($changes['categories'])) {
            $ids = $changes['categories']['ids'];
            $current = $before['categories'];
            $next = match ($changes['categories']['mode']) {
                'replace' => $ids,
                'add' => array_values(array_unique(array_merge($current, $ids))),
                'remove' => array_values(array_diff($current, $ids)),
            };
            sort($next);
            $new['categories'] = $next;

            if ($changes['categories']['mode'] === 'replace') {
                $new['category_id'] = $ids[0];
            } elseif (!in_array($before['category_id'], $next, true)) {
                $new['category_id'] = $next[0] ?? null;
            }
        }

        if (isset($changes['description'])) {
            $v = $changes['description']['value'];
            $d = (string) ($before['description'] ?? '');
            $new['description'] = match ($changes['description']['mode']) {
                'replace' => $v === '' ? null : $v,
                'prepend' => $v . $d,
                'append' => $d . $v,
            };
        }

        if (isset($changes['stock'])) {
            $v = $changes['stock']['value'];
            $s = (int) $before['stock'];
            $new['stock'] = max(0, match ($changes['stock']['mode']) {
                'set' => $v,
                'increase' => $s + $v,
                'decrease' => $s - $v,
            });
        }

        if (isset($changes['tax_id'])) {
            $new['tax_id'] = $changes['tax_id']['value'];
        }

        if (isset($changes['is_active'])) {
            $new['is_active'] = $changes['is_active']['value'];
            if ($new['is_active'] && !$before['is_active']) {
                $check = $user->canAddProductToStore($storeId);
                if (!$check['allowed']) {
                    $new['is_active'] = false;
                    $result['skipped_activation']++;
                }
            }
        }

        $diffBefore = [];
        $diffAfter = [];
        foreach (self::FIELDS as $field) {
            if (!$this->same($field, $before[$field], $new[$field])) {
                $diffBefore[$field] = $before[$field];
                $diffAfter[$field] = $new[$field];
            }
        }

        if (!$diffAfter) {
            return null;
        }

        try {
            $this->write($product, $diffAfter);
        } catch (\Throwable $e) {
            // Activation refused by the model's plan-limit guard.
            if (isset($diffAfter['is_active'])) {
                $result['skipped_activation']++;
            }
            return null;
        }

        return [
            'product_id' => $product->id,
            'before' => $diffBefore,
            'after' => $diffAfter,
        ];
    }

    /**
     * The tracked values of a product, normalised for comparison.
     */
    private function snapshot(Product $product): array
    {
        $categories = $product->relationLoaded('categories')
            ? $product->categories->pluck('id')
            : $product->categories()->pluck('categories.id');

        $categories = $categories->map(fn ($id) => (int) $id)->unique()->sort()->values()->all();

        return [
            'price' => $this->money($product->price),
            'sale_price' => $product->sale_price === null ? null : $this->money($product->sale_price),
            'category_id' => $product->category_id === null ? null : (int) $product->category_id,
            'categories' => $categories,
            'description' => $product->description,
            'stock' => (int) $product->stock,
            'tax_id' => $product->tax_id === null ? null : (int) $product->tax_id,
            'is_active' => (bool) $product->is_active,
        ];
    }

    /**
     * Save the given tracked values on a product.
     */
    private function write(Product $product, array $values): void
    {
        $categories = $values['categories'] ?? null;
        unset($values['categories']);

        // The model re-adds the primary category to the pivot when it changes;
        // sync the exact list afterwards so the recorded state is what remains.
        $product->fill($values);
        $product->save();

        if ($categories !== null) {
            $product->categories()->sync($categories);
        }
        $product->unsetRelation('categories');
    }

    private function same(string $field, mixed $a, mixed $b): bool
    {
        if (in_array($field, ['price', 'sale_price'], true)) {
            if ($a === null || $b === null) {
                return $a === $b;
            }
            return abs((float) $a - (float) $b) < 0.005;
        }

        if ($field === 'categories') {
            $a = array_map('intval', (array) $a);
            $b = array_map('intval', (array) $b);
            sort($a);
            sort($b);
            return $a === $b;
        }

        if (in_array($field, ['category_id', 'tax_id', 'stock'], true)) {
            return ($a === null ? null : (int) $a) === ($b === null ? null : (int) $b);
        }

        if ($field === 'is_active') {
            return (bool) $a === (bool) $b;
        }

        return ($a ?? '') === ($b ?? '');
    }

    private function money(mixed $value): float
    {
        return max(0, round((float) $value, 2));
    }
}
