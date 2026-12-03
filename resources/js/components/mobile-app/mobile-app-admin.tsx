import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/custom-toast';
import { router } from '@inertiajs/react';
import { Copy, Download, FileArchive, Save, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import QRCode from 'react-qr-code';
import type { MobileAppInfo } from './types';

interface Props {
    app: MobileAppInfo;
    uploadLimitMb: number | null;
}

export default function MobileAppAdmin({ app, uploadLimitMb }: Props) {
    const build = () => ({
        enabled: app.enabled || (!app.apk_path && !app.external_url),
        version_name: app.version_name || '1.2.0',
        version_code: app.version_code ? String(app.version_code) : '3',
        notes: app.notes.join('\n'),
        force: app.force,
        external_url: app.external_url || '',
    });
    const [form, setForm] = useState(build);
    const [apk, setApk] = useState<File | null>(null);
    const [progress, setProgress] = useState<number | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => setForm(build()), [app]);

    const set = (field: string, value: string | boolean) => setForm((prev) => ({ ...prev, [field]: value }));

    const tooBig = !!(apk && uploadLimitMb && apk.size / 1048576 > uploadLimitMb);

    const submit = (e: React.FormEvent, extra: Record<string, any> = {}) => {
        e.preventDefault();
        if (tooBig) {
            toast.error(`Le fichier dépasse la limite du serveur (${uploadLimitMb} Mo). Utilisez un lien de téléchargement.`);
            return;
        }
        router.post(
            route('mobile-app.update'),
            { ...form, ...(apk ? { apk } : {}), ...extra },
            {
                forceFormData: true,
                preserveScroll: true,
                onProgress: (event) => setProgress(event?.percentage ?? null),
                onSuccess: () => {
                    setApk(null);
                    setErrors({});
                },
                onError: (errs) => {
                    setErrors(errs as Record<string, string>);
                    toast.error(Object.values(errs)[0] as string);
                },
                onFinish: () => setProgress(null),
            },
        );
    };

    const copyLink = () => {
        navigator.clipboard?.writeText(app.download_url);
        toast.success('Lien copié');
    };

    return (
        <div className="grid gap-6 lg:grid-cols-3">
            <form onSubmit={submit} className="space-y-6 rounded-2xl border bg-white p-6 dark:bg-gray-900 lg:col-span-2">
                <div className="flex items-center justify-between rounded-xl border bg-muted/20 p-4">
                    <div>
                        <Label htmlFor="enabled">Publier l’application</Label>
                        <p className="text-sm text-muted-foreground">
                            Affiche la bannière « enfin disponible » et la page de téléchargement à tous les vendeurs.
                        </p>
                    </div>
                    <Switch id="enabled" checked={form.enabled} onCheckedChange={(v) => set('enabled', v)} />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="version_name">Version affichée</Label>
                        <Input id="version_name" value={form.version_name} onChange={(e) => set('version_name', e.target.value)} placeholder="1.2.0" />
                        {errors.version_name && <p className="text-xs text-red-600">{errors.version_name}</p>}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="version_code">Code de version (versionCode Android)</Label>
                        <Input id="version_code" type="number" min={1} value={form.version_code} onChange={(e) => set('version_code', e.target.value)} placeholder="3" />
                        <p className="text-xs text-muted-foreground">
                            Celui de <code>mobile/app.json</code> (android.versionCode). L’app propose la mise à jour quand ce nombre augmente.
                        </p>
                        {errors.version_code && <p className="text-xs text-red-600">{errors.version_code}</p>}
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label>Fichier APK</Label>
                    {app.apk_path && !apk && (
                        <div className="flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm">
                            <FileArchive className="h-5 w-5 text-emerald-600" />
                            <span className="flex-1 truncate">
                                {app.apk_path.split('/').pop()}
                                {app.size_mb ? ` · ${app.size_mb} Mo` : ''}
                            </span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-red-600"
                                onClick={(e) => {
                                    if (confirm('Supprimer le fichier APK du serveur ?')) submit(e as any, { remove_apk: true });
                                }}
                            >
                                <Trash2 className="mr-1 h-4 w-4" /> Supprimer
                            </Button>
                        </div>
                    )}
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm hover:bg-muted/30">
                        <Upload className="h-6 w-6 text-muted-foreground" />
                        <span className="font-medium">{apk ? apk.name : app.apk_path ? 'Remplacer par un nouvel APK' : 'Choisir le fichier APK'}</span>
                        <span className="text-xs text-muted-foreground">
                            {apk ? `${(apk.size / 1048576).toFixed(1)} Mo` : `Taille maximale acceptée par le serveur : ${uploadLimitMb || '?'} Mo`}
                        </span>
                        <input type="file" accept=".apk,application/vnd.android.package-archive" className="hidden" onChange={(e) => setApk(e.target.files?.[0] || null)} />
                    </label>
                    {tooBig && (
                        <p className="text-xs text-red-600">
                            Ce fichier dépasse la limite du serveur ({uploadLimitMb} Mo). Augmentez « upload_max_filesize » et « post_max_size » dans
                            cPanel (Sélecteur de version PHP → Options), ou hébergez l’APK ailleurs et collez le lien ci-dessous.
                        </p>
                    )}
                    {errors.apk && <p className="text-xs text-red-600">{errors.apk}</p>}
                    {progress !== null && (
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                        </div>
                    )}
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="external_url">Ou lien de téléchargement direct (si l’APK est hébergé ailleurs)</Label>
                    <Input id="external_url" value={form.external_url} onChange={(e) => set('external_url', e.target.value)} placeholder="https://…/mystoreasap-vendeur.apk" />
                    <p className="text-xs text-muted-foreground">Utilisé seulement s’il n’y a pas de fichier APK envoyé ci-dessus. Le lien doit télécharger directement le fichier.</p>
                    {errors.external_url && <p className="text-xs text-red-600">{errors.external_url}</p>}
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="notes">Nouveautés (une par ligne)</Label>
                    <Textarea id="notes" rows={4} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder={'Notifications de nouvelles commandes\nAjout de produits avec photo'} />
                </div>

                <div className="flex items-center justify-between rounded-xl border p-4">
                    <div>
                        <Label htmlFor="force">Mise à jour obligatoire</Label>
                        <p className="text-sm text-muted-foreground">Les vendeurs qui ont une ancienne version devront mettre à jour.</p>
                    </div>
                    <Switch id="force" checked={form.force} onCheckedChange={(v) => set('force', v)} />
                </div>

                <div className="flex justify-end">
                    <Button type="submit" disabled={progress !== null}>
                        <Save className="mr-2 h-4 w-4" />
                        {progress !== null ? `Envoi… ${Math.round(progress)} %` : 'Enregistrer'}
                    </Button>
                </div>
            </form>

            <div className="space-y-6">
                <div className="rounded-2xl border bg-white p-6 dark:bg-gray-900">
                    <h3 className="text-base font-bold">Statut</h3>
                    <dl className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between">
                            <dt className="text-muted-foreground">Publication</dt>
                            <dd className={app.enabled ? 'font-semibold text-emerald-600' : 'font-semibold text-amber-600'}>
                                {app.enabled ? 'En ligne' : 'Non publiée'}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-muted-foreground">Version</dt>
                            <dd>{app.version_name ? `${app.version_name} (${app.version_code})` : '—'}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-muted-foreground">Mise en ligne</dt>
                            <dd>{app.released_at ? new Date(app.released_at).toLocaleDateString('fr-FR') : '—'}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-muted-foreground">Téléchargements</dt>
                            <dd className="font-semibold">{app.downloads}</dd>
                        </div>
                    </dl>
                </div>

                {app.enabled && (
                    <div className="flex flex-col items-center rounded-2xl border bg-white p-6 text-center dark:bg-gray-900">
                        <div className="rounded-xl bg-white p-3">
                            <QRCode value={app.download_url} size={140} />
                        </div>
                        <p className="mt-3 break-all text-xs text-muted-foreground">{app.download_url}</p>
                        <div className="mt-3 flex gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={copyLink}>
                                <Copy className="mr-1 h-4 w-4" /> Copier le lien
                            </Button>
                            <Button type="button" variant="outline" size="sm" asChild>
                                <a href={app.download_url}>
                                    <Download className="mr-1 h-4 w-4" /> Tester
                                </a>
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
