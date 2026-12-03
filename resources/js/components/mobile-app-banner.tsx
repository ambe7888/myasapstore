import { Link, usePage } from '@inertiajs/react';
import { Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface MobileAppShared {
    version_name: string;
    version_code: number;
}

const STORAGE_KEY = 'mobile_app_banner_dismissed';

/**
 * "The seller app is available" announcement, shown to sellers above every dashboard page
 * once the superadmin has published the APK. Closing it hides it until a newer version is published.
 */
export function MobileAppBanner() {
    const { mobileApp } = usePage().props as { mobileApp?: MobileAppShared | null };
    const [dismissed, setDismissed] = useState(true); // hidden until localStorage is read (no flash)

    useEffect(() => {
        if (!mobileApp) return;
        let seen = 0;
        try {
            seen = Number(localStorage.getItem(STORAGE_KEY) || 0);
        } catch (e) {
            // storage unavailable: show the banner
        }
        setDismissed(seen >= mobileApp.version_code);
    }, [mobileApp?.version_code]);

    if (!mobileApp || dismissed || window.location.pathname.startsWith('/mobile-app')) {
        return null;
    }

    const dismiss = () => {
        try {
            localStorage.setItem(STORAGE_KEY, String(mobileApp.version_code));
        } catch (e) {
            // ignore
        }
        setDismissed(true);
    };

    return (
        <div className="relative flex flex-wrap items-center gap-3 border-b border-emerald-200 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 px-4 py-3 pr-11 text-sm text-white">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20">
                <Smartphone className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
                <p className="font-semibold">🎉 L'application mobile vendeur est enfin disponible !</p>
                <p className="text-white/90">
                    Recevez vos commandes en temps réel et gérez votre boutique depuis votre téléphone Android.
                </p>
            </div>
            <Link
                href={route('mobile-app.index')}
                className="shrink-0 rounded-md bg-white px-4 py-2 text-xs font-bold text-emerald-700 shadow-sm hover:bg-emerald-50"
            >
                Télécharger l'application
            </Link>
            <button
                type="button"
                onClick={dismiss}
                aria-label="Fermer"
                className="absolute right-2 top-2 rounded-md p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
            >
                <X className="h-4 w-4" />
            </button>
        </div>
    );
}
