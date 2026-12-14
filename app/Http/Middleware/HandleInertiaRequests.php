<?php
namespace App\Http\Middleware;

use Illuminate\Foundation\Inspiring;
use Illuminate\Http\Request;
use Inertia\Middleware;
use Tighten\Ziggy\Ziggy;
use App\Models\Currency;
use App\Models\ReferralSetting;
use App\Models\Store;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        [$message, $author] = str(Inspiring::quotes()->random())->explode('-');
        
        // Skip database queries during installation
        if ($request->is('install/*') || $request->is('update/*') || !file_exists(storage_path('installed'))) {
            $globalSettings = [
                'currencySymbol' => '$',
                'currencyNname' => 'US Dollar',
                'base_url' => config('app.url')
            ];
            $storeCurrency = [
                'code' => 'XOF',
                'symbol' => 'FCFA',
                'name' => 'Franc CFA (XOF)',
                'position' => 'after',
                'decimals' => 0,
                'decimal_separator' => '.',
                'thousands_separator' => ' '
            ];
        } else {
            // Get system settings
            $settings = settings();
            // Get currency symbol
            $currencyCode = $settings['defaultCurrency'] ?? 'XOF';
            $currency = app(\App\Support\RequestCache::class)->remember('currency:' . $currencyCode, fn () => Currency::where('code', $currencyCode)->first());
            $currencySettings = [];
            if ($currency) {
                $currencySettings = [
                    'currencySymbol' => $currency->symbol, 
                    'currencyNname' => $currency->name
                ];
            } else {
                $currencySettings = [
                    'currencySymbol' =>  'FCFA', 
                    'currencyNname' =>'Franc CFA (XOF)'
                ];
            }
            
            // Merge currency settings with other settings
            $globalSettings = array_merge($settings, $currencySettings);
            $globalSettings['base_url'] = config('app.url');
            $globalSettings['image_url'] = config('app.url');
            
            // Filter out sensitive keys before sharing with frontend
            $globalSettings = $this->filterSensitiveSettings($globalSettings);
            
            // Resolve store globally
            $store = $this->resolveStore($request);
            if ($store && !$request->attributes->has('resolved_store')) {
                $request->attributes->set('resolved_store', $store);
                $request->attributes->set('store_theme', $store->theme);
            }
            
            // Get store-specific currency settings
            $storeCurrency = $this->getStoreCurrencySettings($request, $store);
        }
        
        return [
            ...parent::share($request),
            'name'  => config('app.name'),
            'base_url'  => config('app.url'),
            'image_url'  => config('app.url'),
            'quote' => ['message' => trim($message), 'author' => trim($author)],
            'csrf_token' => csrf_token(),
            'auth'  => function() use ($request) {
                $user = $request->user() ? $request->user()->load('stores', 'plan') : null;
                
                // Get stores for the current user
                $stores = [];
                if ($user) {
                    if ($user->type === 'company') {
                        // Company users have their own stores
                        $stores = $user->stores;
                    } elseif ($user->type === 'user' && $user->created_by) {
                        // Regular users access their creator's stores
                        $creator = \App\Models\User::find($user->created_by);
                        if ($creator) {
                            $stores = $creator->stores;
                        }
                    }
                }
                
                // Check if demo mode is enabled and there's a demo store cookie
                if ($user && config('app.is_demo') && $request->cookie('demo_store_id')) {
                    $storeId = (int) $request->cookie('demo_store_id');
                    
                    // Verify the store belongs to the user or their creator
                    $storeExists = false;
                    if ($user->type === 'company') {
                        $storeExists = $user->stores->contains('id', $storeId);
                    } elseif ($user->type === 'user' && $user->created_by) {
                        $creator = \App\Models\User::find($user->created_by);
                        if ($creator) {
                            $storeExists = $creator->stores->contains('id', $storeId);
                        }
                    }
                    
                    if ($storeExists) {
                        // Override the current_store with the one from the cookie
                        $user->current_store = $storeId;
                    }
                }

                if ($user && !in_array($user->type, ['company', 'superadmin']) ) {
                    $user->plan = $user->creator->plan;
                }
                
                // Get enabled addons (always fresh data)
                $enabledAddons = [];
                
                if ($user && !empty($user->lang)) {
                    $locale = $user->lang;
                } else {
                    $locale = session('locale', $this->getSuperAdminLang());
                }
                $pendingOrdersCount = 0;
                $newRegistrationsCount = 0;
                
                if ($user) {
                    if (in_array($user->type, ['company'])) {
                        if ($user->current_store) {
                            $pendingOrdersCount = \App\Models\Order::where('store_id', $user->current_store)
                                ->where('status', 'pending')->count();
                        }
                    } elseif (in_array($user->type, ['superadmin', 'admin'])) {
                        // Users registered today
                        $newRegistrationsCount = \App\Models\User::where('type', 'company')
                            ->whereDate('created_at', \Carbon\Carbon::today())->count();
                    }
                }

                return [
                    'user'        => $user,
                    'roles'       => $request->user()?->roles->pluck('name'),
                    'permissions' => $request->user()?->getAllPermissions()->pluck('name'),
                    'enabledAddons' => $enabledAddons,
                    'lang' => $locale,
                    'stores' => $stores,
                    'pendingOrdersCount' => $pendingOrdersCount,
                    'newRegistrationsCount' => $newRegistrationsCount
                ];
            },
            'planExpiry' => function () use ($request) {
                $user = $request->user();
                if (!$user) {
                    return null;
                }

                $billingUser = null;
                if ($user->type === 'company') {
                    $billingUser = $user;
                } elseif ($user->type === 'user' && $user->created_by) {
                    $billingUser = \App\Models\User::find($user->created_by);
                }

                if (!$billingUser || !$billingUser->plan_expire_date) {
                    return null;
                }

                $daysRemaining = \Carbon\Carbon::today()->diffInDays($billingUser->plan_expire_date->copy()->startOfDay(), false);

                return [
                    'expireDate' => $billingUser->plan_expire_date->format('Y-m-d'),
                    'daysRemaining' => (int) $daysRemaining,
                    'isActive' => (bool) $billingUser->plan_is_active,
                ];
            },
            // Published seller app, for the "app available" banner and menu entry (sellers only).
            'mobileApp' => function () use ($request) {
                $user = $request->user();
                if (!$user || $user->type !== 'company' || !file_exists(storage_path('installed'))) {
                    return null;
                }
                $app = mobileAppInfo();

                return $app['enabled']
                    ? ['version_name' => $app['version_name'], 'version_code' => $app['version_code']]
                    : null;
            },
            'isImpersonating' => session('impersonated_by') ? true : false,
            // The browser already has the route list from @routes in app.blade.php; only the
            // first (full page / SSR) load needs it, not every click (~45 KB saved per navigation).
            'ziggy' => $request->header('X-Inertia') ? null : fn(): array=> [
                 ...(new Ziggy)->toArray(),
                'location' => $request->url(),
            ],
            'flash' => [
                'success' => $request->session()->get('success'),
                'error'   => $request->session()->get('error'),
                'warning' => $request->session()->get('warning'),
                'info'    => $request->session()->get('info'),
            ],
            'globalSettings' => $globalSettings,
            // Same filter as globalSettings: these props are in every page's source, storefronts included.
            'superadminSettings' => $this->filterSensitiveSettings(!$request->is('install/*') && !$request->is('update/*') && file_exists(storage_path('installed')) ? array_merge(defaultSettings(), getSuperadminSettings()) : defaultSettings()),
            // Platform Meta pixel id and the conversions waiting to be fired (platform pages only).
            'platformPixel' => fn () => file_exists(storage_path('installed')) && \App\Support\PlatformPixel::isPlatformRequest($request, $store ?? null) ? \App\Support\PlatformPixel::forBrowser($request) : null,
            'storeCurrency' => $storeCurrency,
            'store' => $store ? $this->formatSharedStore($store) : null,
            'dynamicTitleText' => !$request->is('install/*') && !$request->is('update/*') && file_exists(storage_path('installed')) ? getSetting('titleText', config('app.name', 'My Store Asap')) : config('app.name', 'My Store Asap'),
            'referralSettings' => [
                'is_enabled' => !$request->is('install/*') && !$request->is('update/*') && file_exists(storage_path('installed')) ? ReferralSetting::isEnabled() : false,
            ],
            'is_demo' => config('app.is_demo', false),
            'stores' => function() use ($request) {
                $user = $request->user();
                if (!$user) return [];
                
                $stores = [];
                if ($user->type === 'company') {
                    $stores = $user->stores;
                } elseif ($user->type === 'user' && $user->created_by) {
                    $creator = \App\Models\User::find($user->created_by);
                    $stores = $creator ? $creator->stores : [];
                }
                
                // In demo mode, ensure current_store reflects the cookie value
                if (config('app.is_demo') && $request->cookie('demo_store_id')) {
                    $storeId = (int) $request->cookie('demo_store_id');
                    $storeExists = collect($stores)->contains('id', $storeId);
                    if ($storeExists && $user) {
                        $user->current_store = $storeId;
                    }
                }
                
                return $stores;
            }
        ];
    }
    
    /**
     * Filter out sensitive configuration keys that should not be shared with frontend
     *
     * @param array $settings
     * @return array
     */
    private function filterSensitiveSettings(array $settings): array
    {
        $sensitiveKeys = config('sensitive-keys');
        
        return array_diff_key($settings, array_flip($sensitiveKeys));
    }

    /**
     * Get superadmin language if user lang is not set
     */
    private function getSuperAdminLang(): string
    {
        $superAdmin = \App\Models\User::whereHas('roles', function($query) {
            $query->whereIn('name', ['superadmin', 'super admin']);
        })->first();
        
        return $superAdmin ? $superAdmin->lang ?? 'fr' : 'fr';
    }
    
    /**
     * Resolve store from request attributes, route parameters, or domain host
     */
    private function resolveStore(Request $request)
    {
        $store = $request->attributes->get('resolved_store');
        if (!$store) {
            $storeSlug = $request->route('storeSlug') ?? null;
            if ($storeSlug) {
                $store = Store::where('slug', $storeSlug)->first();
            }
        }
        
        // If still no store, try to resolve from the current domain host
        if (!$store) {
            $host = $request->getHost();
            $cleanHost = Store::sanitizeDomain($host);
            if ($cleanHost) {
                // Try custom domain
                $store = Store::where('custom_domain', $cleanHost)
                    ->where('enable_custom_domain', true)
                    ->first();
                
                // Try custom subdomain
                if (!$store) {
                    $store = Store::where('custom_subdomain', $cleanHost)
                        ->where('enable_custom_subdomain', true)
                        ->first();
                }
                
                // Try slug subdomain (e.g. slug.mystoreasap.com)
                if (!$store) {
                    $mainDomain = parse_url(config('app.url'), PHP_URL_HOST);
                    if ($mainDomain) {
                        $hostParts = explode('.', $cleanHost);
                        $mainDomainParts = explode('.', Store::sanitizeDomain($mainDomain));
                        if (count($hostParts) > count($mainDomainParts)) {
                            $subdomain = $hostParts[0];
                            if ($subdomain !== 'www') {
                                $store = Store::where('slug', $subdomain)
                                    ->where('is_active', true)
                                    ->first();
                            }
                        }
                    }
                }
            }
        }
        return $store;
    }

    /**
     * Format store config and attributes to share globally with the frontend StoreLayout
     */
    private function formatSharedStore($store): array
    {
        $config = \App\Models\StoreConfiguration::getConfiguration($store->id);
        
        return [
            'id' => $store->id,
            'name' => $store->name,
            'slug' => $store->slug,
            'logo' => $store->logo,
            'theme' => $store->theme,
            'custom_domain' => $store->custom_domain,
            'enable_custom_domain' => (bool)$store->enable_custom_domain,
            'custom_subdomain' => $store->custom_subdomain,
            'enable_custom_subdomain' => (bool)$store->enable_custom_subdomain,
            'primary_color' => $config['primary_color'] ?? '',
            'button_radius' => $config['button_radius'] ?? '0.625rem',
            'button_color_add_to_cart' => $config['button_color_add_to_cart'] ?? '',
            'button_color_buy_now' => $config['button_color_buy_now'] ?? '',
            'text_title_color' => $config['text_title_color'] ?? '',
            'text_button_color' => $config['text_button_color'] ?? '',
            'site_bg_color' => $config['site_bg_color'] ?? '',
            'custom_css' => $config['custom_css'] ?? '',
            'custom_javascript' => $config['custom_javascript'] ?? '',
            'facebook_pixel' => $config['facebook_pixel'] ?? '',
            'google_analytics' => $config['google_analytics'] ?? '',
            'tiktok_pixel' => $config['tiktok_pixel'] ?? '',
            'snapchat_pixel' => $config['snapchat_pixel'] ?? '',
            'require_variant_selection' => (bool)($config['require_variant_selection'] ?? true),
        ];
    }

    /**
     * Get currency settings from company settings for the current user
     */
    private function getStoreCurrencySettings(Request $request, $store = null): array
    {
        $user = $request->user();
        
        // Default currency settings
        $defaultCurrency = [
            'code' => 'XOF',
            'symbol' => 'FCFA',
            'name' => 'Franc CFA (XOF)',
            'position' => 'after',
            'decimals' => 0,
            'decimal_separator' => '.',
            'thousands_separator' => ' '
        ];
        
        if (!$store) {
            $store = $request->attributes->get('resolved_store');
            if (!$store) {
                $storeSlug = $request->route('storeSlug') ?? null;
                if ($storeSlug) {
                    $store = Store::where('slug', $storeSlug)->first();
                }
            }
        }
        
        $userId = null;
        $storeId = null;
        
        if ($store) {
            $userId = $store->user_id;
            $storeId = $store->id;
        } elseif ($user) {
            $userId = $user->id;
            if ($user->type === 'company' && getCurrentStoreId($user)) {
                $storeId = getCurrentStoreId($user);
            }
        }
        
        if (!$userId) {
            return $defaultCurrency;
        }
        
        try {
            // Get store currency settings with fallback to user-wide settings
            $userSettings = settings($userId);
            $storeSettings = settings($userId, $storeId);
            $companySettings = array_merge(
                is_array($userSettings) ? $userSettings : [],
                is_array($storeSettings) ? $storeSettings : []
            );
            
            // Get currency code from settings
            $currencyCode = $companySettings['defaultCurrency'] ?? 'XOF';
            
            // Get currency details from currencies table
            $currency = app(\App\Support\RequestCache::class)->remember('currency:' . $currencyCode, fn () => Currency::where('code', $currencyCode)->first());
            
            if ($currency) {
                return [
                    'code' => $currency->code,
                    'symbol' => $currency->symbol,
                    'name' => $currency->name,
                    'position' => $companySettings['currencySymbolPosition'] ?? 'before',
                    'decimals' => 0, // Force 0 decimal places project-wide on shop
                    'decimal_separator' => $companySettings['decimalSeparator'] ?? '.',
                    'thousands_separator' => $companySettings['thousandsSeparator'] ?? ','
                ];
            }
            
            return $defaultCurrency;
        } catch (\Exception $e) {
            // Return default currency if any error occurs
            return $defaultCurrency;
        }
    }
}