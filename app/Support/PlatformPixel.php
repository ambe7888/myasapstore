<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * The platform's own Meta (Facebook) pixel: the one set by the superadmin for the
 * marketing site, signup and seller dashboard. It never runs on sellers' storefronts,
 * which have their own pixel.
 *
 * A conversion recorded with track() is fired twice with the same event id, so Meta
 * counts it once: in the visitor's browser on their next platform page, and from the
 * server (Conversions API) when an access token is set. The server copy still arrives
 * when the browser blocks the pixel, or when the conversion happens without the
 * visitor (a payment gateway webhook, a bank transfer approved by the superadmin).
 */
class PlatformPixel
{
    private const SESSION_KEY = 'platform_pixel_events';
    private const GRAPH_VERSION = 'v21.0';

    /** Events Meta knows; anything else is sent as a custom event. */
    private const STANDARD_EVENTS = [
        'AddPaymentInfo', 'AddToCart', 'AddToWishlist', 'CompleteRegistration', 'Contact',
        'CustomizeProduct', 'Donate', 'FindLocation', 'InitiateCheckout', 'Lead', 'PageView',
        'Purchase', 'Schedule', 'Search', 'StartTrial', 'SubmitApplication', 'Subscribe', 'ViewContent',
    ];

    public static function pixelId(): string
    {
        return self::setting('platformMetaPixelId', '/\D/');
    }

    public static function currency(): string
    {
        $code = strtoupper(trim((string) self::rawSetting('defaultCurrency')));

        return preg_match('/^[A-Z]{3}$/', $code) ? $code : 'XOF';
    }

    /** True on the platform's own pages, false on a seller's storefront. */
    public static function isPlatformRequest(Request $request, $resolvedStore = null): bool
    {
        $routeName = $request->route()?->getName() ?? '';

        return !$resolvedStore
            && !$request->attributes->get('resolved_store')
            && !str_starts_with($routeName, 'store.');
    }

    /**
     * Record a conversion.
     *
     * @param  string  $event  Meta event name, e.g. CompleteRegistration, Purchase, Lead.
     * @param  array  $customData  value, currency, content_name...
     * @param  User|null  $user  Who converted. Null means the current visitor.
     * @param  array  $contact  email / phone of a visitor who is not a user (contact form).
     */
    public static function track(string $event, array $customData = [], ?User $user = null, array $contact = [], ?string $eventId = null): void
    {
        try {
            if (self::pixelId() === '') {
                return;
            }

            $eventId = $eventId ?: Str::snake($event) . '_' . Str::uuid();
            $browserEvent = [
                'name' => $event,
                'id' => $eventId,
                'custom' => !in_array($event, self::STANDARD_EVENTS, true),
                'data' => (object) $customData,
            ];

            $request = request();
            $isCurrentVisitor = !$user || ($request->user() && $request->user()->id === $user->id);

            // Browser copy: fired on the visitor's next platform page.
            if ($isCurrentVisitor && $request->hasSession()) {
                $queued = $request->session()->get(self::SESSION_KEY, []);
                $queued[] = $browserEvent;
                $request->session()->put(self::SESSION_KEY, array_slice($queued, -20));
            } elseif ($user) {
                $key = self::userQueueKey($user->id);
                $queued = Cache::get($key, []);
                $queued[] = $browserEvent;
                Cache::put($key, array_slice($queued, -20), now()->addDays(7));
            }

            self::sendServerEvent($event, $eventId, $customData, $user, $contact, $isCurrentVisitor ? self::contextFromRequest($request) : null);
        } catch (\Throwable $e) {
            Log::warning('Platform pixel: could not record ' . $event . ': ' . $e->getMessage());
        }
    }

    /** What the browser needs on a platform page: the pixel id and the conversions to fire. */
    public static function forBrowser(Request $request): ?array
    {
        $pixelId = self::pixelId();
        if ($pixelId === '') {
            return null;
        }

        $events = $request->hasSession() ? $request->session()->pull(self::SESSION_KEY, []) : [];
        if ($user = $request->user()) {
            $events = array_merge($events, Cache::pull(self::userQueueKey($user->id), []));
            self::rememberContext($user, $request);
        }

        return ['id' => $pixelId, 'events' => array_values($events)];
    }

