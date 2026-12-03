<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

/**
 * Seller mobile app distribution.
 *  - superadmin: publishes the Android APK (upload or external link), version and release notes;
 *  - sellers (company): download page with QR code and install steps;
 *  - /mobile-app/download: stable public link (used by the QR code), counts downloads.
 * The app's own updater reads the same data through MobileApiController::appVersion().
 */
class MobileAppController extends Controller
{
    private const DIR = 'mobile-app';

    public function index(Request $request)
    {
        $user = $request->user();
        $isSuperAdmin = $user->type === 'superadmin';
        abort_unless($isSuperAdmin || $user->type === 'company', 403);

        return Inertia::render('mobile-app/index', [
            'isSuperAdmin' => $isSuperAdmin,
            'app' => mobileAppInfo(),
            'uploadLimitMb' => $isSuperAdmin ? $this->uploadLimitMb() : null,
        ]);
    }

    public function update(Request $request)
    {
        abort_unless($request->user()->type === 'superadmin', 403);

        $data = $request->validate([
            'enabled' => 'required|boolean',
            'version_name' => 'required|string|max:20',
            'version_code' => 'required|integer|min:1|max:2100000000',
            'notes' => 'nullable|string|max:2000',
            'force' => 'nullable|boolean',
            'external_url' => 'nullable|url|max:500',
            'apk' => 'nullable|file|max:512000',
            'remove_apk' => 'nullable|boolean',
        ], [], [
            'version_name' => 'version',
            'version_code' => 'code de version',
            'external_url' => 'lien de téléchargement',
            'apk' => 'fichier APK',
        ]);

        $superAdminId = superAdminId();
        $current = mobileAppInfo();
        $apkPath = $current['apk_path'];

        if ($request->boolean('remove_apk') && $apkPath) {
            Storage::disk('public')->delete($apkPath);
            $apkPath = '';
            updateSetting('mobile_app_apk_path', '', $superAdminId);
            updateSetting('mobile_app_size', '0', $superAdminId);
        }

        if ($request->hasFile('apk')) {
            $file = $request->file('apk');
            // An APK is a ZIP archive: check the extension and the "PK" signature.
            $handle = fopen($file->getRealPath(), 'rb');
            $signature = $handle ? fread($handle, 2) : '';
            if ($handle) {
                fclose($handle);
            }
            if (strtolower($file->getClientOriginalExtension()) !== 'apk' || $signature !== 'PK') {
                return back()->withErrors(['apk' => "Ce fichier n'est pas un APK Android valide."]);
            }

            $name = 'mystoreasap-vendeur-' . $data['version_code'] . '.apk';
            $newPath = $file->storeAs(self::DIR, $name, 'public');
            if (!$newPath) {
                return back()->withErrors(['apk' => "Impossible d'enregistrer le fichier sur le serveur."]);
            }
            // Keep only the published APK.
            foreach (Storage::disk('public')->files(self::DIR) as $old) {
                if ($old !== $newPath) {
                    Storage::disk('public')->delete($old);
                }
            }
            $apkPath = $newPath;
            updateSetting('mobile_app_apk_path', $apkPath, $superAdminId);
            updateSetting('mobile_app_size', (string) $file->getSize(), $superAdminId);
        }

        if ($data['enabled'] && !$apkPath && empty($data['external_url'])) {
            return back()->withErrors(['apk' => "Ajoutez le fichier APK ou un lien de téléchargement avant de publier l'application."]);
        }

        if ((int) $data['version_code'] !== $current['version_code']) {
            updateSetting('mobile_app_released_at', now()->toDateString(), $superAdminId);
        }

        updateSetting('mobile_app_enabled', $data['enabled'] ? '1' : '0', $superAdminId);
        updateSetting('mobile_app_version_name', $data['version_name'], $superAdminId);
        updateSetting('mobile_app_version_code', (string) $data['version_code'], $superAdminId);
        updateSetting('mobile_app_notes', $data['notes'] ?? '', $superAdminId);
        updateSetting('mobile_app_force', $request->boolean('force') ? '1' : '0', $superAdminId);
        updateSetting('mobile_app_external_url', $data['external_url'] ?? '', $superAdminId);

        return back()->with('success', 'Application mobile enregistrée.');
    }

    /** Public: lets a phone download the APK (QR code, shared link) without being logged in. */
    public function download()
    {
        $app = mobileAppInfo();
        if (!$app['enabled']) {
            abort(404, "L'application n'est pas encore disponible.");
        }

        if ($superAdminId = superAdminId()) {
            updateSetting('mobile_app_downloads', (string) ($app['downloads'] + 1), $superAdminId);
        }

        return redirect()->away($app['apk_url']);
    }

    /** Largest file PHP accepts here, in MB (the smaller of upload_max_filesize and post_max_size). */
    private function uploadLimitMb(): float
    {
        $toBytes = function ($value) {
            $value = trim((string) $value);
            $unit = strtolower(substr($value, -1));
            $number = (float) $value;
            return match ($unit) {
                'g' => $number * 1073741824,
                'm' => $number * 1048576,
                'k' => $number * 1024,
                default => $number,
            };
        };
        $limits = array_filter([$toBytes(ini_get('upload_max_filesize')), $toBytes(ini_get('post_max_size'))]);

        return $limits ? round(min($limits) / 1048576, 1) : 0;
    }
}
