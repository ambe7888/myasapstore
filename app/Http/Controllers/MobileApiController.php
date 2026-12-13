<?php

namespace App\Http\Controllers;

use App\Events\OrderStatusChanged;
use App\Models\Order;
use App\Models\Product;
use App\Models\Shipping;
use App\Models\Store;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/** JSON API for the seller mobile app (see routes/mobile.php). */
class MobileApiController extends Controller
{
    /** The store the app is currently managing: X-Store-Id header, limited to the seller's own stores. */
    private function store(): Store
    {
        $user = Auth::user();
        $id = request()->header('X-Store-Id') ?: getCurrentStoreId($user);

        return Store::where('id', $id)->where('user_id', $user->id)->firstOrFail();
    }

    public function stores()
    {
        return response()->json(Store::where('user_id', Auth::id())->orderBy('name')->get()->map(fn ($s) => $this->storePayload($s)));
    }

    // ─── Products ─────────────────────────────────────────────────────────

    private function productRules(): array
    {
        return [
            'name'        => 'required|string|max:255',
            'description' => 'nullable|string',
            'price'       => 'required|numeric|min:0',
            'sale_price'  => 'nullable|numeric|min:0',
            'stock'       => 'required|integer|min:0',
            'category_id' => 'nullable|integer',
            'is_active'   => 'nullable|boolean',
            'image'       => 'nullable|image|mimes:jpg,jpeg,png,webp|max:5120',
        ];
    }

    /** Saves an uploaded photo and returns the cover_image path the storefront expects. */
    private function saveImage(Request $request, array &$data): void
    {
        if ($request->hasFile('image')) {
            $data['cover_image'] = '/storage/' . $request->file('image')->store('products', 'public');
        }
        unset($data['image']);
    }

    private function categoryIdFor(Store $store, $id): ?int
    {
        return $id && \App\Models\Category::where('store_id', $store->id)->where('id', $id)->exists() ? (int) $id : null;
    }

    public function product($id)
    {
        return response()->json(Product::where('store_id', $this->store()->id)->findOrFail($id, ['id', 'name', 'description', 'price', 'sale_price', 'stock', 'category_id', 'cover_image', 'is_active']));
    }

    public function storeProduct(Request $request)
    {
        $store = $this->store();
        $check = Auth::user()->canAddProductToStore($store->id);
        if (!$check['allowed']) {
            return response()->json(['message' => $check['message']], 403);
        }

        $data = $request->validate($this->productRules());
        $data['category_id'] = $this->categoryIdFor($store, $data['category_id'] ?? null);
        $data['store_id'] = $store->id;
        $data['is_active'] = $data['is_active'] ?? true;
        $data['sku'] = strtoupper(Str::random(3)) . '-' . strtoupper(Str::random(6));
        $this->saveImage($request, $data);

        return response()->json(Product::create($data), 201);
    }

    public function updateProduct(Request $request, $id)
    {
        $store = $this->store();
        $product = Product::where('store_id', $store->id)->findOrFail($id);

        // Partial updates (hide/show, stock) send only the fields they change.
        $rules = collect($this->productRules())->map(fn ($r, $k) => $request->has($k) ? $r : 'sometimes|' . $r)->all();
        $data = $request->validate($rules);
        if (array_key_exists('category_id', $data)) {
            $data['category_id'] = $this->categoryIdFor($store, $data['category_id']);
        }
        $this->saveImage($request, $data);
        $product->update($data);

        return response()->json($product->fresh());
    }

    public function deleteProduct($id)
    {
        Product::where('store_id', $this->store()->id)->findOrFail($id)->delete();

        return response()->json(['ok' => true]);
    }

    // ─── Categories ───────────────────────────────────────────────────────

    public function categories()
    {
        return response()->json(\App\Models\Category::where('store_id', $this->store()->id)->orderBy('sort_order')->orderBy('name')->get(['id', 'name', 'image', 'is_active']));
    }

    private function categoryImage(Request $request): ?string
    {
        return $request->hasFile('image') ? '/storage/' . $request->file('image')->store('categories', 'public') : null;
    }

    public function storeCategory(Request $request)
    {
        $store = $this->store();
        $data = $request->validate(['name' => 'required|string|max:255', 'image' => 'nullable|image|max:5120']);

        return response()->json(\App\Models\Category::create([
            'image'    => $this->categoryImage($request),
            'store_id' => $store->id,
            'name'     => $data['name'],
            'slug'     => \App\Models\Category::generateUniqueSlug($data['name'], $store->id),
            'is_active' => true,
        ]), 201);
    }

