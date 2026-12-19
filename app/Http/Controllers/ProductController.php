<?php

namespace App\Http\Controllers;

use App\Events\ProductCreated;
use App\Models\Product;
use App\Models\Category;
use App\Models\ProductBulkEdit;
use App\Services\ProductBulkEditService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class ProductController extends BaseController
{
    /**
     * Display a listing of the products.
     */
    public function index(Request $request)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        // Base query for store products to calculate stats accurately
        $baseQuery = Product::where('store_id', $currentStoreId);
        
        $totalProducts = $baseQuery->count();
        $activeProducts = (clone $baseQuery)->where('is_active', true)->count();
        // Get low stock threshold from settings (default: 20)
        $lowStockThreshold = \App\Models\Setting::getSetting('low_stock_threshold', $user->id, $currentStoreId, 20);
        $lowStockProducts = (clone $baseQuery)->where('stock', '<=', $lowStockThreshold)->count();
        $totalValue = (clone $baseQuery)->get()->sum(function ($product) {
            return $product->price * $product->stock;
        });

        // Filtered query for listing
        $query = Product::with(['category', 'categories:id,name'])->where('store_id', $currentStoreId);
        
        if ($request->filled('category_id')) {
            $query->whereHas('categories', fn ($q) => $q->where('categories.id', $request->category_id));
        }
        
        $perPage = min((int) $request->input('per_page', 10), 200);
        $products = $query->orderBy('created_at', 'desc')->orderBy('id', 'desc')->paginate($perPage)->withQueryString();
        
        // Get categories for the filter dropdown
        $categories = Category::where('store_id', $currentStoreId)
                            ->where('is_active', true)
                            ->get();
        
        $taxes = \App\Models\Tax::where('store_id', $currentStoreId)
                            ->where('is_active', true)
                            ->get(['id', 'name', 'rate']);

        return Inertia::render('products/index', [
            'products' => $products,
            'categories' => $categories,
            'taxes' => $taxes,
            'filters' => $request->only(['category_id', 'per_page']),
            'stats' => [
                'total' => $totalProducts,
                'active' => $activeProducts,
                'lowStock' => $lowStockProducts,
                'totalValue' => $totalValue
            ]
        ]);
    }

    /**
     * Show the form for creating a new product.
     */
    public function create()
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        // Get categories for the current store
        $categories = Category::where('store_id', $currentStoreId)
                            ->where('is_active', true)
                            ->get();
        
        // Get taxes for the current store
        $taxes = \App\Models\Tax::where('store_id', $currentStoreId)
                            ->where('is_active', true)
                            ->get();
        
        return Inertia::render('products/create', [
            'categories' => $categories,
            'taxes' => $taxes,
            'existingVariants' => $this->existingVariants($currentStoreId),
        ]);
    }

    /**
     * Store a newly created product in storage.
     */
    public function store(Request $request)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        if (!$currentStoreId || !\App\Models\Store::where('id', $currentStoreId)->exists()) {
            return redirect()->back()->with('error', __('No active store found. Please create or select a store first.'));
        }

        if ($request->category_id === 'none' || empty($request->category_id)) {
            $request->merge(['category_id' => null]);
        }
        if ($request->tax_id === 'none' || empty($request->tax_id)) {
            $request->merge(['tax_id' => null]);
        }
        
        // Check if user can add more products to this store
        $productCheck = $user->canAddProductToStore($currentStoreId);
        if (!$productCheck['allowed']) {
            return redirect()->back()->with('error', $productCheck['message']);
        }
        
        // Validation
        $request->validate([
            'name' => 'required|string|max:255',
            'sku' => 'nullable|string|max:100',
            'description' => 'nullable|string',
            'specifications' => 'nullable|string',
            'details' => 'nullable|string',
            'price' => 'required|numeric|min:0',
            'sale_price' => 'nullable|numeric|min:0',
            'stock' => 'required|integer|min:0',
            'cover_image' => 'nullable|string',
            'images' => 'nullable|string',
            'category_id' => 'nullable|exists:categories,id',
            'category_ids' => 'nullable|array',
            'category_ids.*' => 'nullable|integer|exists:categories,id',
            'tax_id' => 'nullable|exists:taxes,id',
            'is_active' => 'nullable|boolean',
            'is_downloadable' => 'nullable|boolean',
            'downloadable_file' => 'nullable|string',
            'variants' => 'nullable|array',
            'custom_fields' => 'nullable|array',
        ]);

        if ($error = $this->salePriceError($request)) {
            return redirect()->back()->withInput()->with('error', $error);
        }
        
        $product = new Product();
        $product->name = $request->name;
        if (empty($request->sku)) {
            $product->sku = $this->generateAutoSku($request->name);
        } else {
            $product->sku = $request->sku;
        }
        $product->description = $request->description;
        $product->specifications = $request->specifications;
        $product->details = $request->details;
        $product->price = $request->price;
        $product->sale_price = $request->sale_price;
        $product->stock = $request->stock;
        $product->cover_image = $request->cover_image;
        $product->images = $request->images;
        $categoryIds = $this->resolveCategoryIds($request, $currentStoreId);
        $product->category_id = $categoryIds[0] ?? null;
        $product->tax_id = $request->tax_id;
        $product->store_id = $currentStoreId;
        $product->is_active = $request->has('is_active') ? $request->is_active : true;
        $product->is_downloadable = $request->has('is_downloadable') ? $request->is_downloadable : false;
        $product->downloadable_file = $request->downloadable_file;
        $product->variants = $request->variants;
        $product->custom_fields = $request->custom_fields;
        $product->save();
        
        $product->categories()->sync($categoryIds);

        // Dispatch ProductCreated event for webhooks
        ProductCreated::dispatch($product);
        
        return redirect()->route('products.index')->with('success', __('Product created successfully'));
    }

    /**
     * The promo price must be lower than the normal price; sellers used to put
     * the real price in the promo field. Returns a message, or null when valid.
     */
    private function salePriceError(\Illuminate\Http\Request $request): ?string
    {
        $sale = $request->input('sale_price');
        if ($sale === null || $sale === '' || (float) $sale <= 0) {
            return null;
        }

        return (float) $sale >= (float) $request->input('price')
            ? 'Le prix promo doit être inférieur au prix normal. Sans promotion, laissez ce champ vide.'
            : null;
    }

    /**
     * Distinct variants (name + values + images) already used by the store's
     * other products, most used first, so sellers can reuse them in one click.
     */
    private function existingVariants(int $storeId, ?int $exceptProductId = null): array
    {
        $groups = [];

        Product::where('store_id', $storeId)
            ->whereNotNull('variants')
            ->when($exceptProductId, fn ($query) => $query->where('id', '!=', $exceptProductId))
            ->orderByDesc('id')
            ->limit(600)
            ->get(['id', 'variants'])
            ->each(function ($product) use (&$groups) {
                foreach ((array) $product->variants as $variant) {
                    $name = trim((string) ($variant['name'] ?? ''));
                    $values = array_values(array_filter(array_map(fn ($value) => trim((string) $value), (array) ($variant['values'] ?? [])), fn ($value) => $value !== ''));
                    if ($name === '' || empty($values)) {
                        continue;
                    }

                    $key = mb_strtolower($name) . '|' . mb_strtolower(implode(',', $values));
                    if (!isset($groups[$key])) {
                        $groups[$key] = ['name' => $name, 'values' => $values, 'images' => [], 'count' => 0];
                    }
                    $groups[$key]['count']++;

                    $images = $variant['images'] ?? [];
                    if (is_array($images) && empty($groups[$key]['images'])) {
                        $groups[$key]['images'] = $images;
                    }
                }
            });

        usort($groups, fn ($a, $b) => $b['count'] <=> $a['count']);

        return array_slice(array_values($groups), 0, 40);
    }

    /**
     * Ordered, de-duplicated ids of the store's categories picked for a product
     * (the first one becomes its primary category_id). Falls back to the legacy
     * single category_id field.
     */
    private function resolveCategoryIds(Request $request, int $storeId): array
    {
        $requested = $request->input('category_ids');
        if (!is_array($requested)) {
            $requested = $request->category_id ? [$request->category_id] : [];
        }

        $requested = array_values(array_unique(array_filter(array_map('intval', $requested))));
        if (empty($requested)) {
            return [];
        }

        $valid = Category::where('store_id', $storeId)->whereIn('id', $requested)->pluck('id')->all();

        return array_values(array_filter($requested, fn ($id) => in_array($id, $valid, true)));
    }

    /**
     * Display the specified product.
     */
    public function show(string $id)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        $product = Product::with(['category', 'tax'])
                        ->where('store_id', $currentStoreId)
                        ->findOrFail($id);
        
        // Calculate dynamic stats for the product
        $orderItems = \App\Models\OrderItem::where('product_id', $product->id)->get();
        
        $stats = [
            'revenue' => $orderItems->sum('total_price'),
            'views' => 0, // Views tracking would need to be implemented separately
            'total_sold' => $orderItems->sum('quantity'),
            'total_orders' => $orderItems->count(),
        ];
        
        // Format revenue for display
        $stats['formatted_revenue'] = formatStoreCurrency($stats['revenue'], $user->id, $currentStoreId);
        
        return Inertia::render('products/show', [
            'product' => $product,
            'stats' => $stats
        ]);
    }

    /**
     * Show the form for editing the specified product.
     */
    public function edit(string $id)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        $product = Product::where('store_id', $currentStoreId)->findOrFail($id);
        
        // Get categories for the current store
        $categories = Category::where('store_id', $currentStoreId)
                            ->where('is_active', true)
                            ->get();
        
        // Get taxes for the current store
        $taxes = \App\Models\Tax::where('store_id', $currentStoreId)
                            ->where('is_active', true)
                            ->get();
        
        $product->setAttribute(
            'category_ids',
            $product->categories()->pluck('categories.id')->map(fn ($id) => (int) $id)->values()->all()
        );

        return Inertia::render('products/edit', [
            'product' => $product,
            'categories' => $categories,
            'taxes' => $taxes,
            'existingVariants' => $this->existingVariants($currentStoreId, $product->id),
        ]);
    }

    /**
     * Update the specified product in storage.
     */
    public function update(Request $request, string $id)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        if (!$currentStoreId || !\App\Models\Store::where('id', $currentStoreId)->exists()) {
            return redirect()->back()->with('error', __('No active store found. Please create or select a store first.'));
        }

        if ($request->category_id === 'none' || empty($request->category_id)) {
            $request->merge(['category_id' => null]);
        }
        if ($request->tax_id === 'none' || empty($request->tax_id)) {
            $request->merge(['tax_id' => null]);
        }
        
        $product = Product::where('store_id', $currentStoreId)->findOrFail($id);
        
        // Validation
        $request->validate([
            'name' => 'required|string|max:255',
            'sku' => 'nullable|string|max:100',
            'description' => 'nullable|string',
            'specifications' => 'nullable|string',
            'details' => 'nullable|string',
            'price' => 'required|numeric|min:0',
            'sale_price' => 'nullable|numeric|min:0',
            'stock' => 'required|integer|min:0',
            'cover_image' => 'nullable|string',
            'images' => 'nullable|string',
            'category_id' => 'nullable|exists:categories,id',
            'category_ids' => 'nullable|array',
            'category_ids.*' => 'nullable|integer|exists:categories,id',
            'tax_id' => 'nullable|exists:taxes,id',
            'is_active' => 'nullable|boolean',
            'is_downloadable' => 'nullable|boolean',
            'downloadable_file' => 'nullable|string',
            'variants' => 'nullable|array',
            'custom_fields' => 'nullable|array',
        ]);

        if ($error = $this->salePriceError($request)) {
            return redirect()->back()->withInput()->with('error', $error);
        }
        
        $product->name = $request->name;
        if (empty($request->sku)) {
            if (empty($product->sku)) {
                $product->sku = $this->generateAutoSku($request->name);
            }
        } else {
            $product->sku = $request->sku;
        }
        $product->description = $request->description ?? $product->description;
        $product->specifications = $request->specifications ?? $product->specifications;
        $product->details = $request->details ?? $product->details;
        $product->price = $request->price;
        $product->sale_price = $request->sale_price;
        $product->stock = $request->stock;
        $product->cover_image = $request->cover_image;
        $product->images = $request->images;
        $categoryIds = $this->resolveCategoryIds($request, $currentStoreId);
        $product->category_id = $categoryIds[0] ?? null;
        $product->tax_id = $request->tax_id;
        // Check plan limitations if trying to activate product
        $newIsActive = $request->has('is_active') ? $request->is_active : $product->is_active;
        if ($newIsActive && !$product->is_active) {
            $productCheck = $user->canAddProductToStore($currentStoreId);
            if (!$productCheck['allowed']) {
                return redirect()->back()->with('error', $productCheck['message']);
            }
        }
        
        $product->is_active = $newIsActive;
        $product->is_downloadable = $request->has('is_downloadable') ? $request->is_downloadable : $product->is_downloadable;
        $product->downloadable_file = $request->downloadable_file;
        $product->variants = $request->variants;
        $product->custom_fields = $request->custom_fields;
        $product->save();
        
        $product->categories()->sync($categoryIds);

        // Enforce plan limitations after save
        if ($newIsActive) {
            enforcePlanLimitations($user->fresh());
        }
        
        return redirect()->route('products.index')->with('success', __('Product updated successfully'));
    }

    /**
     * Remove the specified product from storage.
     */
    public function destroy(string $id)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        $product = Product::where('store_id', $currentStoreId)->findOrFail($id);
        $product->delete();
        
        return redirect()->route('products.index')->with('success', __('Product deleted successfully'));
    }
    
    /**
     * Export products data as CSV.
     */
    public function export(Request $request)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        
        $query = Product::with(['category', 'categories:id,name'])->where('store_id', $currentStoreId);
        
        if ($request->has('ids')) {
            $ids = explode(',', $request->ids);
            $query->whereIn('id', $ids);
        }
        if ($request->filled('category_id')) {
            $query->whereHas('categories', fn ($q) => $q->where('categories.id', $request->category_id));
        }
        
        $products = $query->get();
        
        $csvData = [];
        $csvData[] = ['Product Name', 'SKU', 'Category', 'Price', 'Sale Price', 'Stock', 'Variants', 'Status', 'Created Date'];
        
        foreach ($products as $product) {
            $variantDetails = 'No variants';
            if ($product->variants && is_array($product->variants) && count($product->variants) > 0) {
                $variantList = [];
                foreach ($product->variants as $variant) {
                    if (is_array($variant) && isset($variant['name'])) {
                        $variantList[] = $variant['name'] . (isset($variant['price']) ? ' (' . formatStoreCurrency($variant['price'], $user->id, $currentStoreId) . ')' : '');
                    }
                }
                $variantDetails = implode('; ', $variantList);
            }
            
            $csvData[] = [
                $product->name,
                $product->sku ?: 'Not set',
                $product->category ? $product->category->name : 'Uncategorized',
                formatStoreCurrency($product->price, $user->id, $currentStoreId),
                $product->sale_price ? formatStoreCurrency($product->sale_price, $user->id, $currentStoreId) : 'Not set',
                $product->stock,
                $variantDetails,
                $product->is_active ? 'Active' : 'Inactive',
                $product->created_at->format('Y-m-d H:i:s')
            ];
        }
        
        $filename = 'products-export-' . now()->format('Y-m-d') . '.csv';
        
        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
        ];
        
        $callback = function() use ($csvData) {
            $file = fopen('php://output', 'w');
            foreach ($csvData as $row) {
                fputcsv($file, $row);
            }
            fclose($file);
        };
        
        return response()->stream($callback, 200, $headers);
    }
    
    /**
     * Fix the "double UTF-8" mojibake that Excel/WooCommerce exports from
     * non-English WordPress sites commonly produce (é becomes "Ã©", a
     * leading BOM becomes "ï»¿", etc.), and strip a real BOM if present.
     */
    private function normalizeImportText($value): string
    {
        $value = (string) $value;

        if (str_contains($value, 'Ã') || str_contains($value, 'â€') || str_contains($value, "\xEF\xBF\xBD")) {
            $fixed = @mb_convert_encoding($value, 'ISO-8859-1', 'UTF-8');
            if ($fixed !== false && $fixed !== '' && mb_check_encoding($fixed, 'UTF-8')) {
                $value = $fixed;
            }
        }

        if (str_starts_with($value, "\xEF\xBB\xBF")) {
            $value = substr($value, 3);
        }

        return trim($value);
    }

    /**
     * Download a remote image (e.g. from a WooCommerce export) and host it
     * on this server via the media library, the same way an uploaded image
     * is stored. Returns null (without failing the whole import row) if the
     * source URL can't be fetched.
     */
    private function importImageFromUrl(string $url): ?string
    {
        try {
            \App\Services\DynamicStorageService::configureDynamicDisks();

            $mediaItem = \App\Models\MediaItem::create([
                'name' => basename(parse_url($url, PHP_URL_PATH) ?: '') ?: 'imported-image',
            ]);

            $media = $mediaItem->addMediaFromUrl($url)->toMediaCollection('images');
            $media->user_id = Auth::id();
            $media->save();

            return $media->getUrl();
        } catch (\Throwable $e) {
            \Log::warning('Product import: could not fetch image from ' . $url . ': ' . $e->getMessage());
            return null;
        }
    }

    /**
     * Resolve WooCommerce/generic CSV headers (with French aliases) to
     * column indexes. Returns null if the required Name column is missing.
     */
    private function resolveImportColumns(array $header): ?array
    {
        $headerMap = [];
        foreach ($header as $i => $label) {
            $headerMap[strtolower($this->normalizeImportText($label))] = $i;
        }

        $findColumn = function (array $aliases) use ($headerMap) {
            foreach ($aliases as $alias) {
                if (isset($headerMap[$alias])) {
                    return $headerMap[$alias];
                }
            }
            return null;
        };

        $cols = [
            'id' => $findColumn(['id']),
            'name' => $findColumn(['name', 'product name', 'nom']),
            'sku' => $findColumn(['sku', 'ugs']),
            'category' => $findColumn(['categories', 'category', 'catégories', 'catégorie']),
            'price' => $findColumn(['regular price', 'price', 'tarif régulier', 'tarif regulier', 'tarif normal', 'prix']),
            'salePrice' => $findColumn(['sale price', 'tarif promo', 'prix promo']),
            'stock' => $findColumn(['stock', 'stock quantity', 'quantity']),
            'status' => $findColumn(['published', 'status', 'publié', 'publie']),
            'description' => $findColumn(['description', 'short description', 'description courte']),
            'images' => $findColumn(['images', 'image']),
        ];

        return $cols['name'] === null ? null : $cols;
    }

    /**
     * Process a single CSV row into a created/updated product. Returns true
     * if a product was created or updated, false if the row was skipped
     * (blank name, or a WooCommerce trashed/duplicate marker).
     */
    private function processImportRow(array $row, array $cols, int $currentStoreId): bool
    {
        $get = fn (?int $col) => $col !== null ? $this->normalizeImportText($row[$col] ?? '') : '';

        $name = $get($cols['name']);
        if (empty($name)) return false;

        // WooCommerce marks trashed/duplicate items with -1 in the
        // Published column — these shouldn't reappear in the new store.
        $rawStatus = $cols['status'] !== null ? trim((string) ($row[$cols['status']] ?? '')) : '';
        if ($rawStatus === '-1') return false;

        $sku = $get($cols['sku']);
        if (strtolower($sku) === 'not set') $sku = '';

        // WooCommerce exports frequently reuse the same Name across many
        // distinct listings (e.g. a brand name used for every pair of
        // shoes) with no SKU at all. Falling back to matching by Name
        // would silently merge every same-named row into one product —
        // use the source row's own ID instead, when present, so each
        // row always maps to its own product.
        $hasReliableId = !empty($sku);
        if (empty($sku)) {
            $wooId = $get($cols['id']);
            if ($wooId !== '') {
                $sku = 'WC-' . $wooId;
                $hasReliableId = true;
            }
        }

        $categoryName = $get($cols['category']);
        // WooCommerce separates multiple categories with a comma and
        // hierarchy with " > " — keep just the leaf of the first one.
        if (str_contains($categoryName, ',')) {
            $categoryName = trim(explode(',', $categoryName)[0]);
        }
        if (str_contains($categoryName, '>')) {
            $parts = explode('>', $categoryName);
            $categoryName = trim(end($parts));
        }

        $priceStr = $get($cols['price']) ?: '0';
        $salePriceStr = $get($cols['salePrice']);
        $stockStr = $get($cols['stock']) ?: '0';
        $statusStr = $get($cols['status']) ?: 'active';
        $description = $get($cols['description']);
        $imagesRaw = $get($cols['images']);

        // Clean numbers (extract float from string like "$1,234.56" -> 1234.56)
        $price = (float) filter_var($priceStr, FILTER_SANITIZE_NUMBER_FLOAT, FILTER_FLAG_ALLOW_FRACTION);
        $salePrice = in_array(strtolower($salePriceStr), ['', 'not set'], true)
                        ? null
                        : (float) filter_var($salePriceStr, FILTER_SANITIZE_NUMBER_FLOAT, FILTER_FLAG_ALLOW_FRACTION);
        $stock = (int) filter_var($stockStr, FILTER_SANITIZE_NUMBER_INT);
        // Many WooCommerce stores never enable per-product stock tracking,
        // so the export column is blank or 0 for every row — treat that as
        // "unknown" rather than "out of stock" so imported products aren't
        // unsellable by default.
        if ($stock <= 0) {
            $stock = 10;
        }

        $status = in_array(strtolower($statusStr), ['0', 'no', 'false', 'inactive', 'draft', 'private'], true) ? 0 : 1;

        $categoryId = null;
        if (!empty($categoryName) && strtolower($categoryName) !== 'uncategorized') {
            $category = Category::firstOrCreate(
                ['store_id' => $currentStoreId, 'name' => $categoryName],
                ['slug' => Category::generateUniqueSlug($categoryName, $currentStoreId), 'is_active' => true]
            );
            $categoryId = $category->id;
        }

        // Download each image so it's hosted on this server, independent
        // of the source site — stored the same way as a normal upload
        // (comma-separated URLs, same convention the picker uses).
        $coverImage = null;
        $images = null;
        if (!empty($imagesRaw)) {
            $sourceUrls = array_values(array_filter(
                array_map('trim', explode(',', $imagesRaw)),
                fn ($url) => filter_var($url, FILTER_VALIDATE_URL)
            ));
            $importedUrls = [];
            foreach ($sourceUrls as $sourceUrl) {
                $importedUrl = $this->importImageFromUrl($sourceUrl);
                if ($importedUrl) {
                    $importedUrls[] = $importedUrl;
                }
            }
            if (!empty($importedUrls)) {
                $coverImage = $importedUrls[0];
                if (count($importedUrls) > 1) {
                    $images = implode(',', array_slice($importedUrls, 1));
                }
            }
        }

        // Find existing product: by SKU when we have a reliable one (real
        // SKU or the row's own WooCommerce ID). Only fall back to
        // matching by Name when the row has no reliable identifier at
        // all — otherwise same-named rows (common in WooCommerce
        // exports) would collapse into a single product.
        $product = null;
        if (!empty($sku)) {
            $product = Product::where('store_id', $currentStoreId)
                ->where('sku', $sku)
                ->first();
        }

        if (!$product && !$hasReliableId) {
            $product = Product::where('store_id', $currentStoreId)
                ->where('name', trim($name))
                ->first();
        }

        // If we still don't have an SKU, generate one now
        if (empty($sku)) {
            $sku = strtoupper(\Illuminate\Support\Str::random(8));
        }

        $fields = [
            'name' => $name,
            'category_id' => $categoryId,
            'price' => $price,
            'sale_price' => $salePrice,
            'stock' => $stock,
            'is_active' => $status,
        ];
        if ($description !== '') $fields['description'] = $description;
        if ($coverImage !== null) $fields['cover_image'] = $coverImage;
        if ($images !== null) $fields['images'] = $images;

        if ($product) {
            $product->update($fields);
            if ($categoryId) {
                $product->categories()->sync([$categoryId]);
            }
        } else {
            $fields['store_id'] = $currentStoreId;
            $fields['sku'] = $sku;
            $fields['slug'] = \Illuminate\Support\Str::slug($name) . '-' . \Illuminate\Support\Str::random(4);
            Product::create($fields);
        }

        return true;
    }

    /**
     * Path (relative to the local disk) where a given import's temp CSV is
     * stored. Prefixed with the uploading user's id so importChunk() can
     * refuse to process a file it doesn't own.
     */
    private function importFilePath(int $userId, string $importId): string
    {
        return 'imports/' . $userId . '_' . $importId . '.csv';
    }

    /**
     * Step 1 of the chunked import: store the uploaded CSV and report how
     * many data rows it has, without processing any of them yet. Splitting
     * this from the actual row processing (which can download dozens of
     * images) avoids the request timing out on shared hosting, where the
     * web server enforces its own connection timeout Laravel can't extend.
     */
    public function importStart(\Illuminate\Http\Request $request)
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt|max:20480',
        ]);

        $user = Auth::user();
        $file = $request->file('file');

        $handle = fopen($file->path(), 'r');
        $header = fgetcsv($handle);
        if (!$header || $this->resolveImportColumns($header) === null) {
            fclose($handle);
            return response()->json(['message' => __('The CSV must have a "Name" column.')], 422);
        }

        $total = 0;
        while (($row = fgetcsv($handle)) !== false) {
            $total++;
        }
        fclose($handle);

        $importId = (string) \Illuminate\Support\Str::uuid();
        \Illuminate\Support\Facades\Storage::disk('local')
            ->putFileAs('imports', $file, $user->id . '_' . $importId . '.csv');

        return response()->json([
            'import_id' => $importId,
            'total' => $total,
        ]);
    }

    /**
     * Step 2 of the chunked import: process a small batch of rows from the
     * previously stored CSV and report progress. Called repeatedly by the
     * frontend until done — each call stays well within any request
     * timeout since it only downloads images for a handful of rows.
     */
    public function importChunk(\Illuminate\Http\Request $request)
    {
        $request->validate([
            'import_id' => 'required|string',
            'offset' => 'required|integer|min:0',
            'limit' => 'nullable|integer|min:1|max:20',
        ]);

        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);
        $limit = (int) ($request->input('limit') ?: 5);
        $path = $this->importFilePath($user->id, $request->input('import_id'));
        $disk = \Illuminate\Support\Facades\Storage::disk('local');

        if (!$disk->exists($path)) {
            return response()->json(['message' => __('Import session not found or expired.')], 404);
        }

        $handle = fopen($disk->path($path), 'r');
        $header = fgetcsv($handle);
        $cols = $header ? $this->resolveImportColumns($header) : null;

        if ($cols === null) {
            fclose($handle);
            $disk->delete($path);
            return response()->json(['message' => __('Invalid CSV file.')], 422);
        }

        $offset = (int) $request->input('offset');
        for ($i = 0; $i < $offset; $i++) {
            if (fgetcsv($handle) === false) break;
        }

        $rowsRead = 0;
        $successCount = 0;
        while ($rowsRead < $limit && ($row = fgetcsv($handle)) !== false) {
            $rowsRead++;
            if ($this->processImportRow($row, $cols, $currentStoreId)) {
                $successCount++;
            }
        }

        $done = $rowsRead < $limit;
        fclose($handle);

        if ($done) {
            $disk->delete($path);
        }

        return response()->json([
            'rows_read' => $rowsRead,
            'success_count' => $successCount,
            'done' => $done,
        ]);
    }
    
    /**
     * Handle bulk actions for products.
     *
     * The selection is either a list of ids, or every product matching the
     * list's filter (select_all + filter_category_id, empty = whole store).
     * Every action but delete is recorded in the bulk-edit history so it
     * can be restored later.
     */
    public function bulkAction(Request $request, ProductBulkEditService $bulkEdits)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);

        $request->validate([
            'action' => 'required|string|in:delete,activate,deactivate,move_category,edit',
            'select_all' => 'sometimes|boolean',
            'filter_category_id' => 'nullable|integer',
            'ids' => 'required_unless:select_all,true|array',
            'ids.*' => 'integer',
            'category_id' => 'required_if:action,move_category|nullable|integer',
            'label' => 'nullable|string|max:120',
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
        ]);

        if (($request->input('changes.sale_price.mode') === 'percent_off') && (float) $request->input('changes.sale_price.value') >= 100) {
            return redirect()->back()->with('error', __('La réduction doit être inférieure à 100 %.'));
        }
        if (in_array($request->input('changes.price.mode'), ['decrease_percent'], true) && (float) $request->input('changes.price.value') >= 100) {
            return redirect()->back()->with('error', __('La baisse doit être inférieure à 100 %.'));
        }

        $action = $request->action;

        if ($action === 'delete' && !$user->can('delete-products')) {
            return redirect()->back()->with('error', __('You do not have permission to delete products.'));
        }

        $query = Product::where('store_id', $currentStoreId);
        if ($request->boolean('select_all')) {
            if ($request->filled('filter_category_id')) {
                $query->whereHas('categories', fn ($q) => $q->where('categories.id', $request->filter_category_id));
            }
        } else {
            $query->whereIn('id', $request->ids ?? []);
        }

        $count = (clone $query)->count();
        if ($count === 0) {
            return redirect()->back()->with('error', __('No products selected or you do not have permission.'));
        }

        if ($action === 'delete') {
            foreach ((clone $query)->get() as $product) {
                if ($product->cover_image) {
                    \Storage::disk('public')->delete($product->cover_image);
                }
                if ($product->images) {
                    $images = is_array($product->images) ? $product->images : json_decode($product->images, true);
                    if (is_array($images)) {
                        foreach ($images as $img) {
                            \Storage::disk('public')->delete($img);
                        }
                    }
                }
                $product->delete();
            }
            return redirect()->back()->with('success', __(':count products deleted successfully.', ['count' => $count]));
        }

        if ($action === 'move_category') {
            $category = \App\Models\Category::where('id', $request->category_id)
                ->where('store_id', $currentStoreId)
                ->first();

            if (!$category) {
                return redirect()->back()->with('error', __('Invalid category selected.'));
            }
        }

        $changes = match ($action) {
            'activate' => ['is_active' => ['mode' => 'set', 'value' => true]],
            'deactivate' => ['is_active' => ['mode' => 'set', 'value' => false]],
            'move_category' => ['categories' => ['mode' => 'replace', 'ids' => [(int) $request->category_id]]],
            'edit' => $request->input('changes', []),
        };

        $result = $bulkEdits->apply($query, $changes, $currentStoreId, $user, $request->input('label'));

        if ($result['updated'] === 0 && $result['skipped_sale'] === 0 && $result['skipped_activation'] === 0) {
            return redirect()->back()->with('success', __('Aucun changement : les produits avaient déjà ces valeurs.'));
        }

        $message = __(':count produit(s) modifié(s). Vous pouvez annuler depuis l\'historique des modifications groupées.', ['count' => $result['updated']]);
        if ($result['skipped_sale'] > 0) {
            $message .= ' ' . __(':count produit(s) ignoré(s) pour le prix promo (prix normal déjà inférieur ou égal).', ['count' => $result['skipped_sale']]);
        }
        if ($result['skipped_activation'] > 0) {
            $message .= ' ' . __(':count produit(s) non activé(s) : limite de produits de votre plan atteinte.', ['count' => $result['skipped_activation']]);
        }

        return redirect()->back()->with('success', $message);
    }

    /**
     * History of bulk edits for the current store.
     */
    public function bulkEdits()
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);

        $edits = ProductBulkEdit::with('user:id,name')
            ->where('store_id', $currentStoreId)
            ->latest()
            ->paginate(20);

        $categories = Category::where('store_id', $currentStoreId)->pluck('name', 'id');
        $taxes = \App\Models\Tax::where('store_id', $currentStoreId)->pluck('name', 'id');

        return Inertia::render('products/bulk-edits', [
            'edits' => $edits,
            'categoryNames' => $categories,
            'taxNames' => $taxes,
        ]);
    }

    /**
     * Restore the values the products had before a bulk edit.
     */
    public function revertBulkEdit($id, ProductBulkEditService $bulkEdits)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);

        $edit = ProductBulkEdit::where('store_id', $currentStoreId)->findOrFail($id);

        if ($edit->reverted_at) {
            return redirect()->back()->with('error', __('Cette modification a déjà été annulée.'));
        }

        $result = $bulkEdits->revert($edit);

        $message = __(':count produit(s) restauré(s).', ['count' => $result['restored']]);
        if ($result['conflicts'] > 0) {
            $message .= ' ' . __(':count produit(s) modifié(s) entre-temps : ces valeurs n\'ont pas été écrasées.', ['count' => $result['conflicts']]);
        }
        if ($result['missing'] > 0) {
            $message .= ' ' . __(':count produit(s) supprimé(s) depuis.', ['count' => $result['missing']]);
        }

        return redirect()->back()->with('success', $message);
    }

    /**
     * Generate a unique SKU automatically.
     */
    private function generateAutoSku(string $name): string
    {
        $initials = '';
        $words = explode(' ', $name);
        foreach ($words as $word) {
            $initials .= substr($word, 0, 1);
        }
        $initials = preg_replace('/[^A-Za-z0-9]/', '', $initials);
        $initials = strtoupper(substr($initials, 0, 3));
        if (empty($initials)) {
            $initials = 'PROD';
        }
        
        do {
            $sku = $initials . '-' . strtoupper(\Illuminate\Support\Str::random(6));
        } while (Product::where('sku', $sku)->exists());

        return $sku;
    }

    /**
     * Duplicate a product.
     */
    public function duplicate($id)
    {
        $user = Auth::user();
        $currentStoreId = getCurrentStoreId($user);

        $product = Product::where('store_id', $currentStoreId)->findOrFail($id);
        
        $newProduct = $product->replicate();
        $newProduct->name = $product->name . ' (' . __('Copie') . ')';
        $newProduct->sku = $product->sku ? $product->sku . '-COPY-' . strtoupper(\Illuminate\Support\Str::random(4)) : null;
        $newProduct->created_at = now();
        $newProduct->updated_at = now();
        $newProduct->save();

        return redirect()->back()->with('success', __('Produit dupliqué avec succès.'));
    }
}
