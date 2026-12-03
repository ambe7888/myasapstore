import { Bell, Download, FolderTree, ImagePlus, LayoutDashboard, PackageCheck, ShieldCheck, Smartphone, Store, Truck } from 'lucide-react';
import QRCode from 'react-qr-code';
import type { MobileAppInfo } from './types';

const FEATURES = [
    { icon: Bell, title: 'Alerte à chaque commande', text: 'Une notification sur votre téléphone dès qu’un client commande.' },
    { icon: PackageCheck, title: 'Suivi des commandes', text: 'Confirmez, expédiez et livrez vos commandes en un geste.' },
    { icon: ImagePlus, title: 'Produits avec photo', text: 'Ajoutez un produit en le photographiant directement.' },
    { icon: FolderTree, title: 'Catégories', text: 'Organisez votre catalogue où que vous soyez.' },
    { icon: Truck, title: 'Zones de livraison', text: 'Gérez vos zones et frais de livraison.' },
    { icon: LayoutDashboard, title: 'Tableau de bord', text: 'Vos ventes du jour et de la semaine en un coup d’œil.' },
];

export default function MobileAppDownload({ app }: { app: MobileAppInfo }) {
    if (!app.enabled) {
        return (
            <div className="mx-auto max-w-xl rounded-2xl border bg-white p-10 text-center dark:bg-gray-900">
                <Smartphone className="mx-auto mb-4 h-12 w-12 text-emerald-500" />
                <h2 className="text-lg font-bold">L’application mobile arrive bientôt</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                    Vous pourrez bientôt gérer votre boutique depuis votre téléphone. Revenez ici très vite !
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Hero */}
            <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-500 text-white shadow-sm">
                <div className="grid items-center gap-8 p-6 md:grid-cols-[1fr_auto] md:p-10">
                    <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                            🎉 Nouveau · Version {app.version_name} · Android
                        </span>
                        <h2 className="mt-4 text-2xl font-extrabold leading-tight md:text-3xl">
                            Votre boutique dans votre poche
                        </h2>
                        <p className="mt-2 max-w-lg text-white/90">
                            Avec l’application My Store Asap Vendeur, recevez vos commandes en temps réel et gérez vos produits
                            depuis votre téléphone, même loin de votre ordinateur.
                        </p>
                        <div className="mt-6 flex flex-wrap items-center gap-3">
                            <a
                                href={app.download_url}
                                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-emerald-700 shadow hover:bg-emerald-50"
                            >
                                <Download className="h-5 w-5" />
                                Télécharger l’application
                            </a>
                            <span className="text-xs text-white/80">
                                Fichier APK{app.size_mb ? ` · ${app.size_mb} Mo` : ''} · Gratuit
                            </span>
                        </div>
                    </div>

                    <div className="hidden flex-col items-center gap-2 md:flex">
                        <div className="rounded-2xl bg-white p-4 shadow-lg">
                            <QRCode value={app.download_url} size={150} />
                        </div>
                        <span className="text-xs font-medium text-white/90">Scannez avec votre téléphone</span>
                    </div>
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                {/* Install steps */}
                <div className="rounded-2xl border bg-white p-6 dark:bg-gray-900 lg:col-span-2">
                    <h3 className="text-base font-bold">Comment l’installer</h3>
                    <ol className="mt-4 space-y-4">
                        {[
                            ['Téléchargez l’application', 'Depuis votre téléphone Android : touchez « Télécharger l’application » ou scannez le QR code avec l’appareil photo.'],
                            ['Ouvrez le fichier téléchargé', 'Si Android vous le demande, autorisez l’installation d’applications depuis votre navigateur, puis touchez « Installer ».'],
                            ['Connectez-vous', 'Utilisez le même e-mail et le même mot de passe que sur le site. Choisissez votre boutique, c’est prêt !'],
                        ].map(([title, text], i) => (
                            <li key={title} className="flex gap-3">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                    {i + 1}
                                </span>
                                <div>
                                    <p className="text-sm font-semibold">{title}</p>
                                    <p className="text-sm text-muted-foreground">{text}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                    <p className="mt-5 flex items-start gap-2 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        L’application est publiée par My Store Asap. Les mises à jour vous sont proposées directement dans
                        l’application. Disponible sur Android uniquement pour le moment.
                    </p>
                </div>

                {/* Mobile QR + notes */}
                <div className="space-y-6">
                    <div className="flex flex-col items-center rounded-2xl border bg-white p-6 text-center dark:bg-gray-900 md:hidden">
                        <div className="rounded-xl bg-white p-3">
                            <QRCode value={app.download_url} size={140} />
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">Envoyez ce lien à votre équipe : {app.download_url}</p>
                    </div>
                    {app.notes.length > 0 && (
                        <div className="rounded-2xl border bg-white p-6 dark:bg-gray-900">
                            <h3 className="text-base font-bold">Nouveautés de la version {app.version_name}</h3>
                            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                                {app.notes.map((note) => (
                                    <li key={note} className="flex gap-2">
                                        <span className="text-emerald-600">•</span>
                                        {note}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    <div className="rounded-2xl border bg-white p-6 dark:bg-gray-900">
                        <div className="flex items-center gap-2">
                            <Store className="h-5 w-5 text-emerald-600" />
                            <h3 className="text-base font-bold">Plusieurs boutiques ?</h3>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground">
                            Passez d’une boutique à l’autre directement dans l’application.
                        </p>
                    </div>
                </div>
            </div>

            {/* Features */}
            <div className="rounded-2xl border bg-white p-6 dark:bg-gray-900">
                <h3 className="text-base font-bold">Tout ce que vous pouvez faire depuis l’application</h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {FEATURES.map(({ icon: Icon, title, text }) => (
                        <div key={title} className="flex gap-3 rounded-xl border p-4">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950">
                                <Icon className="h-5 w-5" />
                            </span>
                            <div>
                                <p className="text-sm font-semibold">{title}</p>
                                <p className="text-sm text-muted-foreground">{text}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
