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
     * Validation rules shared by the web and mobile bulk endpoints.
     */
    public static function rules(): array
    {
        return [
            'action' => 'required|string|in:delete,activate,deactivate,move_category,edit',
            'select_all' => 'sometimes|boolean',
            'ids' => 'required_unless:select_all,true|array',
            'ids.*' => 'integer',
            'category_id' => 'required_if:action,move_category|nullable|integer',
            'label' => 'nullable|string|max:120',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date',
            'changes' => 'required_if:action,edit|array',
            'changes.price.mode' => 'nullable|string|in:set,increase_percent,decrease_percent,increase_amount,decrease_amount',
            'changes.price.value' => 'required_with:changes.price.mode|nullable|numeric|min:0',
            'changes.sale_price.mode' => 'nullable|string|in:set,percent_off,remove',
            'changes.sale_price.value' => 'required_if:changes.sale_price.mode,set,percent_off|nullable|numeric|min:0',
            'changes.categories.mode' => 'nullable|string|in:replace,add,remove',
            'changes.categories.ids' => 'required_with:changes.categories.mode|array',
            'changes.categories.ids.*' => 'integer',
            'changes.description.mode' => 'nullable|string|in:replace,prepend,append',
            'changes.description.value' => 'nullable|string',
            'changes.stock.mode' => 'nullable|string|in:set,increase,decrease',
            'changes.stock.value' => 'required_with:changes.stock.mode|nullable|integer|min:0',
            'changes.tax_id.mode' => 'nullable|string|in:set',
            'changes.tax_id.value' => 'nullable',
            'changes.is_active.mode' => 'nullable|string|in:set',
            'changes.is_active.value' => 'nullable|boolean',
        ];
    }

    /**
     * Checks the validator cannot express. Returns an error message or null.
     */
    public static function extraError(array $data): ?string
    {
        if (($data['changes']['sale_price']['mode'] ?? null) === 'percent_off' && (float) ($data['changes']['sale_price']['value'] ?? 0) >= 100) {
            return __('La réduction doit être inférieure à 100 %.');
        }
        if (($data['changes']['price']['mode'] ?? null) === 'decrease_percent' && (float) ($data['changes']['price']['value'] ?? 0) >= 100) {
            return __('La baisse doit être inférieure à 100 %.');
        }

        [$startsAt, $endsAt] = self::dates($data);
        if (($startsAt || $endsAt) && ($data['action'] ?? 'edit') === 'delete') {
            return __('Une suppression ne peut pas être programmée.');
        }
        if ($endsAt && $endsAt->lte(now())) {
            return __('La date de fin doit être dans le futur.');
        }
        if ($startsAt && $endsAt && $endsAt->lte($startsAt)) {
            return __('La date de fin doit être après la date de début.');
        }

        return null;
    }

    /**
     * starts_at / ends_at of a request as Carbon (UTC), a past start meaning "now".
     *
     * @return array{0: ?\Illuminate\Support\Carbon, 1: ?\Illuminate\Support\Carbon}
     */
    public static function dates(array $data): array
    {
        $startsAt = !empty($data['starts_at']) ? \Illuminate\Support\Carbon::parse($data['starts_at'])->utc() : null;
        $endsAt = !empty($data['ends_at']) ? \Illuminate\Support\Carbon::parse($data['ends_at'])->utc() : null;
        if ($startsAt && $startsAt->lte(now())) {
            $startsAt = null;
        }

        return [$startsAt, $endsAt];
    }

    /**
     * The changes an action stands for (activate, move_category... are bulk edits too).
     */
    public static function changesFor(array $data): array
    {
        return match ($data['action']) {
            'activate' => ['is_active' => ['mode' => 'set', 'value' => true]],
            'deactivate' => ['is_active' => ['mode' => 'set', 'value' => false]],
            'move_category' => ['categories' => ['mode' => 'replace', 'ids' => [(int) $data['category_id']]]],
            default => $data['changes'] ?? [],
        };
    }

    /**
     * Human message for the result of apply().
     */
    public static function resultMessage(array $result): string
    {
        if ($result['scheduled'] ?? false) {
            return __(':count produit(s) : modification programmée pour le :date.', [
                'count' => $result['bulk_edit']->product_count,
                'date' => $result['bulk_edit']->starts_at->format('d/m/Y H:i'),
            ]);
        }

        if ($result['updated'] === 0 && $result['skipped_sale'] === 0 && $result['skipped_activation'] === 0) {
            return __('Aucun changement : les produits avaient déjà ces valeurs.');
        }

        $message = __(':count produit(s) modifié(s). Vous pouvez annuler depuis l\'historique des modifications groupées.', ['count' => $result['updated']]);
        if ($result['bulk_edit']?->ends_at) {
            $message .= ' ' . __('Retour automatique aux anciennes valeurs le :date.', ['date' => $result['bulk_edit']->ends_at->format('d/m/Y H:i')]);
        }
        if ($result['skipped_sale'] > 0) {
            $message .= ' ' . __(':count produit(s) ignoré(s) pour le prix promo (prix normal déjà inférieur ou égal).', ['count' => $result['skipped_sale']]);
        }
        if ($result['skipped_activation'] > 0) {
            $message .= ' ' . __(':count produit(s) non activé(s) : limite de produits de votre plan atteinte.', ['count' => $result['skipped_activation']]);
        }

        return $message;
    }

    /**
     * Human message for the result of revert().
     */
    public static function revertMessage(array $result): string
    {
        if ($result['cancelled'] ?? false) {
            return __('Modification programmée annulée.');
        }

        $message = __(':count produit(s) restauré(s).', ['count' => $result['restored']]);
        if ($result['conflicts'] > 0) {
            $message .= ' ' . __(':count produit(s) modifié(s) entre-temps : ces valeurs n\'ont pas été écrasées.', ['count' => $result['conflicts']]);
        }
        if ($result['missing'] > 0) {
            $message .= ' ' . __(':count produit(s) supprimé(s) depuis.', ['count' => $result['missing']]);
        }

        return $message;
    }

    /**
     * Set or clear the automatic end of an edit. Returns an error message or null.
     */
    public static function setEnd(ProductBulkEdit $edit, ?string $endsAt): ?string
    {
        if (!in_array($edit->status, [ProductBulkEdit::STATUS_APPLIED, ProductBulkEdit::STATUS_SCHEDULED], true)) {
            return __('Cette modification a déjà été annulée.');
        }

        $end = $endsAt ? \Illuminate\Support\Carbon::parse($endsAt)->utc() : null;
        if ($end && $end->lte(now())) {
            return __('La date de fin doit être dans le futur.');
        }
        if ($end && $edit->starts_at && $edit->status === ProductBulkEdit::STATUS_SCHEDULED && $end->lte($edit->starts_at)) {
            return __('La date de fin doit être après la date de début.');
        }

        $edit->update(['ends_at' => $end]);

        return null;
    }

    /**
     * JSON-friendly view of an edit for the history lists.
     */
    public static function present(ProductBulkEdit $edit): array
    {
        return [
            'id' => $edit->id,
            'label' => $edit->label,
            'changes' => $edit->changes,
            'product_count' => $edit->product_count,
            'status' => $edit->status,
            'starts_at' => $edit->starts_at?->toIso8601String(),
            'ends_at' => $edit->ends_at?->toIso8601String(),
            'reverted_at' => $edit->reverted_at?->toIso8601String(),
            'created_at' => $edit->created_at?->toIso8601String(),
            'user' => $edit->relationLoaded('user') && $edit->user ? ['id' => $edit->user->id, 'name' => $edit->user->name] : null,
        ];
    }

    /**
     * Apply $changes to every product of $query and store the history.
     * With a future $startsAt nothing changes yet: the products are recorded
     * and the edit is applied by processDue() at that time. With $endsAt the
     * edit is restored automatically at that time.
     *
     * @return array{bulk_edit: ?ProductBulkEdit, updated: int, skipped_sale: int, skipped_activation: int, scheduled: bool}
     */
    public function apply(Builder $query, array $changes, int $storeId, User $user, ?string $label = null, $startsAt = null, $endsAt = null): array
    {
        $changes = $this->normalizeChanges($changes, $storeId);

        $result = ['bulk_edit' => null, 'updated' => 0, 'skipped_sale' => 0, 'skipped_activation' => 0, 'scheduled' => false];
        if (empty($changes)) {
            return $result;
        }

        if ($startsAt && $startsAt->isFuture()) {
            $ids = (clone $query)->where('store_id', $storeId)->pluck('id')->map(fn ($id) => (int) $id)->all();
            if (!$ids) {
                return $result;
            }

            $result['bulk_edit'] = ProductBulkEdit::create([
                'store_id' => $storeId,
                'user_id' => $user->id,
                'label' => $label ?: null,
                'changes' => $changes,
                'product_count' => count($ids),
                'status' => ProductBulkEdit::STATUS_SCHEDULED,
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'product_ids' => $ids,
            ]);
            $result['scheduled'] = true;

            return $result;
        }

        $bulkEdit = new ProductBulkEdit([
            'store_id' => $storeId,
            'user_id' => $user->id,
            'label' => $label ?: null,
            'changes' => $changes,
            'product_count' => 0,
            'status' => ProductBulkEdit::STATUS_APPLIED,
            'ends_at' => $endsAt,
        ]);

        return $this->run($bulkEdit, $query, $user, $result);
    }

    /**
     * Apply a scheduled edit now, to the products recorded when it was programmed.
     */
    public function applyScheduled(ProductBulkEdit $bulkEdit): array
    {
        $result = ['bulk_edit' => null, 'updated' => 0, 'skipped_sale' => 0, 'skipped_activation' => 0, 'scheduled' => false];

        $user = $bulkEdit->user ?? $bulkEdit->store?->user;
        if (!$user) {
            $bulkEdit->update(['status' => ProductBulkEdit::STATUS_CANCELLED]);
            return $result;
        }

        $query = Product::whereIn('id', $bulkEdit->product_ids ?? []);
        $bulkEdit->status = ProductBulkEdit::STATUS_APPLIED;
        $bulkEdit->product_ids = null;

        $result = $this->run($bulkEdit, $query, $user, $result, true);
        if ($result['updated'] === 0) {
            // Nothing to change any more (products deleted or already at these values).
            $bulkEdit->forceFill(['status' => ProductBulkEdit::STATUS_CANCELLED, 'product_count' => 0])->save();
        }

        return $result;
    }

    /**
     * Apply the edit to the products of $query, saving $bulkEdit with one
     * history row per product that changed.
     */
    private function run(ProductBulkEdit $bulkEdit, Builder $query, User $user, array $result, bool $keepWhenEmpty = false): array
    {
        $storeId = (int) $bulkEdit->store_id;
        $changes = $bulkEdit->changes;

        DB::transaction(function () use ($bulkEdit, $query, $user, $storeId, $changes, $keepWhenEmpty, &$result) {
            $bulkEdit->save();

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
                if (!$keepWhenEmpty) {
                    $bulkEdit->delete();
                }
                return;
            }

            $bulkEdit->update(['product_count' => $result['updated']]);
            $result['bulk_edit'] = $bulkEdit;
        });

        return $result;
    }

    /**
     * Apply the scheduled edits whose start has come and restore those whose
     * end has come. Returns how many of each were processed.
     *
     * @return array{started: int, ended: int}
     */
    public function processDue(): array
    {
        $done = ['started' => 0, 'ended' => 0];

        ProductBulkEdit::where('status', ProductBulkEdit::STATUS_SCHEDULED)
            ->where('starts_at', '<=', now())
            ->orderBy('starts_at')
            ->get()
            ->each(function (ProductBulkEdit $edit) use (&$done) {
                try {
                    $this->applyScheduled($edit);
                    $done['started']++;
                } catch (\Throwable $e) {
                    report($e);
                }
            });

        ProductBulkEdit::where('status', ProductBulkEdit::STATUS_APPLIED)
            ->whereNull('reverted_at')
            ->whereNotNull('ends_at')
            ->where('ends_at', '<=', now())
            ->orderBy('ends_at')
            ->get()
            ->each(function (ProductBulkEdit $edit) use (&$done) {
                try {
                    $this->revert($edit);
                    $done['ended']++;
                } catch (\Throwable $e) {
                    report($e);
                }
            });

        return $done;
    }

    /**
     * Put back the values recorded before $bulkEdit. A field the seller has
     * changed again since the bulk edit is left alone (not overwritten).
     * A scheduled edit that has not started yet is simply cancelled.
     *
     * @return array{restored: int, conflicts: int, missing: int, cancelled: bool}
     */
    public function revert(ProductBulkEdit $bulkEdit): array
    {
        $result = ['restored' => 0, 'conflicts' => 0, 'missing' => 0, 'cancelled' => false];

        if ($bulkEdit->status === ProductBulkEdit::STATUS_SCHEDULED) {
            $bulkEdit->update(['status' => ProductBulkEdit::STATUS_CANCELLED]);
            $result['cancelled'] = true;
            return $result;
        }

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

            $bulkEdit->update(['reverted_at' => now(), 'status' => ProductBulkEdit::STATUS_REVERTED]);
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
