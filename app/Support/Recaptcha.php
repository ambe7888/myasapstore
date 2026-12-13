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
    public static function verify(Request $request): void
    {
        $adminId = superAdminId();
        $s = $adminId ? settingsRows($adminId, null) : [];
        $enabled = in_array($s['recaptchaEnabled'] ?? '0', ['1', 'true', 1, true], true);
        $secret = (string) ($s['recaptchaSecretKey'] ?? '');
        if (!$enabled || $secret === '') {
            return;
        }

        $fail = fn () => throw ValidationException::withMessages([
            'email' => __('reCAPTCHA verification failed. Please try again.'),
        ]);

        $token = (string) $request->input('recaptcha_token', '');
        if ($token === '') {
            $fail();
        }

        try {
            $res = Http::asForm()->timeout(8)->post('https://www.google.com/recaptcha/api/siteverify', [
                'secret' => $secret,
                'response' => $token,
                'remoteip' => $request->ip(),
            ])->json();
        } catch (\Throwable $e) {
            $fail(); // fail closed: an unverified form is exactly what bots send
        }

        $ok = ($res['success'] ?? false) === true;
        // v3 returns a score (0 = bot, 1 = human); v2 has none.
        if ($ok && isset($res['score']) && (float) $res['score'] < 0.5) {
            $ok = false;
        }
        if (!$ok) {
            $fail();
        }
    }
}
