<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => ($appearance ?? 'system') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
                
                // Set demo mode flag
                window.isDemo = {{ config('app.is_demo') ? 'true' : 'false' }};
                
                // Set base URL for image helper
                window.appSettings = {
                    baseUrl: '{{ config('app.url') }}'
                };
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: oklch(1 0 0);
            }

            html.dark {
                background-color: oklch(0.145 0 0);
            }
        </style>

        @php
            $resolvedStore = request()->attributes->get('resolved_store');
            if (!$resolvedStore) {
                $storeSlug = request()->route('storeSlug') ?? null;
                if ($storeSlug) {
                    $resolvedStore = \App\Models\Store::where('slug', $storeSlug)->first();
                }
            }
            
            $appName = config('app.name', 'My Store Asap');
            $pageTitle = $resolvedStore ? ($resolvedStore->name . ' - ' . ($resolvedStore->tagline ?? 'Boutique en ligne')) : getSetting('titleText', $appName);
            $seoDesc = $resolvedStore ? ($resolvedStore->seo_description ?? $resolvedStore->description ?? 'Bienvenue sur notre boutique en ligne. Découvrez notre sélection de produits de qualité et commandez facilement.') : getSetting('seo_description', 'Plateforme e-commerce tout-en-un pour créer votre boutique en ligne, vos tunnels de vente et gérer votre caisse rapidement.');
            $seoKeywords = $resolvedStore ? ($resolvedStore->name . ', boutique en ligne, e-commerce, achat en ligne, produits') : getSetting('seo_keywords', 'e-commerce, boutique en ligne, tunnel de vente, caisse pos, vente en ligne, My Store Asap');
            $canonicalUrl = $resolvedStore ? ($resolvedStore->enable_custom_domain && $resolvedStore->custom_domain ? 'https://' . $resolvedStore->custom_domain : url($resolvedStore->slug)) : url()->current();
            $ogImage = $resolvedStore && $resolvedStore->logo ? asset('storage/' . $resolvedStore->logo) : asset('images/og-image.png');
            $storeName = $resolvedStore ? $resolvedStore->name : $appName;
        @endphp

        <title inertia>{{ $pageTitle }}</title>
        <meta name="description" content="{{ $seoDesc }}">
        <meta name="keywords" content="{{ $seoKeywords }}">
        <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
        <link rel="canonical" href="{{ $canonicalUrl }}" />

        <!-- Open Graph / Facebook / WhatsApp -->
        <meta property="og:type" content="{{ $resolvedStore ? 'website' : 'website' }}" />
        <meta property="og:site_name" content="{{ $storeName }}" />
        <meta property="og:title" content="{{ $pageTitle }}" />
        <meta property="og:description" content="{{ $seoDesc }}" />
        <meta property="og:url" content="{{ $canonicalUrl }}" />
        <meta property="og:image" content="{{ $ogImage }}" />
        <meta property="og:locale" content="{{ str_replace('_', '-', app()->getLocale()) }}" />

        <!-- Twitter Card -->
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="{{ $pageTitle }}" />
        <meta name="twitter:description" content="{{ $seoDesc }}" />
        <meta name="twitter:image" content="{{ $ogImage }}" />

        <!-- Structured Data / Schema.org JSON-LD -->
        @php
            if ($resolvedStore) {
                $schemaData = [
                    '@context' => 'https://schema.org',
                    '@type' => 'OnlineStore',
                    'name' => $resolvedStore->name,
                    'url' => $canonicalUrl,
                    'description' => $seoDesc,
                    'logo' => $ogImage,
                ];
            } else {
                $schemaData = [
                    '@context' => 'https://schema.org',
                    '@type' => 'SoftwareApplication',
                    'name' => 'My Store Asap',
                    'applicationCategory' => 'BusinessApplication',
                    'operatingSystem' => 'All',
                    'url' => url('/'),
                    'description' => $seoDesc,
                ];
            }
        @endphp
        <script type="application/ld+json">
        {!! json_encode($schemaData, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) !!}
        </script>

        {{-- Page loading bar (Inertia/NProgress): brand colour and thick enough to be seen.
             Storefronts use the store's own colour, the dashboard uses the theme colour. --}}
        @php
            $loadingBarColor = 'var(--theme-color, #10b981)';
            if ($resolvedStore) {
                $storePrimary = \App\Models\StoreConfiguration::getConfiguration($resolvedStore->id)['primary_color'] ?? '';
                if (preg_match('/^#[0-9a-fA-F]{3,8}$/', (string) $storePrimary)) {
                    $loadingBarColor = $storePrimary;
                }
            }
        @endphp
        <style>
            #nprogress .bar { background: {{ $loadingBarColor }} !important; height: 3px !important; }
            #nprogress .peg { box-shadow: 0 0 10px {{ $loadingBarColor }}, 0 0 5px {{ $loadingBarColor }} !important; }
        </style>

        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=instrument-sans:400,500,600&display=swap" rel="stylesheet" />
        <script src="{{ asset('js/jquery.min.js') }}"></script>

        @routes
        @viteReactRefresh
        @vite(['resources/js/app.tsx'])
        @inertiaHead

        {{-- Platform-level Meta Pixel (superadmin setting) for the SaaS marketing / signup pages, never on storefronts --}}
        @php
            $routeName = request()->route()?->getName() ?? '';
            $isStorefront = (isset($resolvedStore) && $resolvedStore)
                || request()->attributes->get('resolved_store')
                || str_starts_with($routeName, 'store.');
            $platformPixelId = '';
            if (!$isStorefront && file_exists(storage_path('installed'))) {
                $superAdminId = superAdminId();
                $platformPixelId = preg_replace('/\D/', '', (string) getSetting('platformMetaPixelId', '', $superAdminId));
            }
        @endphp
        @if($platformPixelId)
        <script>
        !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
        fbq('init', '{{ $platformPixelId }}');
        fbq('track', 'PageView');
        </script>
        <noscript><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id={{ $platformPixelId }}&ev=PageView&noscript=1"/></noscript>
        @endif

        {{-- Inject store custom head HTML --}}
        @php
            if (isset($resolvedStore) && $resolvedStore) {
                $storeConfig = \App\Models\StoreConfiguration::getConfiguration($resolvedStore->id);
                $customHeadCode = $storeConfig['custom_head_code'] ?? '';
            }
        @endphp
        @if(isset($customHeadCode) && $customHeadCode)
            {!! $customHeadCode !!}
        @endif
    </head>
    <body class="font-sans antialiased">
        @inertia
    </body>
</html>
