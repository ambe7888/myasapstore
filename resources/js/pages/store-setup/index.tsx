import React, { useEffect, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, Rocket, Store as StoreIcon, Tag, Truck, Upload, Wallet, Palette, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import MediaLibraryModal from '@/components/MediaLibraryModal';
import { toast } from '@/components/custom-toast';
import axios from 'axios';
import { getImageUrl } from '@/utils/image-helper';
import { getStoreThemes } from '@/data/storeThemes';

interface Zone {
  name: string;
  cost: string;
  delivery_time: string;
}

interface Props {
  store: { id: number; name: string; slug: string; phone: string | null; theme: string; logo: string };
  availableThemes: string[] | null;
  existingCategories: string[];
  popularCategories?: string[];
  popularShipping?: Zone[];
  cod: boolean;
}

// Concrete product categories only - strictly no "Promotions" or "Nouveautés"
const DEFAULT_CONCRETE_CATEGORIES = [
  'Mode Femme',
  'Mode Homme',
  'Chaussures & Baskets',
  'Sacs & Maroquinerie',
  'Téléphones & Tablettes',
  'Accessoires Téléphone',
  'Électronique & High-Tech',
  'Parfums & Senteurs',
  'Beauté, Cosmétiques & Soins',
  'Mèches, Perruques & Cheveux',
  'Bijoux & Montres',
  'Maison, Déco & Cuisine',
  'Alimentation & Épicerie fine',
  'Bébés & Enfants',
  'Santé & Bien-être',
  'Sport & Fitness',
  'Auto & Moto',
];

const FORBIDDEN_CATEGORY_WORDS = [
  'promotion', 'promotions', 'promo', 'promos', 'nouveauté', 'nouveautés', 'nouveau', 'nouvelle', 'offres', 'deals'
];

// Delivery zones with real cities and communes
const DEFAULT_ZONE_PRESETS: Zone[] = [
  { name: 'Abidjan (Cocody, Plateau, Marcory)', cost: '1000', delivery_time: 'Sous 24h' },
  { name: 'Abidjan (Yopougon, Abobo)', cost: '1500', delivery_time: 'Sous 24h' },
  { name: 'Grand-Bassam & Bingerville', cost: '2000', delivery_time: '24h à 48h' },
  { name: 'Intérieur du pays (Bouaké, Yamoussoukro...)', cost: '3000', delivery_time: '2 à 4 jours' },
];

const QUICK_COMMUNE_SUGGESTIONS: Zone[] = [
  { name: 'Abidjan (Cocody)', cost: '1000', delivery_time: 'Sous 24h' },
  { name: 'Abidjan (Yopougon)', cost: '1500', delivery_time: 'Sous 24h' },
  { name: 'Abidjan (Marcory / Koumassi)', cost: '1000', delivery_time: 'Sous 24h' },
  { name: 'Abidjan (Plateau / Treichville)', cost: '1000', delivery_time: 'Sous 24h' },
  { name: 'Abidjan (Abobo / Anyama)', cost: '1500', delivery_time: 'Sous 24h' },
  { name: 'Grand-Bassam', cost: '2000', delivery_time: '24h à 48h' },
  { name: 'Bingerville', cost: '1500', delivery_time: 'Sous 24h' },
  { name: 'Yamoussoukro', cost: '3000', delivery_time: '24h à 48h' },
  { name: 'Bouaké', cost: '3000', delivery_time: '24h à 48h' },
  { name: 'San-Pédro', cost: '3500', delivery_time: '2 à 3 jours' },
  { name: 'Korhogo', cost: '3500', delivery_time: '2 à 4 jours' },
  { name: 'Intérieur du pays', cost: '3000', delivery_time: '2 à 4 jours' },
  { name: 'Livraison Express (Abidjan)', cost: '2500', delivery_time: 'Sous 2h à 4h' },
  { name: 'Retrait sur place (Gratuit)', cost: '0', delivery_time: 'Immédiat' },
];

const STEPS = [
  { key: 'store', label: 'Boutique', icon: StoreIcon },
  { key: 'categories', label: 'Catégories', icon: Tag },
  { key: 'shipping', label: 'Livraison', icon: Truck },
  { key: 'payment', label: 'Paiement', icon: Wallet },
  { key: 'theme', label: 'Thème', icon: Palette },
];

export default function StoreSetup({
  store,
  availableThemes,
  existingCategories,
  popularCategories = [],
  popularShipping = [],
  cod
}: Props) {
  const { errors } = usePage().props as any;
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Meta Pixel conversion events (only active when the platform pixel is installed).
  const track = (event: string, custom = false) => {
    try { (window as any).fbq?.(custom ? 'trackCustom' : 'track', event); } catch { /* ignore */ }
  };
  useEffect(() => {
    try {
      if (!sessionStorage.getItem('fb_reg_tracked')) {
        track('CompleteRegistration');
        sessionStorage.setItem('fb_reg_tracked', '1');
      }
    } catch { /* ignore */ }
  }, []);

  const [name, setName] = useState(store.name);
  const [phone, setPhone] = useState(store.phone || '');
  const [logo, setLogo] = useState(store.logo && !store.logo.endsWith('/media/logo.png') ? store.logo : '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);

  // Sends the picked image to the media library (same endpoint as the library's own upload) and uses it as logo.
  const uploadLogo = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Choisissez une image (PNG, JPG, WEBP…).');
      return;
    }
    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append('files[]', file);
      const { data } = await axios.post(route('api.media.batch'), formData, {
        headers: { Accept: 'application/json' },
      });
      const url = data?.data?.[0]?.url;
      if (url) {
        setLogo(url);
        toast.success('Logo ajouté');
      } else {
        toast.error(data?.errors?.[0] || data?.message || "Le logo n'a pas pu être envoyé.");
      }
    } catch (error: any) {
      const res = error?.response?.data;
      toast.error(res?.errors?.[0] || res?.message || "Le logo n'a pas pu être envoyé. Réessayez.");
    } finally {
      setUploadingLogo(false);
    }
  };
  const [categories, setCategories] = useState<string[]>([]);
  const [customCategory, setCustomCategory] = useState('');
  const [zones, setZones] = useState<Zone[]>(DEFAULT_ZONE_PRESETS);
  const [codEnabled, setCodEnabled] = useState(true);
  const [theme, setTheme] = useState(store.theme);

  const themes = getStoreThemes().filter(t => availableThemes === null || availableThemes.includes(t.id));
  const taken = (existingCategories || []).map(c => c.toLowerCase());

  // Merge server popular categories with concrete presets, strictly excluding promo/nouveauté
  const suggestedCategories = Array.from(new Set([
    ...(popularCategories || []),
    ...DEFAULT_CONCRETE_CATEGORIES,
  ])).filter(c => !FORBIDDEN_CATEGORY_WORDS.some(w => c.toLowerCase().includes(w)));

  // Merge server popular shipping with real city presets
  const availableQuickZones = Array.from(
    new Map([
      ...QUICK_COMMUNE_SUGGESTIONS.map(z => [z.name.toLowerCase().trim(), z]),
      ...(popularShipping || []).map(z => [z.name.toLowerCase().trim(), z]),
    ]).values()
  );

  const toggleCategory = (c: string) =>
    setCategories(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]));

  const addCustomCategory = () => {
    const c = customCategory.trim();
    if (c && !categories.some(x => x.toLowerCase() === c.toLowerCase())) {
      setCategories(prev => [...prev, c]);
    }
    setCustomCategory('');
  };

  const updateZone = (i: number, key: keyof Zone, value: string) =>
    setZones(prev => prev.map((z, j) => (j === i ? { ...z, [key]: value } : z)));

  const canNext = step !== 0 || name.trim().length > 0;
  const last = step === STEPS.length - 1;

  const finish = () => {
    track('StoreSetupCompleted', true);
    setSaving(true);
    const targetUrl = (() => {
      try { return route('store-setup.complete'); } catch { return '/store-setup'; }
    })();
    router.post(targetUrl, {
      store_name: name,
      phone,
      logo,
      theme,
      categories,
      shipping: zones.filter(z => z.name.trim()),
      cod: codEnabled,
    } as any, { onFinish: () => setSaving(false) });
  };

  const skip = () => {
    const targetUrl = (() => {
      try { return route('store-setup.skip'); } catch { return '/store-setup/skip'; }
    })();
    router.post(targetUrl);
  };

  return (
    <>
      <Head title="Configuration de votre boutique" />
      <div className="min-h-screen bg-slate-50/70 py-6 sm:py-10">
        <div className="max-w-3xl mx-auto px-4">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-slate-900">Bienvenue ! Configurons votre boutique</h1>
            <p className="text-sm text-slate-500 mt-1">5 étapes rapides pour lancer vos ventes. Modifiable à tout moment.</p>
          </div>

          {/* Stepper avec le vert émeraude du thème de la plateforme */}
          <div className="flex items-center justify-between mb-6">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const done = i < step;
              const active = i === step;
              return (
                <React.Fragment key={s.key}>
                  <div className="flex flex-col items-center gap-1.5 min-w-0">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all ${
                      done ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                        : active ? 'bg-emerald-600 border-emerald-600 text-white shadow-md ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 text-slate-400'}`}>
                      {done ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                    </div>
                    <span className={`text-[11px] font-medium hidden sm:block ${active ? 'text-emerald-700 font-semibold' : done ? 'text-emerald-600' : 'text-slate-400'}`}>{s.label}</span>
                  </div>
                  {i < STEPS.length - 1 && <div className={`flex-1 h-0.5 mx-1.5 sm:mx-2 transition-colors ${i < step ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
                </React.Fragment>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-8">
            {/* Étape 1 : Identité de la boutique */}
            {step === 0 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Votre boutique</h2>
                  <p className="text-sm text-slate-500">Le nom et les coordonnées visibles par vos clients.</p>
                </div>
                <div className="space-y-2">
                  <Label>Nom de la boutique *</Label>
                  <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex : Ma Boutique Express" className="focus-visible:ring-emerald-500" />
                </div>
                <div className="space-y-2">
                  <Label>Numéro WhatsApp / Téléphone</Label>
                  <Input value={phone} onChange={e => setPhone(e.target.value)} placeholder="Ex : +225 07 00 00 00 00" className="focus-visible:ring-emerald-500" />
                </div>
                <div className="space-y-2">
                  <Label>Logo de la boutique</Label>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden">
                      {logo ? <img src={getImageUrl(logo)} alt="Logo" className="w-full h-full object-contain" /> : <StoreIcon className="h-8 w-8 text-slate-300" />}
                    </div>
                    <div className="flex flex-col gap-2">
                      {/* A brand-new account has an empty media library: upload straight from the device. */}
                      <label className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 ${uploadingLogo ? 'pointer-events-none opacity-70' : ''}`}>
                        {uploadingLogo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                        {uploadingLogo ? 'Envoi en cours…' : logo ? 'Changer le logo' : 'Téléverser mon logo'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                          className="hidden"
                          onChange={e => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) uploadLogo(file);
                          }}
                        />
                      </label>
                      <button type="button" onClick={() => setMediaOpen(true)} className="text-left text-xs font-medium text-emerald-700 hover:underline">
                        ou choisir dans la médiathèque
                      </button>
                      {logo && (
                        <button type="button" onClick={() => setLogo('')} className="text-left text-xs text-slate-400 hover:text-red-600">
                          Retirer le logo
                        </button>
                      )}
                    </div>
                  </div>
                  <MediaLibraryModal
                    isOpen={mediaOpen}
                    onClose={() => setMediaOpen(false)}
                    onSelect={(url: string) => {
                      setLogo(url);
                      setMediaOpen(false);
                    }}
                  />
                  <p className="text-xs text-slate-400">Facultatif, modifiable plus tard dans vos paramètres.</p>
                </div>
              </div>
            )}

            {/* Étape 2 : Catégories concrètes de produits */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Vos catégories de produits</h2>
                  <p className="text-sm text-slate-500">Sélectionnez les catégories correspondant à vos produits ou créez les vôtres.</p>
                </div>
                <div className="flex flex-wrap gap-2 max-h-72 overflow-y-auto pr-1">
                  {suggestedCategories.filter(c => !taken.includes(c.toLowerCase())).map(c => {
                    const on = categories.includes(c);
                    return (
                      <button key={c} type="button" onClick={() => toggleCategory(c)}
                        className={`px-3.5 py-2 rounded-full text-sm font-medium border transition-all ${
                          on ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm'
                             : 'border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-700'
                        }`}>
                        {on && <Check className="inline h-3.5 w-3.5 mr-1 text-emerald-600" />}{c}
                      </button>
                    );
                  })}
                  {categories.filter(c => !suggestedCategories.includes(c)).map(c => (
                    <button key={c} type="button" onClick={() => toggleCategory(c)}
                      className="px-3.5 py-2 rounded-full text-sm font-medium border border-emerald-500 bg-emerald-50 text-emerald-800 flex items-center gap-1 shadow-sm">
                      {c} <X className="h-3.5 w-3.5 text-emerald-600" />
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input value={customCategory} onChange={e => setCustomCategory(e.target.value)} placeholder="Ajouter une autre catégorie (ex : Lunettes de soleil)"
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomCategory(); } }}
                    className="focus-visible:ring-emerald-500" />
                  <Button type="button" variant="outline" onClick={addCustomCategory} className="hover:border-emerald-500 hover:text-emerald-700">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* Étape 3 : Zones de livraison avec vraies communes et villes */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Zones et tarifs de livraison</h2>
                  <p className="text-sm text-slate-500">Indiquez vos zones de livraison et le tarif appliqué (0 = gratuit).</p>
                </div>
                <div className="space-y-3">
                  {zones.map((z, i) => (
                    <div key={i} className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50">
                      <div className="flex gap-2">
                        <Input value={z.name} onChange={e => updateZone(i, 'name', e.target.value)} placeholder="Ville ou commune (ex : Abidjan - Yopougon)" className="bg-white focus-visible:ring-emerald-500" />
                        <Button type="button" variant="ghost" size="icon" onClick={() => setZones(prev => prev.filter((_, j) => j !== i))} className="hover:text-rose-600">
                          <X className="h-4 w-4 text-slate-400" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="text-xs text-slate-500 mb-1 block">Tarif livraison (FCFA)</Label>
                          <Input type="number" min={0} value={z.cost} onChange={e => updateZone(i, 'cost', e.target.value)} placeholder="1000" className="bg-white focus-visible:ring-emerald-500" />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500 mb-1 block">Délai estimé</Label>
                          <Input value={z.delivery_time} onChange={e => updateZone(i, 'delivery_time', e.target.value)} placeholder="Sous 24h" className="bg-white focus-visible:ring-emerald-500" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold text-slate-600">Suggestions rapides (villes & communes) :</p>
                  <div className="flex flex-wrap gap-2">
                    {availableQuickZones.filter(p => !zones.some(z => z.name.toLowerCase() === p.name.toLowerCase())).map(p => (
                      <Button key={p.name} type="button" variant="outline" size="sm" onClick={() => setZones(prev => [...prev, p])} className="text-xs hover:border-emerald-500 hover:text-emerald-700">
                        <Plus className="h-3.5 w-3.5 mr-1 text-emerald-600" /> {p.name} ({p.cost > '0' ? `${p.cost} F` : 'Gratuit'})
                      </Button>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={() => setZones(prev => [...prev, { name: '', cost: '1000', delivery_time: 'Sous 24h' }])} className="text-xs hover:border-emerald-500 hover:text-emerald-700">
                      <Plus className="h-3.5 w-3.5 mr-1" /> Autre commune
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Étape 4 : Paiement */}
            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Mode de paiement initial</h2>
                  <p className="text-sm text-slate-500">Moyen de règlement le plus utilisé par vos clients.</p>
                </div>
                <button type="button" onClick={() => setCodEnabled(v => !v)}
                  className={`w-full flex items-center justify-between rounded-xl border-2 p-4 text-left transition-all ${
                    codEnabled ? 'border-emerald-500 bg-emerald-50/80 shadow-sm' : 'border-slate-200'
                  }`}>
                  <div>
                    <p className="font-semibold text-slate-900">Paiement à la livraison</p>
                    <p className="text-sm text-slate-600 mt-0.5">Le client règle en espèces lors de la réception de son colis.</p>
                  </div>
                  <div className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ml-3 ${codEnabled ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                    <div className={`w-6 h-6 bg-white rounded-full shadow transition-transform ${codEnabled ? 'translate-x-5' : ''}`} />
                  </div>
                </button>
                <p className="text-xs text-slate-400">Mobile Money (Wave, Orange, MTN, Moov), cartes et virements sont configurables dans vos paramètres.</p>
              </div>
            )}

            {/* Étape 5 : Thème de la boutique */}
            {step === 4 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Choisissez votre thème</h2>
                  <p className="text-sm text-slate-500">L'apparence de votre boutique. Vous pourrez la personnaliser à tout moment.</p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[28rem] overflow-y-auto pr-1">
                  {themes.map(t => (
                    <button key={t.id} type="button" onClick={() => setTheme(t.id)}
                      className={`text-left rounded-xl border-2 overflow-hidden transition-all ${
                        theme === t.id ? 'border-emerald-500 shadow-md ring-2 ring-emerald-500/20' : 'border-slate-100 hover:border-slate-300'
                      }`}>
                      <div className="relative aspect-[4/3] bg-slate-100">
                        <img src={t.thumbnail} alt={t.name} loading="lazy" className="w-full h-full object-cover object-top"
                          onError={e => { (e.target as HTMLImageElement).src = `https://placehold.co/300x225?text=${encodeURIComponent(t.name)}`; }} />
                        {theme === t.id && (
                          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
                            <Check className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                      <p className="px-3 py-2 text-sm font-semibold text-slate-800 truncate">{t.name}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {errors && Object.keys(errors).length > 0 && (
              <div className="mt-4 p-3 text-sm text-rose-700 bg-rose-50 rounded-xl border border-rose-200">
                {Object.values(errors)[0] as string}
              </div>
            )}

            <div className="flex items-center justify-between mt-8 pt-4 border-t border-slate-100">
              <Button type="button" variant="ghost" disabled={step === 0} onClick={() => setStep(s => s - 1)} className="gap-1">
                <ChevronLeft className="h-4 w-4" /> Retour
              </Button>
              {last ? (
                <Button type="button" onClick={finish} disabled={saving} size="lg"
                  className="gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-md">
                  <Rocket className="h-5 w-5" /> {saving ? 'Création…' : 'Ouvrir ma boutique'}
                </Button>
              ) : (
                <Button type="button" disabled={!canNext} onClick={() => setStep(s => s + 1)}
                  className="gap-1 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm">
                  Continuer <ChevronRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          <div className="text-center mt-4">
            <button type="button" onClick={skip} className="text-xs text-slate-400 hover:text-slate-600 underline">
              Passer la configuration, je le ferai plus tard
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
