import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import MediaLibraryButton from '@/components/MediaLibraryButton';
import { getImageUrl } from '@/utils/image-helper';

interface Block {
  type: string;
  settings: Record<string, any>;
}

interface Props {
  block: Block;
  product: any;
  onChange: (settings: Record<string, any>) => void;
}

const QUICK_COLORS = ['#16a34a', '#0f172a', '#4f46e5', '#e11d48', '#ea580c', '#0284c7', '#ffffff', '#f8fafc'];

const ICON_OPTIONS = [
  { value: 'check', label: 'Validation' },
  { value: 'sparkles', label: 'Qualité' },
  { value: 'truck', label: 'Livraison' },
  { value: 'shield', label: 'Garantie' },
  { value: 'lock', label: 'Sécurité' },
  { value: 'refresh-cw', label: 'Échange / Retour' },
  { value: 'award', label: 'Récompense' },
  { value: 'zap', label: 'Rapidité' },
  { value: 'heart', label: 'Coup de cœur' },
  { value: 'clock', label: 'Gain de temps' },
  { value: 'star', label: 'Étoile' },
  { value: 'gift', label: 'Cadeau' },
  { value: 'headphones', label: 'Support 7j/7' },
  { value: 'credit-card', label: 'Paiement' },
];

// ─── Reusable field helpers ───────────────────────────────────────────────────

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-3 pb-4 border-b border-slate-100 last:border-b-0 last:pb-0">
    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
    {children}
  </div>
);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <Label className="text-xs font-medium text-slate-700">{label}</Label>
    {children}
  </div>
);

const ColorField = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <Field label={label}>
    <div className="flex gap-2 items-center">
      <input
        type="color"
        className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 bg-white p-0.5 shrink-0"
        value={value && value.startsWith('#') ? value : '#ffffff'}
        onChange={(e) => onChange(e.target.value)}
      />
      <Input
        className="h-8 text-xs font-mono flex-1 bg-white"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="#ffffff"
      />
    </div>
    <div className="flex items-center gap-1.5 pt-1">
      {QUICK_COLORS.map((hex) => (
        <button
          key={hex}
          type="button"
          onClick={() => onChange(hex)}
          className={`w-4 h-4 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
            value?.toLowerCase() === hex ? 'ring-2 ring-indigo-500 ring-offset-1' : 'border-slate-300'
          }`}
          style={{ backgroundColor: hex }}
          title={hex}
        />
      ))}
    </div>
  </Field>
);

