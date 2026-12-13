<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

/**
 * Server-side check of the reCAPTCHA token sent by the login/register forms.
 * Without it the widget is decoration: bots post the form directly.
 */
class Recaptcha
{
    /** $block = false only logs a failure (used on login, so a reCAPTCHA hiccup never locks sellers out). */
    public static function verify(Request $request, bool $block = true): void
    {
        $adminId = superAdminId();
        $s = $adminId ? settingsRows($adminId, null) : [];
        $enabled = in_array($s['recaptchaEnabled'] ?? '0', ['1', 'true', 1, true], true);
        $secret = (string) ($s['recaptchaSecretKey'] ?? '');
        if (!$enabled || $secret === '') {
            return;
        }

        $fail = function (array $why = []) use ($request, $block) {
            \Illuminate\Support\Facades\Log::warning('reCAPTCHA failed', $why + ['path' => $request->path(), 'ip' => $request->ip()]);
            if ($block) {
                throw ValidationException::withMessages(['email' => __('reCAPTCHA verification failed. Please try again.')]);
            }
        };

        $token = (string) $request->input('recaptcha_token', '');
        if ($token === '') {
            $fail(['reason' => 'no token']);

            return;
        }

        try {
            $res = Http::asForm()->timeout(8)->post('https://www.google.com/recaptcha/api/siteverify', [
                'secret' => $secret,
                'response' => $token,
                'remoteip' => $request->ip(),
            ])->json();
        } catch (\Throwable $e) {
            $fail(['reason' => $e->getMessage()]); // fail closed: an unverified form is exactly what bots send

            return;
        }

        $ok = ($res['success'] ?? false) === true;
        // v3 returns a score (0 = bot, 1 = human); v2 has none. 0.3 keeps phones on mobile data in.
        if ($ok && isset($res['score']) && (float) $res['score'] < 0.3) {
            $ok = false;
        }
        if (!$ok) {
            $fail(['google' => $res]);
        }
    }
}