    public function updateCategory(Request $request, $id)
    {
        $category = \App\Models\Category::where('store_id', $this->store()->id)->findOrFail($id);
        $data = $request->validate(['name' => 'sometimes|required|string|max:255', 'is_active' => 'sometimes|boolean', 'image' => 'nullable|image|max:5120']);
        unset($data['image']);
        if ($img = $this->categoryImage($request)) {
            $data['image'] = $img;
        }
        $category->update($data);

        return response()->json($category);
    }

    public function deleteCategory($id)
    {
        \App\Models\Category::where('store_id', $this->store()->id)->findOrFail($id)->delete();

        return response()->json(['ok' => true]);
    }

    // ─── Delivery zones ───────────────────────────────────────────────────

    private function shippingRules(): array
    {
        return [
            'name'          => 'required|string|max:100',
            'cost'          => 'required|numeric|min:0',
            'delivery_time' => 'nullable|string|max:100',
            'is_active'     => 'nullable|boolean',
        ];
    }

    public function shipping()
    {
        return response()->json(Shipping::where('store_id', $this->store()->id)->orderBy('sort_order')->get(['id', 'name', 'cost', 'delivery_time', 'is_active']));
    }

    // ─── Sales funnels (read + publish; building stays on the web) ────────

    public function funnels()
    {
        $store = $this->store();

        return response()->json(\App\Models\ProductFunnel::where('store_id', $store->id)
            ->with('product:id,name,cover_image')
            ->orderByDesc('created_at')->get()
            ->map(fn ($f) => [
                'id' => $f->id,
                'name' => $f->name,
                'status' => $f->status,
                'url' => $f->public_url,
                'product' => $f->product?->name,
                'image' => $f->product?->cover_image,
                'views' => (int) $f->views_count,
                'clicks' => (int) $f->clicks_count,
                'orders' => (int) $f->orders_count,
                'conversion' => $f->conversion_rate,
                'created_at' => $f->created_at?->toIso8601String(),
            ]));
    }

    public function updateFunnelStatus(Request $request, $id)
    {
        $data = $request->validate(['published' => 'required|boolean']);
        $funnel = \App\Models\ProductFunnel::where('store_id', $this->store()->id)->findOrFail($id);
        $funnel->update(['status' => $data['published'] ? 'published' : 'draft']);

        return response()->json(['id' => $funnel->id, 'status' => $funnel->status]);
    }

    // ─── Store settings ──────────────────────────────────────────────────

    private function settingsPayload(Store $store): array
    {
        $c = \App\Models\StoreConfiguration::getConfiguration($store->id);
        $cod = \App\Models\PaymentSetting::where('user_id', Auth::id())->where('store_id', $store->id)
            ->where('key', 'is_cod_enabled')->value('value');
        $on = fn ($v) => in_array($v, [true, 1, '1', 'true'], true);

        return [
            'name' => $store->name,
            'description' => (string) $store->description,
            'email' => (string) $store->email,
            'phone' => (string) $store->phone,
            'logo' => $c['logo'] ?? null,
            'primary_color' => (string) ($c['primary_color'] ?? ''),
            'store_status' => $on($c['store_status'] ?? true),
            'maintenance_mode' => $on($c['maintenance_mode'] ?? false),
            'cod' => $on($cod),
            'facebook_pixel' => (string) ($c['facebook_pixel'] ?? ''),
            'tiktok_pixel' => (string) ($c['tiktok_pixel'] ?? ''),
            'url' => url($store->slug),
        ];
    }

    public function settings()
    {
        return response()->json($this->settingsPayload($this->store()));
    }

    /** Partial update (multipart when a logo is sent): only the fields present change. */
    public function updateSettings(Request $request)
    {
        $store = $this->store();
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'description' => 'sometimes|nullable|string|max:2000',
            'email' => 'sometimes|nullable|email|max:255',
            'phone' => 'sometimes|nullable|string|max:30',
            'primary_color' => ['sometimes', 'nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'store_status' => 'sometimes|boolean',
            'maintenance_mode' => 'sometimes|boolean',
            'cod' => 'sometimes|boolean',
            'facebook_pixel' => ['sometimes', 'nullable', 'regex:/^\d{0,20}$/'],
            'tiktok_pixel' => ['sometimes', 'nullable', 'regex:/^[A-Za-z0-9]{0,40}$/'],
            'logo' => 'sometimes|image|max:4096',
        ]);

        $store->fill(array_intersect_key($data, array_flip(['name', 'description', 'email', 'phone'])));
        if ($store->isDirty()) {
            $store->save();
        }