const TextareaField = ({
  label,
  value,
  onChange,
  rows = 3,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) => (
  <Field label={label}>
    <textarea
      rows={rows}
      placeholder={placeholder}
      className="w-full text-xs rounded-lg border border-slate-200 bg-white p-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400"
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
    />
  </Field>
);

const ToggleRow = ({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) => (
  <label
    htmlFor={id}
    className="flex items-center justify-between gap-2 py-1 text-xs font-medium text-slate-700 cursor-pointer select-none"
  >
    <span>{label}</span>
    <input
      type="checkbox"
      id={id}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
    />
  </label>
);

const selectClass =
  'w-full h-8 text-xs rounded-lg border border-slate-200 bg-white px-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400';

// ─── Main Inspector ──────────────────────────────────────────────────────────

export default function FunnelBlockEditor({ block, onChange }: Props) {
  const { t } = useTranslation();
  const s = block.settings || {};

  const set = (key: string, value: any) => onChange({ ...s, [key]: value });
  const setArr = (key: string, arr: any[]) => onChange({ ...s, [key]: arr });

  // ─── Announcement bar ─────────────────────────────────────────────────────
  if (block.type === 'announcement')
    return (
      <div className="p-4 space-y-5">
        <Section title="Contenu">
          <Field label="Badge (optionnel)">
            <Input className="h-8 text-xs" placeholder="Ex : OFFRE DU JOUR" value={s.badge || ''} onChange={(e) => set('badge', e.target.value)} />
          </Field>
          <TextareaField label="Texte du bandeau" value={s.text || ''} onChange={(v) => set('text', v)} rows={2} />
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur de fond" value={s.bg_color || '#0f172a'} onChange={(v) => set('bg_color', v)} />
          <ColorField label="Couleur du texte" value={s.text_color || '#ffffff'} onChange={(v) => set('text_color', v)} />
        </Section>
      </div>
    );

  // ─── Hero ──────────────────────────────────────────────────────────────────
  if (block.type === 'hero')
    return (
      <div className="p-4 space-y-5">
        <Section title="Contenu">
          <Field label="Badge supérieur">
            <Input className="h-8 text-xs" placeholder="Ex : BEST-SELLER" value={s.badge || ''} onChange={(e) => set('badge', e.target.value)} />
          </Field>
          <Field label="Titre principal">
            <Input className="h-8 text-xs" value={s.headline || ''} onChange={(e) => set('headline', e.target.value)} />
          </Field>
          <TextareaField label="Sous-titre" value={s.subheadline || ''} onChange={(v) => set('subheadline', v)} rows={2} />
          <Field label="Texte du bouton">
            <Input className="h-8 text-xs" value={s.cta_text || ''} onChange={(e) => set('cta_text', e.target.value)} />
          </Field>
          <Field label="Texte sous le bouton">
            <Input className="h-8 text-xs" value={s.secondary_text || ''} onChange={(e) => set('secondary_text', e.target.value)} />
          </Field>
          <Field label="Texte note clients">
            <Input className="h-8 text-xs" placeholder="4.9/5 · +500 clients" value={s.rating_text || ''} onChange={(e) => set('rating_text', e.target.value)} />
          </Field>
        </Section>

        <Section title="Image & Disposition">
          <Field label="Disposition">
            <select className={selectClass} value={s.image_position || 'right'} onChange={(e) => set('image_position', e.target.value)}>
              <option value="right">Split — Image à droite</option>
              <option value="left">Split — Image à gauche</option>
              <option value="center">Centré (style Systeme.io)</option>
            </select>
          </Field>
          <Field label="Espacement vertical">
            <select className={selectClass} value={s.padding || 'large'} onChange={(e) => set('padding', e.target.value)}>
              <option value="small">Compact</option>
              <option value="medium">Moyen</option>
              <option value="large">Grand</option>
            </select>
          </Field>
          <Field label="Image personnalisée (optionnel)">
            <div className="flex items-center gap-2">
              <MediaLibraryButton
                selectedUrl={s.custom_image || ''}
                onSelect={(url) => set('custom_image', url)}
                buttonText="Choisir"
              />
              {s.custom_image && (
                <>
                  <img src={getImageUrl(s.custom_image)} alt="" className="w-9 h-9 rounded-lg object-cover border border-slate-200" />
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => set('custom_image', '')}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </>
              )}
            </div>
          </Field>
          <ToggleRow id="hero_img" label="Afficher l'image" checked={s.show_image !== false} onChange={(v) => set('show_image', v)} />
          <ToggleRow id="hero_price" label="Afficher le prix produit" checked={s.show_price !== false} onChange={(v) => set('show_price', v)} />
          <ToggleRow id="hero_rating" label="Afficher la note clients" checked={s.show_rating !== false} onChange={(v) => set('show_rating', v)} />
        </Section>

        <Section title="Couleurs">
          <ColorField label="Couleur du bouton" value={s.cta_color || '#16a34a'} onChange={(v) => set('cta_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#0f172a'} onChange={(v) => set('bg_color', v)} />
          <ColorField label="Couleur du texte" value={s.text_color || '#ffffff'} onChange={(v) => set('text_color', v)} />
        </Section>
      </div>
    );

  // ─── Product Showcase ──────────────────────────────────────────────────────
  if (block.type === 'product_showcase')
    return (
      <div className="p-4 space-y-5">
        <Section title="Contenu">
          <Field label="Badge supérieur">
            <Input className="h-8 text-xs" value={s.eyebrow || ''} onChange={(e) => set('eyebrow', e.target.value)} />
          </Field>
          <Field label="Texte du bouton">
            <Input className="h-8 text-xs" value={s.cta_text || ''} onChange={(e) => set('cta_text', e.target.value)} />
          </Field>
          <TextareaField
            label="Points forts (un par ligne)"
            value={(s.highlights || []).join('\n')}
            onChange={(v) => set('highlights', v.split('\n').filter((l: string) => l.trim()))}
            rows={3}
          />
        </Section>

        <Section title="Affichage">
          <Field label="Disposition">
            <select className={selectClass} value={s.layout || 'image-left'} onChange={(e) => set('layout', e.target.value)}>
              <option value="image-left">Image à gauche</option>
              <option value="image-right">Image à droite</option>
            </select>
          </Field>
          <ToggleRow id="ps_gallery" label="Galerie miniatures" checked={s.show_gallery !== false} onChange={(v) => set('show_gallery', v)} />
          <ToggleRow id="ps_rating" label="Note & avis" checked={s.show_rating !== false} onChange={(v) => set('show_rating', v)} />
          <ToggleRow id="ps_price" label="Prix & remise" checked={s.show_price !== false} onChange={(v) => set('show_price', v)} />
          <ToggleRow id="ps_stock" label="Badge en stock" checked={s.show_stock !== false} onChange={(v) => set('show_stock', v)} />
          <ToggleRow id="ps_desc" label="Description courte" checked={s.show_description !== false} onChange={(v) => set('show_description', v)} />
          <ToggleRow id="ps_variants" label="Sélecteur de variantes" checked={s.show_variants !== false} onChange={(v) => set('show_variants', v)} />
        </Section>

        <Section title="Couleurs">
          <ColorField label="Couleur d'accent / bouton" value={s.cta_color || '#16a34a'} onChange={(v) => set('cta_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── Feature Split (NEW) ──────────────────────────────────────────────────
  if (block.type === 'feature_split')
    return (
      <div className="p-4 space-y-5">
        <Section title="Contenu">
          <Field label="Badge">
            <Input className="h-8 text-xs" value={s.badge || ''} onChange={(e) => set('badge', e.target.value)} />
          </Field>
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <TextareaField label="Description" value={s.description || ''} onChange={(v) => set('description', v)} rows={3} />
          <TextareaField
            label="Liste à puces (une par ligne)"
            value={(s.bullets || []).join('\n')}
            onChange={(v) => set('bullets', v.split('\n').filter((l: string) => l.trim()))}
            rows={3}
          />
        </Section>

        <Section title="Image & Bouton">
          <Field label="Image (vide = photo produit)">
            <div className="flex items-center gap-2">
              <MediaLibraryButton
                selectedUrl={s.image || ''}
                onSelect={(url) => set('image', url)}
                buttonText="Choisir"
              />
              {s.image && (
                <>
                  <img src={getImageUrl(s.image)} alt="" className="w-9 h-9 rounded-lg object-cover border border-slate-200" />
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => set('image', '')}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </>
              )}
            </div>
          </Field>
          <Field label="Position de l'image">
            <select className={selectClass} value={s.layout || 'image-left'} onChange={(e) => set('layout', e.target.value)}>
              <option value="image-left">Image à gauche</option>
              <option value="image-right">Image à droite</option>
            </select>
          </Field>
          <ToggleRow id="fs_cta" label="Afficher le bouton CTA" checked={s.show_cta !== false} onChange={(v) => set('show_cta', v)} />
          {s.show_cta !== false && (
            <Field label="Texte du bouton">
              <Input className="h-8 text-xs" value={s.cta_text || ''} onChange={(e) => set('cta_text', e.target.value)} />
            </Field>
          )}
        </Section>

        <Section title="Couleurs">
          <ColorField label="Couleur d'accent" value={s.cta_color || '#0f172a'} onChange={(v) => set('cta_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── Comparison Table (NEW) ───────────────────────────────────────────────
  if (block.type === 'comparison')
    return (
      <div className="p-4 space-y-5">
        <Section title="En-tête">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Colonne 1 (Nous)">
              <Input className="h-8 text-xs" value={s.our_label || ''} onChange={(e) => set('our_label', e.target.value)} />
            </Field>
            <Field label="Colonne 2 (Autres)">
              <Input className="h-8 text-xs" value={s.other_label || ''} onChange={(e) => set('other_label', e.target.value)} />
            </Field>
          </div>
        </Section>

        <Section title="Critères comparés">
          <div className="space-y-2.5">
            {(s.rows || []).map((row: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-2.5 space-y-2 border border-slate-200/80">
                <div className="flex items-center gap-1.5">
                  <Input
                    className="h-7 text-xs flex-1"
                    placeholder="Critère..."
                    value={row.feature || ''}
                    onChange={(e) => {
                      const next = [...(s.rows || [])];
                      next[i] = { ...row, feature: e.target.value };
                      setArr('rows', next);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => setArr('rows', (s.rows || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-slate-600">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={row.us !== false}
                      onChange={(e) => {
                        const next = [...(s.rows || [])];
                        next[i] = { ...row, us: e.target.checked };
                        setArr('rows', next);
                      }}
                    />
                    Nous : Oui
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!row.others}
                      onChange={(e) => {
                        const next = [...(s.rows || [])];
                        next[i] = { ...row, others: e.target.checked };
                        setArr('rows', next);
                      }}
                    />
                    Autres : Oui
                  </label>
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('rows', [...(s.rows || []), { feature: '', us: true, others: false }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter une ligne
            </Button>
          </div>
        </Section>

        <Section title="Couleurs">
          <ColorField label="Couleur d'accent" value={s.accent_color || '#16a34a'} onChange={(v) => set('accent_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#f8fafc'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── Stats Bar (NEW) ──────────────────────────────────────────────────────
  if (block.type === 'stats_bar')
    return (
      <div className="p-4 space-y-5">
        <Section title="Chiffres clés">
          <div className="space-y-2.5">
            {(s.items || []).map((item: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-2.5 space-y-2 border border-slate-200/80">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-semibold text-slate-500">Indicateur {i + 1}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setArr('items', (s.items || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3 w-3 text-rose-500" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    className="h-7 text-xs font-bold"
                    placeholder="10 000+"
                    value={item.value || ''}
                    onChange={(e) => {
                      const next = [...(s.items || [])];
                      next[i] = { ...item, value: e.target.value };
                      setArr('items', next);
                    }}
                  />
                  <Input
                    className="h-7 text-xs"
                    placeholder="Clients"
                    value={item.label || ''}
                    onChange={(e) => {
                      const next = [...(s.items || [])];
                      next[i] = { ...item, label: e.target.value };
                      setArr('items', next);
                    }}
                  />
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('items', [...(s.items || []), { value: '100%', label: 'Garantie' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter un chiffre
            </Button>
          </div>
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur de fond" value={s.bg_color || '#0f172a'} onChange={(v) => set('bg_color', v)} />
          <ColorField label="Couleur des chiffres" value={s.accent_color || '#34d399'} onChange={(v) => set('accent_color', v)} />
          <ColorField label="Couleur des libellés" value={s.text_color || '#ffffff'} onChange={(v) => set('text_color', v)} />
        </Section>
      </div>
    );

  // ─── Image Gallery (NEW) ──────────────────────────────────────────────────
  if (block.type === 'image_gallery')
    return (
      <div className="p-4 space-y-5">
        <Section title="En-tête & Colonnes">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
          <Field label="Colonnes (desktop)">
            <select className={selectClass} value={s.columns || 3} onChange={(e) => set('columns', Number(e.target.value))}>
              <option value={2}>2 colonnes</option>
              <option value={3}>3 colonnes</option>
              <option value={4}>4 colonnes</option>
            </select>
          </Field>
          <ToggleRow
            id="gal_prod"
            label="Utiliser les images du produit"
            checked={s.use_product_images !== false}
            onChange={(v) => set('use_product_images', v)}
          />
        </Section>

        <Section title="Images personnalisées">
          <div className="grid grid-cols-3 gap-2">
            {(s.images || []).map((img: string, i: number) => (
              <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 group">
                <img src={getImageUrl(img)} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setArr('images', (s.images || []).filter((_: any, j: number) => j !== i))}
                  className="absolute top-1 right-1 p-1 rounded-md bg-white/90 text-rose-600 shadow-xs cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <MediaLibraryButton
            onSelect={(url) => setArr('images', [...(s.images || []), url])}
            buttonText="Ajouter une photo"
          />
        </Section>

        <Section title="Style">
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── WhatsApp CTA (NEW) ───────────────────────────────────────────────────
  if (block.type === 'whatsapp_cta')
    return (
      <div className="p-4 space-y-5">
        <Section title="Contenu">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <TextareaField label="Sous-titre" value={s.subtitle || ''} onChange={(v) => set('subtitle', v)} rows={2} />
          <Field label="Texte du bouton">
            <Input className="h-8 text-xs" value={s.button_text || ''} onChange={(e) => set('button_text', e.target.value)} />
          </Field>
          <Field label="Numéro WhatsApp (indicatif inclus, vide = boutique)">
            <Input className="h-8 text-xs font-mono" placeholder="Ex : 2250700000000" value={s.phone || ''} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <TextareaField
            label="Message pré-rempli ({product})"
            value={s.prefill_message || ''}
            onChange={(v) => set('prefill_message', v)}
            rows={2}
          />
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur d'accent" value={s.accent_color || '#16a34a'} onChange={(v) => set('accent_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#f0fdf4'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── Benefits ─────────────────────────────────────────────────────────────
  if (block.type === 'benefits')
    return (
      <div className="p-4 space-y-5">
        <Section title="En-tête & Style">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
          <Field label="Affichage">
            <select className={selectClass} value={s.layout || 'cards'} onChange={(e) => set('layout', e.target.value)}>
              <option value="cards">Grille de cartes (Shopify)</option>
              <option value="list">Liste verticale</option>
            </select>
          </Field>
          <ColorField label="Couleur des icônes" value={s.accent_color || '#16a34a'} onChange={(v) => set('accent_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#f8fafc'} onChange={(v) => set('bg_color', v)} />
        </Section>

        <Section title="Bénéfices">
          <div className="space-y-2.5">
            {(s.items || []).map((item: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-3 space-y-2 border border-slate-200/80">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-semibold text-slate-500">Élément {i + 1}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setArr('items', (s.items || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3 w-3 text-rose-500" />
                  </Button>
                </div>
                <select
                  className={selectClass}
                  value={item.icon || 'check'}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, icon: e.target.value };
                    setArr('items', next);
                  }}
                >
                  {ICON_OPTIONS.map((ic) => (
                    <option key={ic.value} value={ic.value}>
                      Icône : {ic.label}
                    </option>
                  ))}
                </select>
                <Input
                  className="h-7 text-xs"
                  placeholder="Titre"
                  value={item.title || ''}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, title: e.target.value };
                    setArr('items', next);
                  }}
                />
                <Input
                  className="h-7 text-xs"
                  placeholder="Description"
                  value={item.description || ''}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, description: e.target.value };
                    setArr('items', next);
                  }}
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('items', [...(s.items || []), { icon: 'sparkles', title: '', description: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter un bénéfice
            </Button>
          </div>
        </Section>
      </div>
    );

  // ─── Testimonials ─────────────────────────────────────────────────────────
  if (block.type === 'testimonials')
    return (
      <div className="p-4 space-y-5">
        <Section title="En-tête & Affichage">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
          <Field label="Disposition">
            <select className={selectClass} value={s.layout || 'grid'} onChange={(e) => set('layout', e.target.value)}>
              <option value="grid">Grille 3 colonnes</option>
              <option value="list">Liste empilée</option>
            </select>
          </Field>
          <ToggleRow
            id="test_prod_rev"
            label="Utiliser les avis réels du produit (si disponibles)"
            checked={!!s.use_product_reviews}
            onChange={(v) => set('use_product_reviews', v)}
          />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>

        <Section title="Avis personnalisés">
          <div className="space-y-2.5">
            {(s.items || []).map((item: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-3 space-y-2 border border-slate-200/80">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-semibold text-slate-500">Avis {i + 1}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setArr('items', (s.items || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3 w-3 text-rose-500" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    className="h-7 text-xs"
                    placeholder="Nom"
                    value={item.name || ''}
                    onChange={(e) => {
                      const next = [...(s.items || [])];
                      next[i] = { ...item, name: e.target.value };
                      setArr('items', next);
                    }}
                  />
                  <Input
                    className="h-7 text-xs"
                    placeholder="Ville"
                    value={item.city || ''}
                    onChange={(e) => {
                      const next = [...(s.items || [])];
                      next[i] = { ...item, city: e.target.value };
                      setArr('items', next);
                    }}
                  />
                </div>
                <textarea
                  rows={2}
                  className="w-full text-xs rounded-lg border border-slate-200 p-2"
                  placeholder="Texte de l'avis"
                  value={item.text || ''}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, text: e.target.value };
                    setArr('items', next);
                  }}
                />
                <select
                  className={selectClass}
                  value={item.rating || 5}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, rating: Number(e.target.value) };
                    setArr('items', next);
                  }}
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} étoiles
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('items', [...(s.items || []), { name: '', city: '', text: '', rating: 5, verified: true }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter un avis
            </Button>
          </div>
        </Section>
      </div>
    );

  // ─── Countdown ────────────────────────────────────────────────────────────
  if (block.type === 'countdown')
    return (
      <div className="p-4 space-y-5">
        <Section title="Réglages">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Style visuel">
            <select className={selectClass} value={s.style || 'cards'} onChange={(e) => set('style', e.target.value)}>
              <option value="cards">Cartes chiffrées</option>
              <option value="banner">Bandeau compact</option>
              <option value="minimal">Minimaliste</option>
            </select>
          </Field>
          <Field label="Mode">
            <select className={selectClass} value={s.mode || 'duration'} onChange={(e) => set('mode', e.target.value)}>
              <option value="duration">Durée glissante (heures)</option>
              <option value="fixed_date">Date fixe</option>
            </select>
          </Field>
          {s.mode === 'fixed_date' ? (
            <Field label="Date de fin">
              <Input className="h-8 text-xs" type="datetime-local" value={s.end_date || ''} onChange={(e) => set('end_date', e.target.value)} />
            </Field>
          ) : (
            <Field label="Durée (en heures)">
              <Input className="h-8 text-xs" type="number" min={1} value={s.duration_hours || 6} onChange={(e) => set('duration_hours', Number(e.target.value))} />
            </Field>
          )}
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur de fond" value={s.bg_color || '#0f172a'} onChange={(v) => set('bg_color', v)} />
          <ColorField label="Couleur du texte" value={s.text_color || '#ffffff'} onChange={(v) => set('text_color', v)} />
          <ColorField label="Couleur d'accent" value={s.accent_color || '#ef4444'} onChange={(v) => set('accent_color', v)} />
        </Section>
      </div>
    );

  // ─── Urgency ──────────────────────────────────────────────────────────────
  if (block.type === 'urgency')
    return (
      <div className="p-4 space-y-5">
        <Section title="Visiteurs & Stock">
          <ToggleRow id="u_vis" label="Visiteurs en temps réel" checked={s.show_visitors !== false} onChange={(v) => set('show_visitors', v)} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Min">
              <Input className="h-8 text-xs" type="number" value={s.visitors_min ?? 14} onChange={(e) => set('visitors_min', Number(e.target.value))} />
            </Field>
            <Field label="Max">
              <Input className="h-8 text-xs" type="number" value={s.visitors_max ?? 38} onChange={(e) => set('visitors_max', Number(e.target.value))} />
            </Field>
          </div>
          <ToggleRow id="u_stk" label="Barre de stock restant" checked={s.show_stock !== false} onChange={(v) => set('show_stock', v)} />
          <Field label="Message ({stock})">
            <Input className="h-8 text-xs" value={s.stock_text || ''} onChange={(e) => set('stock_text', e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Stock affiché">
              <Input className="h-8 text-xs" type="number" value={s.fake_stock ?? 7} onChange={(e) => set('fake_stock', Number(e.target.value))} />
            </Field>
            <Field label="Jauge (%)">
              <Input className="h-8 text-xs" type="number" min={5} max={95} value={s.stock_percent ?? 22} onChange={(e) => set('stock_percent', Number(e.target.value))} />
            </Field>
          </div>
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur d'urgence" value={s.accent_color || '#dc2626'} onChange={(v) => set('accent_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── Inline Order Form ────────────────────────────────────────────────────
  if (block.type === 'order_form')
    return (
      <div className="p-4 space-y-5">
        <Section title="Textes & Couleurs">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
          <Field label="Texte du bouton">
            <Input className="h-8 text-xs" value={s.button_text || ''} onChange={(e) => set('button_text', e.target.value)} />
          </Field>
          <ColorField label="Couleur du bouton" value={s.button_color || '#16a34a'} onChange={(v) => set('button_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#f8fafc'} onChange={(v) => set('bg_color', v)} />
        </Section>

        <Section title="Champs du formulaire">
          <ToggleRow id="of_wa" label="Champ WhatsApp" checked={s.show_whatsapp !== false} onChange={(v) => set('show_whatsapp', v)} />
          <ToggleRow id="of_mail" label="Champ e-mail" checked={!!s.show_email} onChange={(v) => set('show_email', v)} />
          <ToggleRow id="of_date" label="Choix de date de livraison" checked={!!s.show_delivery_date} onChange={(v) => set('show_delivery_date', v)} />
          <TextareaField
            label="Lignes de réassurance (une par ligne)"
            value={(s.trust_lines || []).join('\n')}
            onChange={(v) => set('trust_lines', v.split('\n').filter((l: string) => l.trim()))}
            rows={3}
          />
          <TextareaField label="Message après commande" value={s.success_message || ''} onChange={(v) => set('success_message', v)} rows={2} />
        </Section>

        <Section title="Packs & Offres (YouCan COD)">
          <Field label="Livraison gratuite dès X articles (0 = désactivé)">
            <Input
              className="h-8 text-xs"
              type="number"
              min={0}
              value={s.free_shipping_min_qty ?? 0}
              onChange={(e) => set('free_shipping_min_qty', Math.max(0, Number(e.target.value)))}
            />
          </Field>
          <p className="text-[11px] text-slate-400">
            Laissez le prix à 0 pour calculer automatiquement (prix produit × quantité).
          </p>
          <div className="space-y-2.5">
            {(s.offers || []).map((o: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-3 space-y-2 border border-slate-200/80">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-semibold text-slate-500">Pack {i + 1}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setArr('offers', (s.offers || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3 w-3 text-rose-500" />
                  </Button>
                </div>
                <Input
                  className="h-7 text-xs"
                  placeholder="Libellé (ex : 2 articles)"
                  value={o.label || ''}
                  onChange={(e) => {
                    const arr = [...(s.offers || [])];
                    arr[i] = { ...o, label: e.target.value };
                    setArr('offers', arr);
                  }}
                />
                <Input
                  className="h-7 text-xs"
                  placeholder="Sous-texte (ex : Économisez 15%)"
                  value={o.sublabel || ''}
                  onChange={(e) => {
                    const arr = [...(s.offers || [])];
                    arr[i] = { ...o, sublabel: e.target.value };
                    setArr('offers', arr);
                  }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    className="h-7 text-xs"
                    type="number"
                    min={1}
                    placeholder="Qté"
                    value={o.qty ?? 1}
                    onChange={(e) => {
                      const arr = [...(s.offers || [])];
                      arr[i] = { ...o, qty: Number(e.target.value) };
                      setArr('offers', arr);
                    }}
                  />
                  <Input
                    className="h-7 text-xs"
                    type="number"
                    min={0}
                    placeholder="Prix total"
                    value={o.total ?? 0}
                    onChange={(e) => {
                      const arr = [...(s.offers || [])];
                      arr[i] = { ...o, total: Number(e.target.value) };
                      setArr('offers', arr);
                    }}
                  />
                </div>
                <Input
                  className="h-7 text-xs"
                  placeholder="Badge (ex : Populaire)"
                  value={o.badge || ''}
                  onChange={(e) => {
                    const arr = [...(s.offers || [])];
                    arr[i] = { ...o, badge: e.target.value };
                    setArr('offers', arr);
                  }}
                />
                <ToggleRow
                  id={`offer_fs_${i}`}
                  label="Livraison gratuite sur ce pack"
                  checked={!!o.free_shipping}
                  onChange={(v) => {
                    const arr = [...(s.offers || [])];
                    arr[i] = { ...o, free_shipping: v };
                    setArr('offers', arr);
                  }}
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('offers', [...(s.offers || []), { label: '', sublabel: '', qty: 1, total: 0, badge: '', free_shipping: false }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter un pack
            </Button>
          </div>
        </Section>
      </div>
    );

  // ─── Video ────────────────────────────────────────────────────────────────
  if (block.type === 'video')
    return (
      <div className="p-4 space-y-5">
        <Section title="Source vidéo">
          <Field label="Lien YouTube ou Vimeo">
            <Input className="h-8 text-xs" placeholder="https://youtube.com/watch?v=..." value={s.url || ''} onChange={(e) => set('url', e.target.value)} />
          </Field>
          <Field label="Titre (optionnel)">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre (optionnel)">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur de fond" value={s.bg_color || '#0f172a'} onChange={(v) => set('bg_color', v)} />
          <ColorField label="Couleur du texte" value={s.text_color || '#ffffff'} onChange={(v) => set('text_color', v)} />
        </Section>
      </div>
    );

  // ─── Text Block ───────────────────────────────────────────────────────────
  if (block.type === 'text_block')
    return (
      <div className="p-4 space-y-5">
        <Section title="Contenu">
          <TextareaField
            label="Texte (balises simples : h2, p, strong, ul, li)"
            value={s.content || ''}
            onChange={(v) => set('content', v)}
            rows={8}
          />
          <Field label="Alignement">
            <select className={selectClass} value={s.text_align || 'left'} onChange={(e) => set('text_align', e.target.value)}>
              <option value="left">Gauche</option>
              <option value="center">Centré</option>
              <option value="right">Droite</option>
            </select>
          </Field>
          <Field label="Espacement">
            <select className={selectClass} value={s.padding || 'medium'} onChange={(e) => set('padding', e.target.value)}>
              <option value="small">Compact</option>
              <option value="medium">Moyen</option>
              <option value="large">Grand</option>
            </select>
          </Field>
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
          <ColorField label="Couleur du texte" value={s.text_color || '#0f172a'} onChange={(v) => set('text_color', v)} />
        </Section>
      </div>
    );

  // ─── Image Block ──────────────────────────────────────────────────────────
  if (block.type === 'image_block')
    return (
      <div className="p-4 space-y-5">
        <Section title="Média">
          <Field label="Image">
            <div className="flex gap-2 items-center">
              <MediaLibraryButton
                selectedUrl={s.image || ''}
                onSelect={(url) => set('image', url)}
                buttonText="Choisir"
              />
              {s.image && (
                <img src={getImageUrl(s.image)} alt="" className="w-10 h-10 object-cover rounded-lg border border-slate-200" />
              )}
            </div>
          </Field>
          <Field label="Texte alternatif (SEO)">
            <Input className="h-8 text-xs" value={s.alt || ''} onChange={(e) => set('alt', e.target.value)} />
          </Field>
          <Field label="Légende (optionnel)">
            <Input className="h-8 text-xs" value={s.caption || ''} onChange={(e) => set('caption', e.target.value)} />
          </Field>
          <Field label="Lien au clic (optionnel)">
            <Input className="h-8 text-xs" placeholder="#commander ou https://..." value={s.link || ''} onChange={(e) => set('link', e.target.value)} />
          </Field>
        </Section>
        <Section title="Style">
          <Field label="Largeur">
            <select className={selectClass} value={s.width || 'contained'} onChange={(e) => set('width', e.target.value)}>
              <option value="contained">Encadrée</option>
              <option value="full">Pleine largeur</option>
            </select>
          </Field>
          <ToggleRow id="img_round" label="Coins arrondis" checked={s.rounded !== false} onChange={(v) => set('rounded', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── FAQ ──────────────────────────────────────────────────────────────────
  if (block.type === 'faq')
    return (
      <div className="p-4 space-y-5">
        <Section title="En-tête">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
          <ColorField label="Couleur de fond" value={s.bg_color || '#f8fafc'} onChange={(v) => set('bg_color', v)} />
        </Section>
        <Section title="Questions">
          <div className="space-y-2.5">
            {(s.items || []).map((item: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-3 space-y-2 border border-slate-200/80">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-semibold text-slate-500">Question {i + 1}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setArr('items', (s.items || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3 w-3 text-rose-500" />
                  </Button>
                </div>
                <Input
                  className="h-7 text-xs"
                  placeholder="Question"
                  value={item.question || ''}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, question: e.target.value };
                    setArr('items', next);
                  }}
                />
                <textarea
                  rows={2}
                  className="w-full text-xs rounded-lg border border-slate-200 p-2"
                  placeholder="Réponse"
                  value={item.answer || ''}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, answer: e.target.value };
                    setArr('items', next);
                  }}
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('items', [...(s.items || []), { question: '', answer: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter une question
            </Button>
          </div>
        </Section>
      </div>
    );

  // ─── Trust Badges ─────────────────────────────────────────────────────────
  if (block.type === 'trust_badges')
    return (
      <div className="p-4 space-y-5">
        <Section title="Style">
          <ColorField label="Couleur des icônes" value={s.accent_color || '#0f172a'} onChange={(v) => set('accent_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
        <Section title="Badges">
          <div className="space-y-2.5">
            {(s.items || []).map((item: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-2.5 space-y-2 border border-slate-200/80">
                <div className="flex gap-1.5 items-center">
                  <select
                    className={`${selectClass} flex-1`}
                    value={item.icon || 'shield'}
                    onChange={(e) => {
                      const next = [...(s.items || [])];
                      next[i] = { ...item, icon: e.target.value };
                      setArr('items', next);
                    }}
                  >
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic.value} value={ic.value}>
                        {ic.label}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => setArr('items', (s.items || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
                <Input
                  className="h-7 text-xs"
                  placeholder="Libellé"
                  value={item.label || ''}
                  onChange={(e) => {
                    const next = [...(s.items || [])];
                    next[i] = { ...item, label: e.target.value };
                    setArr('items', next);
                  }}
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('items', [...(s.items || []), { icon: 'shield', label: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter un badge
            </Button>
          </div>
        </Section>
      </div>
    );

  // ─── Guarantee ────────────────────────────────────────────────────────────
  if (block.type === 'guarantee')
    return (
      <div className="p-4 space-y-5">
        <Section title="Contenu">
          <Field label="Durée / Badge">
            <Input className="h-8 text-xs" placeholder="Ex : 30 Jours" value={s.badge_text || ''} onChange={(e) => set('badge_text', e.target.value)} />
          </Field>
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <TextareaField label="Description" value={s.description || ''} onChange={(v) => set('description', v)} rows={3} />
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur du fond" value={s.bg_color || '#f0fdf4'} onChange={(v) => set('bg_color', v)} />
          <ColorField label="Couleur du texte" value={s.text_color || '#14532d'} onChange={(v) => set('text_color', v)} />
          <ColorField label="Couleur d'accent" value={s.border_color || '#16a34a'} onChange={(v) => set('border_color', v)} />
        </Section>
      </div>
    );

  // ─── Price Table ──────────────────────────────────────────────────────────
  if (block.type === 'price_table')
    return (
      <div className="p-4 space-y-5">
        <Section title="Offre">
          <Field label="Bandeau supérieur">
            <Input className="h-8 text-xs" value={s.label || ''} onChange={(e) => set('label', e.target.value)} />
          </Field>
          <Field label="Titre de l'offre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Prix barré">
              <Input className="h-8 text-xs" value={s.original_price || ''} onChange={(e) => set('original_price', e.target.value)} />
            </Field>
            <Field label="Prix promo">
              <Input className="h-8 text-xs" value={s.sale_price || ''} onChange={(e) => set('sale_price', e.target.value)} />
            </Field>
          </div>
          <Field label="Devise">
            <Input className="h-8 text-xs" value={s.currency_symbol || 'FCFA'} onChange={(e) => set('currency_symbol', e.target.value)} />
          </Field>
          <TextareaField
            label="Ce qui est inclus (une ligne par point)"
            value={(s.features || []).join('\n')}
            onChange={(v) => set('features', v.split('\n').filter((l: string) => l.trim()))}
            rows={4}
          />
          <Field label="Texte du bouton">
            <Input className="h-8 text-xs" value={s.cta_text || ''} onChange={(e) => set('cta_text', e.target.value)} />
          </Field>
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur d'accent" value={s.cta_color || '#16a34a'} onChange={(v) => set('cta_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── CTA Button ───────────────────────────────────────────────────────────
  if (block.type === 'cta_button')
    return (
      <div className="p-4 space-y-5">
        <Section title="Bouton">
          <Field label="Libellé">
            <Input className="h-8 text-xs" value={s.text || ''} onChange={(e) => set('text', e.target.value)} />
          </Field>
          <Field label="Sous-texte (réassurance)">
            <Input className="h-8 text-xs" value={s.subtext || ''} onChange={(e) => set('subtext', e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Taille">
              <select className={selectClass} value={s.size || 'large'} onChange={(e) => set('size', e.target.value)}>
                <option value="medium">Moyen</option>
                <option value="large">Grand</option>
              </select>
            </Field>
            <Field label="Largeur">
              <select className={selectClass} value={s.width || 'full'} onChange={(e) => set('width', e.target.value)}>
                <option value="full">Pleine largeur</option>
                <option value="auto">Automatique</option>
              </select>
            </Field>
          </div>
        </Section>
        <Section title="Couleurs">
          <ColorField label="Couleur du bouton" value={s.color || '#16a34a'} onChange={(v) => set('color', v)} />
          <ColorField label="Couleur du texte" value={s.text_color || '#ffffff'} onChange={(v) => set('text_color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── Delivery Info ────────────────────────────────────────────────────────
  if (block.type === 'delivery_info')
    return (
      <div className="p-4 space-y-5">
        <Section title="En-tête">
          <Field label="Titre">
            <Input className="h-8 text-xs" value={s.title || ''} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Sous-titre">
            <Input className="h-8 text-xs" value={s.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} />
          </Field>
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
        <Section title="Zones de livraison">
          <div className="space-y-2.5">
            {(s.rows || []).map((r: any, i: number) => (
              <div key={i} className="bg-white rounded-xl p-3 space-y-2 border border-slate-200/80">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-semibold text-slate-500">Zone {i + 1}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setArr('rows', (s.rows || []).filter((_: any, j: number) => j !== i))}
                  >
                    <Trash2 className="h-3 w-3 text-rose-500" />
                  </Button>
                </div>
                {(['zone', 'delay', 'price'] as const).map((key) => (
                  <Input
                    key={key}
                    className="h-7 text-xs"
                    placeholder={{ zone: 'Zone', delay: 'Délai', price: 'Frais' }[key]}
                    value={r[key] || ''}
                    onChange={(e) => {
                      const arr = [...(s.rows || [])];
                      arr[i] = { ...r, [key]: e.target.value };
                      setArr('rows', arr);
                    }}
                  />
                ))}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5 text-xs h-8"
              onClick={() => setArr('rows', [...(s.rows || []), { zone: '', delay: '', price: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter une zone
            </Button>
          </div>
          <Field label="Moyens de paiement (séparés par ·)">
            <Input className="h-8 text-xs" value={s.payment_methods || ''} onChange={(e) => set('payment_methods', e.target.value)} />
          </Field>
        </Section>
      </div>
    );

  // ─── Spacer ───────────────────────────────────────────────────────────────
  if (block.type === 'spacer')
    return (
      <div className="p-4 space-y-5">
        <Section title="Dimensions">
          <Field label="Hauteur (px)">
            <Input className="h-8 text-xs" type="number" min={8} max={240} value={s.height || 48} onChange={(e) => set('height', Number(e.target.value))} />
          </Field>
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  // ─── Divider ──────────────────────────────────────────────────────────────
  if (block.type === 'divider')
    return (
      <div className="p-4 space-y-5">
        <Section title="Style">
          <Field label="Trait">
            <select className={selectClass} value={s.style || 'solid'} onChange={(e) => set('style', e.target.value)}>
              <option value="solid">Continu</option>
              <option value="dashed">Tirets</option>
              <option value="dotted">Pointillés</option>
            </select>
          </Field>
          <Field label="Épaisseur (px)">
            <Input className="h-8 text-xs" type="number" min={1} max={10} value={s.thickness || 1} onChange={(e) => set('thickness', Number(e.target.value))} />
          </Field>
          <ColorField label="Couleur du trait" value={s.color || '#e2e8f0'} onChange={(v) => set('color', v)} />
          <ColorField label="Couleur de fond" value={s.bg_color || '#ffffff'} onChange={(v) => set('bg_color', v)} />
        </Section>
      </div>
    );

  return (
    <div className="p-4 text-xs text-slate-400">
      {t('Aucun éditeur défini pour le bloc')} : {block.type}
    </div>
  );
}