    /**
     * Keep the signed-in user's browser details (IP, user agent, Meta cookies) so a
     * conversion that happens without them (webhook, manual approval) can still be
     * matched to them by the Conversions API.
     */
    private static function rememberContext(User $user, Request $request): void
    {
        if (self::rawSetting('platformMetaCapiToken') === '') {
            return;
        }

        $context = self::contextFromRequest($request);
        $key = 'platform_pixel_ctx:' . $user->id;
        $known = Cache::get($key);
        if (!$known || array_diff_key($context, ['url' => 1, 'at' => 1]) != array_diff_key($known, ['url' => 1, 'at' => 1]) || ($known['at'] ?? 0) < time() - 3600) {
            Cache::put($key, $context + ['at' => time()], now()->addDays(30));
        }
    }

    private static function contextFromRequest(Request $request): array
    {
        $fbc = (string) $request->cookie('_fbc', '');
        if ($fbc === '' && ($clickId = (string) $request->query('fbclid', '')) !== '') {
            $fbc = 'fb.1.' . round(microtime(true) * 1000) . '.' . $clickId;
        }

        return array_filter([
            'ip' => $request->ip(),
            'ua' => (string) $request->userAgent(),
            'fbp' => (string) $request->cookie('_fbp', ''),
            'fbc' => $fbc,
            'url' => $request->fullUrl(),
        ]);
    }

    private static function sendServerEvent(string $event, string $eventId, array $customData, ?User $user, array $contact, ?array $context): void
    {
        $token = self::rawSetting('platformMetaCapiToken');
        if ($token === '') {
            return;
        }

        $context ??= $user ? Cache::get('platform_pixel_ctx:' . $user->id, []) : [];
        $hash = fn ($value) => hash('sha256', mb_strtolower(trim((string) $value)));

        $email = $user?->email ?: ($contact['email'] ?? null);
        $phone = preg_replace('/\D/', '', (string) ($user?->phone ?: ($contact['phone'] ?? '')));

        $userData = array_filter([
            'em' => $email ? [$hash($email)] : null,
            'ph' => $phone !== '' ? [$hash($phone)] : null,
            'external_id' => $user ? [$hash('user_' . $user->id)] : null,
            'client_ip_address' => $context['ip'] ?? null,
            'client_user_agent' => $context['ua'] ?? null,
            'fbp' => $context['fbp'] ?? null,
            'fbc' => $context['fbc'] ?? null,
        ]);

        $payload = [
            'data' => [[
                'event_name' => $event,
                'event_time' => time(),
                'event_id' => $eventId,
                'action_source' => 'website',
                'event_source_url' => $context['url'] ?? config('app.url'),
                'user_data' => $userData,
                'custom_data' => (object) $customData,
            ]],
            'access_token' => $token,
        ];
        if (($testCode = self::rawSetting('platformMetaTestEventCode')) !== '') {
            $payload['test_event_code'] = $testCode;
        }

        $url = 'https://graph.facebook.com/' . self::GRAPH_VERSION . '/' . self::pixelId() . '/events';

        // After the response is sent, so the visitor never waits on Meta.
        app()->terminating(function () use ($url, $payload, $event) {
            try {
                $response = Http::timeout(8)->asJson()->post($url, $payload);
                if ($response->failed()) {
                    Log::warning('Platform pixel: Conversions API refused ' . $event, ['status' => $response->status(), 'body' => mb_substr($response->body(), 0, 500)]);
                }
            } catch (\Throwable $e) {
                Log::warning('Platform pixel: Conversions API unreachable for ' . $event . ': ' . $e->getMessage());
            }
        });
    }

    private static function userQueueKey(int $userId): string
    {
        return 'platform_pixel_events:' . $userId;
    }

    private static function setting(string $key, string $stripPattern): string
    {
        return preg_replace($stripPattern, '', self::rawSetting($key));
    }

    private static function rawSetting(string $key): string
    {
        return app(RequestCache::class)->remember('platform_pixel_setting:' . $key, function () use ($key) {
            if (!file_exists(storage_path('installed'))) {
                return '';
            }

            $superAdminId = superAdminId();

            return $superAdminId ? trim((string) getSetting($key, '', $superAdminId)) : '';
        });
    }
}
