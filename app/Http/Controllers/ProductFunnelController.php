<?php

namespace App\Http\Controllers;

use App\Models\Currency;
use App\Models\FunnelBlock;
use App\Models\Product;
use App\Models\ProductFunnel;
use App\Models\Store;
use App\Models\StoreConfiguration;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class ProductFunnelController extends Controller
{
    // ─── Helpers ──────────────────────────────────────────────────────────

    private function getStore(int $storeId): Store
    {
        $user = Auth::user();
        $query = Store::where('id', $storeId);

        if ($user->type === 'company') {
            $query->where('user_id', $user->id);
        } elseif ($user->created_by) {
            $query->where('user_id', $user->created_by);
        } else {
            $query->where('user_id', $user->id);
        }

        return $query->firstOrFail();
    }

    private function resolveCurrencySymbol(Store $store): string
    {
        $userId = $store->user_id;
        $storeSettings = $userId ? settings($userId, $store->id) : [];
        $userSettings = $userId ? settings($userId) : [];
        $code = $storeSettings['defaultCurrency'] ?? $userSettings['defaultCurrency'] ?? 'XOF';
        $currency = Currency::where('code', $code)->first();
        return $currency?->symbol ?: 'FCFA';
    }

    private function sanitizeCustomCss(?string $css): ?string
    {
        if ($css === null || trim($css) === '') {
            return null;
        }
        // Prevent </style> breakout, script tags, or legacy IE expression() injection
        $clean = preg_replace('/<\s*\/?\s*(style|script)[^>]*>/i', '', $css);
        $clean = preg_replace('/expression\s*\(/i', '', $clean ?? '');
        $clean = preg_replace('/@import\b/i', '', $clean ?? '');
        return trim($clean ?? '');
    }

    // ─── CRUD ─────────────────────────────────────────────────────────────

    public function index(int $storeId)
    {
        $store = $this->getStore($storeId);

        $funnels = ProductFunnel::where('store_id', $store->id)
            ->with('product:id,name,cover_image,price,sale_price')
            ->withCount('blocks')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn($f) => [
                'id'              => $f->id,
                'name'            => $f->name,
                'slug'            => $f->slug,
                'status'          => $f->status,
                'template'        => $f->settings['template'] ?? null,
                'blocks_count'    => $f->blocks_count,
                'product'         => $f->product ? [
                    'id'          => $f->product->id,
                    'name'        => $f->product->name,
                    'cover_image' => $f->product->cover_image,
                    'price'       => $f->product->price,
                    'sale_price'  => $f->product->sale_price,
                ] : null,
                'views_count'     => $f->views_count,
                'clicks_count'    => $f->clicks_count,
                'orders_count'    => $f->orders_count,
                'conversion_rate' => $f->conversion_rate,
                'public_url'      => $f->public_url,
                'created_at'      => $f->created_at->toISOString(),
            ]);

        // Check if user can create more funnels
        $canCreate = ProductFunnel::canCreateForStore($store);
        $user = Auth::user();
        $maxFunnels = $user->plan?->max_funnels ?? 1;

        return Inertia::render('stores/funnels/index', [
            'store'       => ['id' => $store->id, 'name' => $store->name, 'slug' => $store->slug],
            'funnels'     => $funnels,
            'can_create'  => $canCreate,
            'max_funnels' => $maxFunnels,
        ]);
    }

    public function create(int $storeId)
    {
        $store = $this->getStore($storeId);

        if (!ProductFunnel::canCreateForStore($store)) {
            return redirect()->route('stores.funnels.index', $storeId)
                ->with('error', 'Vous avez atteint la limite de funnels pour votre plan.');
        }

        $products = Product::where('store_id', $store->id)
            ->where('is_active', true)
            ->select('id', 'name', 'cover_image', 'price', 'sale_price')
            ->orderBy('name')
            ->get();

        return Inertia::render('stores/funnels/create', [
            'store'     => ['id' => $store->id, 'name' => $store->name, 'slug' => $store->slug],
            'products'  => $products,
            'templates' => FunnelBlock::getTemplates(),
        ]);
    }

    public function store(Request $request, int $storeId)
    {
        $store = $this->getStore($storeId);

        if (!ProductFunnel::canCreateForStore($store)) {
            return back()->withErrors(['error' => 'Limite de funnels atteinte.']);
        }

        $templateKeys = array_column(FunnelBlock::getTemplates(), 'key');

        $validated = $request->validate([
            'name'       => 'required|string|max:255',
            'product_id' => 'required|exists:products,id',
            'slug'       => 'nullable|string|max:100|regex:/^[a-z0-9\-]+$/',
            'template'   => ['nullable', 'string', Rule::in($templateKeys)],
        ]);

        // Validate product belongs to this store
        $product = Product::where('id', $validated['product_id'])
            ->where('store_id', $store->id)
            ->firstOrFail();

        $slug = $validated['slug'] ?: Str::slug($validated['name']);
        $slug = $this->makeUniqueSlug($store->id, $slug ?: 'tunnel');

        $templateKey = $validated['template'] ?? 'youcan_cod';
        $currencySymbol = $this->resolveCurrencySymbol($store);
        $templateData = FunnelBlock::buildTemplateData($templateKey, $product, $currencySymbol, $store->phone);

        $funnel = ProductFunnel::create([
            'store_id'   => $store->id,
            'product_id' => $product->id,
            'name'       => $validated['name'],
            'slug'       => $slug,
            'status'     => 'draft',
            'seo_title'  => $product->name,
            'settings'   => $templateData['settings'],
        ]);

        foreach ($templateData['blocks'] as $index => $block) {
            FunnelBlock::create([
                'funnel_id'  => $funnel->id,
                'type'       => $block['type'],
                'sort_order' => $index + 1,
                'is_visible' => true,
                'settings'   => $block['settings'],
            ]);
        }

        return redirect()->route('stores.funnels.edit', [$storeId, $funnel->id])
            ->with('success', 'Tunnel créé avec succès.');
    }

    public function edit(int $storeId, int $funnelId)
    {
        $store  = $this->getStore($storeId);
        $funnel = ProductFunnel::where('store_id', $store->id)
            ->with(['product.reviews' => fn($q) => $q->where('is_approved', true)->latest()->limit(6)->with('customer:id,first_name,last_name'), 'blocks'])
            ->findOrFail($funnelId);

        $product = $funnel->product;
        $configuration = StoreConfiguration::getConfiguration($store->id);
        $currencySymbol = $this->resolveCurrencySymbol($store);

        $approvedReviews = $product ? $product->reviews : collect();
        $avgRating = $approvedReviews->count() > 0 ? round((float) $approvedReviews->avg('rating'), 1) : 4.9;

        return Inertia::render('stores/funnels/builder', [
            'store' => [
                'id'            => $store->id,
                'name'          => $store->name,
                'slug'          => $store->slug,
                'theme'         => $store->theme,
                'phone'         => $store->phone,
                'logo'          => $configuration['logo'] ?? '',
                'primary_color' => $configuration['primary_color'] ?? '',
            ],
            'funnel' => [
                'id'              => $funnel->id,
                'name'            => $funnel->name,
                'slug'            => $funnel->slug,
                'status'          => $funnel->status,
                'seo_title'       => $funnel->seo_title,
                'seo_description' => $funnel->seo_description,
                'custom_css'      => $funnel->custom_css,
                'settings'        => $funnel->settings ?? [],
                'views_count'     => $funnel->views_count,
                'clicks_count'    => $funnel->clicks_count,
                'orders_count'    => $funnel->orders_count,
                'conversion_rate' => $funnel->conversion_rate,
                'public_url'      => $funnel->public_url,
                'blocks'          => $funnel->blocks->map(fn($b) => [
                    'id'         => $b->id,
                    'type'       => $b->type,
                    'sort_order' => $b->sort_order,
                    'is_visible' => $b->is_visible,
                    'settings'   => $b->settings ?? FunnelBlock::getDefaultSettings($b->type),
                ]),
            ],
            'product' => $product ? [
                'id'             => $product->id,
                'name'           => $product->name,
                'description'    => $product->description,
                'price'          => (float) $product->price,
                'sale_price'     => $product->sale_price ? (float) $product->sale_price : null,
                'cover_image'    => $product->cover_image,
                'images'         => $product->images,
                'variants'       => $product->variants ?? [],
                'stock'          => $product->stock,
                'average_rating' => $avgRating,
                'reviews_count'  => $approvedReviews->count(),
                'reviews'        => $approvedReviews->map(fn($r) => [
                    'name'     => trim(($r->customer?->first_name ?? '') . ' ' . ($r->customer?->last_name ?? '')) ?: 'Client vérifié',
                    'rating'   => (int) $r->rating,
                    'text'     => $r->content ?: $r->title ?: '',
                    'verified' => true,
                ])->values(),
            ] : null,
            'block_types'    => FunnelBlock::getAvailableTypes(),
            'block_defaults' => FunnelBlock::getAllDefaultSettings(),
            'templates'      => FunnelBlock::getTemplatesWithBlocks($product, $currencySymbol, $store->phone),
        ]);
    }

    public function update(Request $request, int $storeId, int $funnelId)
    {
        $store  = $this->getStore($storeId);
        $funnel = ProductFunnel::where('store_id', $store->id)->findOrFail($funnelId);

        $allowedBlockTypes = array_keys(FunnelBlock::getAvailableTypes());

        $validated = $request->validate([
            'name'                => 'required|string|max:255',
            'slug'                => 'required|string|max:100|regex:/^[a-z0-9\-]+$/',
            'seo_title'           => 'nullable|string|max:255',
            'seo_description'     => 'nullable|string|max:500',
            'custom_css'          => 'nullable|string|max:20000',
            'settings'            => 'nullable|array',
            'blocks'              => 'nullable|array',
            'blocks.*.id'         => 'nullable|integer',
            'blocks.*.type'       => ['required', 'string', Rule::in($allowedBlockTypes)],
            'blocks.*.sort_order' => 'required|integer',
            'blocks.*.is_visible' => 'boolean',
            'blocks.*.settings'   => 'nullable|array',
        ]);

        // Ensure slug is unique for this store (excluding current funnel)
        $slug = $validated['slug'];
        $existingSlug = ProductFunnel::where('store_id', $store->id)
            ->where('slug', $slug)
            ->where('id', '!=', $funnel->id)
            ->exists();

        if ($existingSlug) {
            $slug = $this->makeUniqueSlug($store->id, $slug, $funnel->id);
        }

        $funnel->update([
            'name'            => $validated['name'],
            'slug'            => $slug,
            'seo_title'       => $validated['seo_title'] ?? null,
            'seo_description' => $validated['seo_description'] ?? null,
            'custom_css'      => $this->sanitizeCustomCss($validated['custom_css'] ?? null),
            'settings'        => $validated['settings'] ?? $funnel->settings,
        ]);

        // Sync blocks
        if (isset($validated['blocks'])) {
            $incomingIds = [];

            foreach ($validated['blocks'] as $blockData) {
                $settingsPayload = !empty($blockData['settings'])
                    ? $blockData['settings']
                    : FunnelBlock::getDefaultSettings($blockData['type']);

                if (!empty($blockData['id'])) {
                    $block = FunnelBlock::where('funnel_id', $funnel->id)
                        ->find($blockData['id']);
                    if ($block) {
                        $block->update([
                            'sort_order' => $blockData['sort_order'],
                            'is_visible' => $blockData['is_visible'] ?? true,
                            'settings'   => $settingsPayload,
                        ]);
                        $incomingIds[] = $block->id;
                        continue;
                    }
                }

                $block = FunnelBlock::create([
                    'funnel_id'  => $funnel->id,
                    'type'       => $blockData['type'],
                    'sort_order' => $blockData['sort_order'],
                    'is_visible' => $blockData['is_visible'] ?? true,
                    'settings'   => $settingsPayload,
                ]);
                $incomingIds[] = $block->id;
            }

            // Remove blocks that were deleted
            FunnelBlock::where('funnel_id', $funnel->id)
                ->whereNotIn('id', $incomingIds)
                ->delete();
        }

        return back()->with('success', 'Tunnel sauvegardé.');
    }

    public function duplicate(int $storeId, int $funnelId)
    {
        $store = $this->getStore($storeId);

        if (!ProductFunnel::canCreateForStore($store)) {
            return back()->with('error', 'Vous avez atteint la limite de tunnels pour votre plan.');
        }

        $source = ProductFunnel::where('store_id', $store->id)
            ->with('blocks')
            ->findOrFail($funnelId);

        $copy = ProductFunnel::create([
            'store_id'        => $store->id,
            'product_id'      => $source->product_id,
            'name'            => $source->name . ' (Copie)',
            'slug'            => $this->makeUniqueSlug($store->id, $source->slug . '-copie'),
            'status'          => 'draft',
            'seo_title'       => $source->seo_title,
            'seo_description' => $source->seo_description,
            'favicon'         => $source->favicon,
            'custom_css'      => $source->custom_css,
            'settings'        => $source->settings,
        ]);

        foreach ($source->blocks as $block) {
            FunnelBlock::create([
                'funnel_id'  => $copy->id,
                'type'       => $block->type,
                'sort_order' => $block->sort_order,
                'is_visible' => $block->is_visible,
                'settings'   => $block->settings,
            ]);
        }

        return redirect()->route('stores.funnels.edit', [$storeId, $copy->id])
            ->with('success', 'Tunnel dupliqué avec succès.');
    }

    public function publish(Request $request, int $storeId, int $funnelId)
    {
        $store  = $this->getStore($storeId);
        $funnel = ProductFunnel::where('store_id', $store->id)->findOrFail($funnelId);

        $newStatus = $funnel->status === 'published' ? 'draft' : 'published';
        $funnel->update(['status' => $newStatus]);

        return back()->with('success', $newStatus === 'published'
            ? 'Tunnel publié avec succès !'
            : 'Tunnel dépublié.');
    }

    public function destroy(int $storeId, int $funnelId)
    {
        $store  = $this->getStore($storeId);
        $funnel = ProductFunnel::where('store_id', $store->id)->findOrFail($funnelId);
        $funnel->delete();

        return redirect()->route('stores.funnels.index', $storeId)
            ->with('success', 'Tunnel supprimé.');
    }

    // ─── Add a block ──────────────────────────────────────────────────────

    public function addBlock(Request $request, int $storeId, int $funnelId)
    {
        $store  = $this->getStore($storeId);
        $funnel = ProductFunnel::where('store_id', $store->id)->findOrFail($funnelId);

        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in(array_keys(FunnelBlock::getAvailableTypes()))],
        ]);

        $maxOrder = FunnelBlock::where('funnel_id', $funnel->id)->max('sort_order') ?? 0;

        $block = FunnelBlock::create([
            'funnel_id'  => $funnel->id,
            'type'       => $validated['type'],
            'sort_order' => $maxOrder + 1,
            'is_visible' => true,
            'settings'   => FunnelBlock::getDefaultSettings($validated['type']),
        ]);

        return response()->json([
            'block' => [
                'id'         => $block->id,
                'type'       => $block->type,
                'sort_order' => $block->sort_order,
                'is_visible' => $block->is_visible,
                'settings'   => $block->settings,
            ],
        ]);
    }

    // ─── Private Helpers ──────────────────────────────────────────────────

    private function makeUniqueSlug(int $storeId, string $slug, ?int $excludeId = null): string
    {
        $base    = $slug;
        $counter = 1;

        while (true) {
            $query = ProductFunnel::where('store_id', $storeId)->where('slug', $slug);
            if ($excludeId) $query->where('id', '!=', $excludeId);
            if (!$query->exists()) break;
            $slug = $base . '-' . $counter++;
        }

        return $slug;
    }
}