        $config = array_intersect_key($data, array_flip(['primary_color', 'store_status', 'maintenance_mode', 'facebook_pixel', 'tiktok_pixel']));
        $config = array_map(fn ($v) => $v ?? '', $config);
        if ($request->hasFile('logo')) {
            $config['logo'] = '/storage/' . $request->file('logo')->store('stores', 'public');
        }
        if ($config) {
            \App\Models\StoreConfiguration::updateConfiguration($store->id, $config);
        }

        if (array_key_exists('cod', $data)) {
            \App\Models\PaymentSetting::updateOrCreateSetting(Auth::id(), 'is_cod_enabled', $data['cod'] ? '1' : '0', $store->id);
        }

        return response()->json($this->settingsPayload($store->fresh()));
    }

    public function storeShipping(Request $request)
    {
        $store = $this->store();
        $data = $request->validate($this->shippingRules());

        return response()->json(Shipping::create($data + [
            'store_id' => $store->id,
            'type'     => $data['cost'] > 0 ? 'flat_rate' : 'free_shipping',
            'is_active' => $data['is_active'] ?? true,
        ]), 201);
    }

    public function updateShipping(Request $request, $id)
    {
        $zone = Shipping::where('store_id', $this->store()->id)->findOrFail($id);
        $rules = collect($this->shippingRules())->map(fn ($r, $k) => $request->has($k) ? $r : 'sometimes|' . $r)->all();
        $data = $request->validate($rules);
        if (isset($data['cost'])) {
            $data['type'] = $data['cost'] > 0 ? 'flat_rate' : 'free_shipping';
        }
        $zone->update($data);

        return response()->json($zone->fresh());
    }

    public function deleteShipping($id)
    {
        Shipping::where('store_id', $this->store()->id)->findOrFail($id)->delete();

        return response()->json(['ok' => true]);
    }

    public function login(Request $request)
    {
        $data = $request->validate([
            'email'       => 'required|email',
            'password'    => 'required|string',
            'device_name' => 'nullable|string|max:100',
        ]);

        $user = User::where('email', $data['email'])->where('type', 'company')->first();
        if (!$user || !Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Email ou mot de passe incorrect.'], 422);
        }

        $plain = Str::random(60);
        DB::table('mobile_tokens')->insert([
            'user_id'     => $user->id,
            'token_hash'  => hash('sha256', $plain),
            'device_name' => $data['device_name'] ?? null,
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        Auth::setUser($user);

        return response()->json(['token' => $plain, 'user' => ['name' => $user->name, 'email' => $user->email], 'store' => $this->storePayload($this->store())]);
    }

    public function logout(Request $request)
    {
        DB::table('mobile_tokens')->where('id', $request->attributes->get('mobile_token_id'))->delete();

        return response()->json(['ok' => true]);
    }

    public function me()
    {
        return response()->json(['store' => $this->storePayload($this->store())]);
    }

    public function dashboard()
    {
        $store = $this->store();
        $orders = Order::where('store_id', $store->id);

        return response()->json([
            'pending'       => (clone $orders)->where('status', 'pending')->count(),
            'today'         => (clone $orders)->whereDate('created_at', today())->count(),
            'today_revenue' => (float) (clone $orders)->whereDate('created_at', today())->where('status', '!=', 'cancelled')->sum('total_amount'),
            'paid_revenue'  => (float) (clone $orders)->where('payment_status', 'paid')->sum('total_amount'),
            'products'      => Product::where('store_id', $store->id)->count(),
            'out_of_stock'  => Product::where('store_id', $store->id)->where('stock', 0)->count(),
            'week'          => $this->weekSeries($store->id),
        ]);
    }

    /** Last 7 days (oldest first): [{day:'Lun', orders:n, revenue:x}] for the dashboard chart. */
    private function weekSeries(int $storeId): array
    {
        $rows = Order::where('store_id', $storeId)->where('status', '!=', 'cancelled')
            ->whereDate('created_at', '>=', today()->subDays(6))
            ->get(['created_at', 'total_amount'])->groupBy(fn ($o) => $o->created_at->toDateString());

        return collect(range(6, 0))->map(function ($i) use ($rows) {
            $d = today()->subDays($i);
            $g = $rows->get($d->toDateString(), collect());

            return ['day' => $d->locale('fr')->isoFormat('dd'), 'orders' => $g->count(), 'revenue' => (float) $g->sum('total_amount')];
        })->values()->all();
    }

    /** Public: lets the app know if a newer APK is published (see mobileAppInfo()). */
    public function appVersion()
    {
        $app = mobileAppInfo();
        if (!$app['enabled'] || $app['version_code'] <= 0) {
            return response()->json(['version_code' => 0]);
        }

        return response()->json([
            'version_code' => $app['version_code'],
            'version_name' => $app['version_name'],
            'notes' => $app['notes'],
            'apk_url' => $app['apk_url'],
            'force' => $app['force'],
        ]);
    }

    /** Polled by the app: orders created after after_id (0 = just return the current last id as baseline). */
    public function ordersSince(Request $request)
    {
        $storeId = $this->store()->id;
        $after = (int) $request->query('after_id', 0);
        $last = (int) Order::where('store_id', $storeId)->max('id');
        $new = $after > 0
            ? Order::where('store_id', $storeId)->where('id', '>', $after)->orderBy('id')->limit(10)->get()
                ->map(fn ($o) => ['id' => $o->id, 'number' => $o->order_number, 'customer' => trim($o->customer_first_name . ' ' . $o->customer_last_name), 'total' => (float) $o->total_amount])
            : [];

        return response()->json(['last_id' => $last, 'new' => $new]);
    }

    public function orders(Request $request)
    {
        $store = $this->store();
        $query = Order::where('store_id', $store->id)->withCount('items');

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(fn ($q) => $q->where('order_number', 'like', "%{$s}%")
                ->orWhere('customer_first_name', 'like', "%{$s}%")
                ->orWhere('customer_phone', 'like', "%{$s}%"));
        }

        return response()->json(
            $query->orderByDesc('created_at')->paginate(20)->through(fn ($o) => $this->orderPayload($o))
        );
    }

    public function order($id)
    {
        $order = Order::where('store_id', $this->store()->id)->with('items.product:id,cover_image')->findOrFail($id);

        return response()->json($this->orderPayload($order, true));
    }

    public function updateOrderStatus(Request $request, $id)
    {
        $order = Order::where('store_id', $this->store()->id)->findOrFail($id);
        $data = $request->validate(['status' => 'required|string|in:pending,processing,shipped,completed,cancelled']);

        $old = $order->status;
        $order->status = $data['status'];
        if ($data['status'] === 'completed' && $order->payment_status !== 'paid') {
            $order->payment_status = 'paid';
        }
        $order->save();

        if ($old !== $order->status) {
            event(new OrderStatusChanged($order, $old));
        }

        return response()->json($this->orderPayload($order->load('items.product:id,cover_image'), true));
    }

    /** Cash on delivery: the seller records that the money came in (or undoes it). */
    public function updateOrderPayment(Request $request, $id)
    {
        $order = Order::where('store_id', $this->store()->id)->findOrFail($id);
        $data = $request->validate(['paid' => 'required|boolean']);
        $order->payment_status = $data['paid'] ? 'paid' : 'pending';
        $order->save();

        return response()->json($this->orderPayload($order->load('items.product:id,cover_image'), true));
    }

    public function products(Request $request)
    {
        $query = Product::where('store_id', $this->store()->id);
        if ($request->filled('search')) {
            $query->where('name', 'like', '%' . $request->search . '%');
        }
        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->category_id);
        }
        if ($request->filter === 'out') {
            $query->where('stock', 0);
        } elseif ($request->filter === 'hidden') {
            $query->where('is_active', false);
        }

        return response()->json(
            $query->orderByDesc('created_at')->paginate(20, ['id', 'name', 'price', 'sale_price', 'stock', 'cover_image', 'is_active', 'category_id'])
        );
    }

    private function storePayload(Store $store): array
    {
        return ['id' => $store->id, 'name' => $store->name, 'slug' => $store->slug, 'url' => url($store->slug)];
    }

    private function orderPayload(Order $o, bool $detail = false): array
    {
        $base = [
            'id'             => $o->id,
            'number'         => $o->order_number,
            'status'         => $o->status,
            'payment_status' => $o->payment_status,
            'customer'       => trim($o->customer_first_name . ' ' . $o->customer_last_name),
            'phone'          => $o->customer_phone,
            'total'          => (float) $o->total_amount,
            'items_count'    => $o->items_count ?? $o->items->count(),
            'created_at'     => $o->created_at?->toIso8601String(),
        ];

        if (!$detail) {
            return $base;
        }

        return $base + [
            'whatsapp'  => $o->whatsapp_number,
            'address'   => trim($o->shipping_address . ' ' . $o->shipping_city),
            'subtotal'  => (float) $o->subtotal,
            'shipping'  => (float) $o->shipping_amount,
            'discount'  => (float) $o->discount_amount,
            'payment_method' => $o->payment_method,
            'notes'     => $o->notes,
            'items'     => $o->items->map(fn ($i) => [
                'name'     => $i->product_name,
                'image'    => $i->product?->cover_image,
                'quantity' => $i->quantity,
                'price'    => (float) $i->unit_price,
                'variants' => is_string($i->product_variants) ? (json_decode($i->product_variants, true) ?: null) : $i->product_variants, // some orders store it double-encoded
            ])->values(),
        ];
    }
}
