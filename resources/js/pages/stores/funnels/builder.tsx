import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/custom-toast';
import { useTranslation } from 'react-i18next';
import {
  Save,
  Eye,
  EyeOff,
  Globe,
  ArrowLeft,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Settings,
  BarChart2,
  Copy,
  CopyPlus,
  ExternalLink,
  CheckCircle,
  Smartphone,
  Tablet,
  Monitor,
  GripVertical,
  Layers,
  LayoutGrid,
  Palette,
  Undo2,
  Redo2,
  Sparkles,
  Check,
  MousePointerClick,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import FunnelBlockEditor from '@/components/funnel/FunnelBlockEditor';
import FunnelBlockPreview from '@/components/funnel/FunnelBlockPreview';
import FunnelBlockPalette, { BLOCK_ICON_MAP } from '@/components/funnel/FunnelBlockPalette';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Block {
  id?: number;
  type: string;
  sort_order: number;
  is_visible: boolean;
  settings: Record<string, any>;
  _tempId: string;
}

interface Funnel {
  id: number;
  name: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  seo_title: string;
  seo_description: string;
  custom_css: string;
  settings: Record<string, any>;
  views_count: number;
  clicks_count: number;
  orders_count: number;
  conversion_rate: number;
  public_url: string;
  blocks: Array<Omit<Block, '_tempId'>>;
}

interface TemplateOption {
  key: string;
  name: string;
  tag: string;
  style: string;
  description: string;
  accent: string;
  blocks_preview: string[];
  settings: Record<string, any>;
  blocks: Array<{ type: string; settings: Record<string, any> }>;
}

interface Props {
  store: {
    id: number;
    name: string;
    slug: string;
    theme: string;
    phone?: string;
    logo?: string;
    primary_color?: string;
  };
  funnel: Funnel;
  product: any;
  block_types: Record<string, { label: string; icon: string; category: string }>;
  block_defaults?: Record<string, Record<string, any>>;
  templates?: TemplateOption[];
}

// ─── Constants & Helpers ─────────────────────────────────────────────────────

const generateTempId = () => `blk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const THEME_PRESETS = [
  { name: 'YouCan Émeraude', accent: '#16a34a', bg: '#ffffff', heroBg: '#0f172a', font: 'Inter' },
  { name: 'Shopify Obsidienne', accent: '#0f172a', bg: '#ffffff', heroBg: '#09090b', font: 'Plus Jakarta Sans' },
  { name: 'Systeme.io Indigo', accent: '#4f46e5', bg: '#ffffff', heroBg: '#1e1b4b', font: 'Outfit' },
  { name: 'Corail Conversion', accent: '#e11d48', bg: '#ffffff', heroBg: '#18181b', font: 'Poppins' },
  { name: 'Luxe Ambre', accent: '#b45309', bg: '#ffffff', heroBg: '#1c1917', font: 'Playfair Display' },
];

const cloneBlocks = (list: Block[]): Block[] =>
  list.map((b) => ({
    ...b,
    settings: JSON.parse(JSON.stringify(b.settings || {})),
  }));

// ─── Main Studio Component ───────────────────────────────────────────────────

export default function FunnelBuilder({
  store,
  funnel: initialFunnel,
  product,
  block_types,
  block_defaults = {},
  templates = [],
}: Props) {
  const { t } = useTranslation();

  const [funnel, setFunnel] = useState(initialFunnel);
  const [blocks, setBlocks] = useState<Block[]>(() =>
    initialFunnel.blocks.map((b) => ({ ...b, _tempId: generateTempId() }))
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'outline' | 'blocks' | 'theme' | 'analytics'>('outline');
  const [previewMode, setPreviewMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Modals
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [insertModalIndex, setInsertModalIndex] = useState<number | null>(null);

  // Undo / Redo history
  const [history, setHistory] = useState<Block[][]>([]);
  const [future, setFuture] = useState<Block[][]>([]);

  // Drag & Drop state (canvas + outline)
  const [draggedBlockIndex, setDraggedBlockIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [dropPosition, setDropPosition] = useState<'above' | 'below'>('below');

  // Latest state refs to keep auto-save rock-solid (zero stale closures)
  const funnelRef = useRef(funnel);
  const blocksRef = useRef(blocks);
  const autoSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blockNodeRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    funnelRef.current = funnel;
  }, [funnel]);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  // Sync database IDs returned by server after save without losing local selection
  useEffect(() => {
    setBlocks((prev) => {
      if (initialFunnel.blocks.length !== prev.length) return prev;
      return prev.map((local, idx) => {
        const srv = initialFunnel.blocks[idx];
        if (srv && srv.type === local.type && !local.id && srv.id) {
          return { ...local, id: srv.id };
        }
        return local;
      });
    });
  }, [initialFunnel.blocks]);

  // ─── Save engine ──────────────────────────────────────────────────────────

  const doSave = useCallback(
    (overrideBlocks?: Block[], overrideFunnel?: Funnel, showFeedback = true) => {
      const f = overrideFunnel ?? funnelRef.current;
      const bList = overrideBlocks ?? blocksRef.current;
      if (showFeedback) setSaving(true);

      router.put(
        route('stores.funnels.update', [store.id, f.id]),
        {
          name: f.name,
          slug: f.slug,
          seo_title: f.seo_title,
          seo_description: f.seo_description,
          custom_css: f.custom_css,
          settings: f.settings,
          blocks: bList.map((b, i) => ({
            id: b.id,
            type: b.type,
            sort_order: i + 1,
            is_visible: b.is_visible,
            settings: b.settings,
          })),
        },
        {
          preserveScroll: true,
          preserveState: true,
          onSuccess: () => {
            setDirty(false);
            if (showFeedback) {
              setSaving(false);
              setSaved(true);
              setTimeout(() => setSaved(false), 2000);
            }
          },
          onError: () => {
            if (showFeedback) {
              setSaving(false);
              toast.error('Impossible de sauvegarder. Vérifiez les champs.');
            }
          },
        }
      );
    },
    [store.id]
  );

  const scheduleAutoSave = useCallback(
    (nextBlocks?: Block[], nextFunnel?: Funnel) => {
      setDirty(true);
      if (autoSaveRef.current) clearTimeout(autoSaveRef.current);
      autoSaveRef.current = setTimeout(() => {
        doSave(nextBlocks, nextFunnel, false);
      }, 2200);
    },
    [doSave]
  );

  const updateFunnelField = (updater: (prev: Funnel) => Funnel) => {
    setFunnel((prev) => {
      const next = updater(prev);
      funnelRef.current = next;
      scheduleAutoSave(blocksRef.current, next);
      return next;
    });
  };

  const updateFunnelSetting = (key: string, value: any) => {
    updateFunnelField((prev) => ({
      ...prev,
      settings: { ...(prev.settings || {}), [key]: value },
    }));
  };

  // ─── History & Block Mutations ────────────────────────────────────────────

  const commitBlocks = (nextBlocks: Block[], recordHistory = true) => {
    if (recordHistory) {
      setHistory((prev) => [...prev.slice(-29), cloneBlocks(blocksRef.current)]);
      setFuture([]);
    }
    const normalized = nextBlocks.map((b, i) => ({ ...b, sort_order: i + 1 }));
    setBlocks(normalized);
    blocksRef.current = normalized;
    scheduleAutoSave(normalized, funnelRef.current);
  };

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [cloneBlocks(blocksRef.current), ...f.slice(0, 29)]);
      setBlocks(previous);
      blocksRef.current = previous;
      scheduleAutoSave(previous, funnelRef.current);
      return prev.slice(0, -1);
    });
  }, [scheduleAutoSave]);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistory((h) => [...h.slice(-29), cloneBlocks(blocksRef.current)]);
      setBlocks(next);
      blocksRef.current = next;
      scheduleAutoSave(next, funnelRef.current);
      return prev.slice(1);
    });
  }, [scheduleAutoSave]);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Shift+Z / Ctrl+S
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        doSave(undefined, undefined, true);
        return;
      }
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doSave, handleUndo, handleRedo]);

  const makeNewBlock = (type: string): Block => {
    const rawDefaults = block_defaults[type] || {};
    const defaultsCopy = JSON.parse(JSON.stringify(rawDefaults));
    // Inherit funnel's accent color seamlessly for new CTA/conversion blocks
    const accent = funnelRef.current.settings?.accent_color;
    if (accent) {
      if (type === 'cta_button') defaultsCopy.color = accent;
      if (type === 'order_form') defaultsCopy.button_color = accent;
      if (['hero', 'product_showcase', 'feature_split', 'price_table'].includes(type)) {
        defaultsCopy.cta_color = accent;
      }
      if (['comparison', 'benefits', 'trust_badges'].includes(type)) {
        defaultsCopy.accent_color = accent;
      }
    }
    return {
      type,
      sort_order: 0,
      is_visible: true,
      settings: defaultsCopy,
      _tempId: generateTempId(),
    };
  };

  const addBlock = (type: string) => {
    const newBlock = makeNewBlock(type);
    const next = [...blocksRef.current, newBlock];
    commitBlocks(next);
    setSelectedBlockId(newBlock._tempId);
    setTimeout(() => {
      blockNodeRefs.current[newBlock._tempId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const insertBlockAt = (type: string, targetIndex: number, position: 'above' | 'below') => {
    const newBlock = makeNewBlock(type);
    const next = [...blocksRef.current];
    const insertIdx = position === 'above' ? targetIndex : targetIndex + 1;
    next.splice(insertIdx, 0, newBlock);
    commitBlocks(next);
    setSelectedBlockId(newBlock._tempId);
    setInsertModalIndex(null);
    setTimeout(() => {
      blockNodeRefs.current[newBlock._tempId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const reorderBlockTo = (fromIndex: number, targetIndex: number, position: 'above' | 'below') => {
    if (fromIndex === targetIndex) return;
    const next = [...blocksRef.current];
    const [moved] = next.splice(fromIndex, 1);
    let insertIdx = position === 'above' ? targetIndex : targetIndex + 1;
    if (fromIndex < targetIndex) insertIdx -= 1;
    next.splice(insertIdx, 0, moved);
    commitBlocks(next);
  };

  const updateBlockSettings = (tempId: string, newSettings: Record<string, any>) => {
    const next = blocksRef.current.map((b) =>
      b._tempId === tempId ? { ...b, settings: newSettings } : b
    );
    commitBlocks(next, false);
  };

  const duplicateBlock = (tempId: string) => {
    const idx = blocksRef.current.findIndex((b) => b._tempId === tempId);
    if (idx < 0) return;
    const orig = blocksRef.current[idx];
    const copy: Block = {
      type: orig.type,
      sort_order: orig.sort_order + 1,
      is_visible: orig.is_visible,
      settings: JSON.parse(JSON.stringify(orig.settings || {})),
      _tempId: generateTempId(),
    };
    const next = [...blocksRef.current];
    next.splice(idx + 1, 0, copy);
    commitBlocks(next);
    setSelectedBlockId(copy._tempId);
    toast.success('Section dupliquée');
  };

  const moveBlock = (tempId: string, direction: 'up' | 'down') => {
    const idx = blocksRef.current.findIndex((b) => b._tempId === tempId);
    if (direction === 'up' && idx <= 0) return;
    if (direction === 'down' && idx >= blocksRef.current.length - 1) return;
    const next = [...blocksRef.current];
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    commitBlocks(next);
  };

  const deleteBlock = (tempId: string) => {
    const next = blocksRef.current.filter((b) => b._tempId !== tempId);
    commitBlocks(next);
    if (selectedBlockId === tempId) setSelectedBlockId(null);
    toast.success('Section retirée (Ctrl+Z pour annuler)');
  };

  const toggleBlockVisibility = (tempId: string) => {
    const next = blocksRef.current.map((b) =>
      b._tempId === tempId ? { ...b, is_visible: !b.is_visible } : b
    );
    commitBlocks(next);
  };

  const applyThemePreset = (preset: (typeof THEME_PRESETS)[number]) => {
    const nextFunnel: Funnel = {
      ...funnelRef.current,
      settings: {
        ...(funnelRef.current.settings || {}),
        accent_color: preset.accent,
        bg_color: preset.bg,
        font_family: preset.font,
      },
    };
    setFunnel(nextFunnel);
    funnelRef.current = nextFunnel;

    // Harmonize existing conversion blocks with the new palette
    const harmonized = blocksRef.current.map((b) => {
      const s = { ...(b.settings || {}) };
      if (b.type === 'announcement') s.bg_color = preset.accent;
      if (b.type === 'hero') {
        s.bg_color = preset.heroBg;
        s.cta_color = preset.accent;
      }
      if (b.type === 'product_showcase' || b.type === 'price_table' || b.type === 'feature_split') {
        s.cta_color = preset.accent;
      }
      if (b.type === 'order_form') s.button_color = preset.accent;
      if (b.type === 'cta_button') s.color = preset.accent;
      if (b.type === 'comparison' || b.type === 'benefits' || b.type === 'trust_badges') {
        s.accent_color = preset.accent;
      }
      return { ...b, settings: s };
    });

    commitBlocks(harmonized);
    toast.success(`Thème « ${preset.name} » appliqué`);
  };

  const applyTemplate = (tpl: TemplateOption) => {
    const nextFunnel: Funnel = {
      ...funnelRef.current,
      settings: { ...(funnelRef.current.settings || {}), ...tpl.settings },
    };
    setFunnel(nextFunnel);
    funnelRef.current = nextFunnel;

    const newBlocks: Block[] = tpl.blocks.map((b, i) => ({
      type: b.type,
      sort_order: i + 1,
      is_visible: true,
      settings: JSON.parse(JSON.stringify(b.settings || {})),
      _tempId: generateTempId(),
    }));
    commitBlocks(newBlocks);
    setSelectedBlockId(newBlocks[0]?._tempId || null);
    setTemplateDialogOpen(false);
    toast.success(`Modèle « ${tpl.name} » chargé`);
  };

  const handlePublish = () => {
    setPublishing(true);
    // Ensure latest unsaved changes are saved first if dirty
    router.put(
      route('stores.funnels.publish', [store.id, funnel.id]),
      {},
      {
        preserveScroll: true,
        onSuccess: () => {
          setFunnel((prev) => {
            const nextStatus = prev.status === 'published' ? 'draft' : 'published';
            toast.success(
              nextStatus === 'published' ? 'Tunnel publié et accessible !' : 'Tunnel passé en brouillon'
            );
            return { ...prev, status: nextStatus };
          });
          setPublishing(false);
        },
        onError: () => setPublishing(false),
      }
    );
  };

  const selectAndScroll = (tempId: string) => {
    setSelectedBlockId(tempId);
    blockNodeRefs.current[tempId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const selectedBlock = blocks.find((b) => b._tempId === selectedBlockId) || null;
  const ctr = funnel.views_count > 0 ? ((funnel.clicks_count / funnel.views_count) * 100).toFixed(1) : '0.0';

  const canvasMaxWidth =
    previewMode === 'mobile'
      ? '390px'
      : previewMode === 'tablet'
        ? '768px'
        : funnel.settings?.max_width || '860px';

  return (
    <div className="h-screen flex flex-col bg-white overflow-hidden">
      {/* ── Top Studio Bar (Shopify Online Store 2.0 / Systeme.io) ── */}
      <header className="h-14 flex items-center justify-between gap-3 px-3 sm:px-4 bg-white border-b border-slate-200 z-30 shrink-0">
        {/* Left: Back + Name + Status */}
        <div className="flex items-center gap-2 min-w-0">
          <Link href={route('stores.funnels.index', store.id)}>
            <Button variant="ghost" size="sm" className="h-8 px-2.5 gap-1.5 text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden md:inline">{t('Retour')}</span>
            </Button>
          </Link>
          <div className="w-px h-5 bg-slate-200 shrink-0" />
          <Input
            className="h-8 w-36 sm:w-52 text-sm font-bold text-slate-900 border-transparent bg-transparent hover:border-slate-200 focus:bg-white focus:border-indigo-400 px-2"
            value={funnel.name}
            onChange={(e) => updateFunnelField((prev) => ({ ...prev, name: e.target.value }))}
          />
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full font-semibold shrink-0 ${
              funnel.status === 'published'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                : 'bg-amber-50 text-amber-700 border border-amber-200/80'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                funnel.status === 'published' ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {funnel.status === 'published' ? 'Publié' : 'Brouillon'}
          </span>
        </div>

        {/* Center: Undo/Redo + Device Viewport Switcher */}
        <div className="hidden lg:flex items-center gap-2">
          <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-white">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-30 cursor-pointer disabled:cursor-default"
              title="Annuler (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-30 cursor-pointer disabled:cursor-default"
              title="Rétablir (Ctrl+Shift+Z)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50/80">
            {[
              { id: 'desktop', icon: Monitor, title: 'Bureau' },
              { id: 'tablet', icon: Tablet, title: 'Tablette (768px)' },
              { id: 'mobile', icon: Smartphone, title: 'Mobile (390px)' },
            ].map((v) => {
              const Icon = v.icon;
              const active = previewMode === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setPreviewMode(v.id as any)}
                  className={`px-2 py-1.5 rounded-md transition-all cursor-pointer ${
                    active
                      ? 'bg-white shadow-xs text-indigo-600'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title={v.title}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Templates + Preview + Save + Publish */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {templates.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTemplateDialogOpen(true)}
              className="h-8 text-xs gap-1.5 border-slate-200 text-slate-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Modèles</span>
            </Button>
          )}

          <a href={funnel.public_url} target="_blank" rel="noopener noreferrer">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5 border-slate-200 text-slate-700"
              title="Ouvrir l'aperçu réel dans un nouvel onglet"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Aperçu</span>
            </Button>
          </a>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => doSave(undefined, undefined, true)}
            disabled={saving}
            className="h-8 text-xs gap-1.5 border-slate-200 relative"
          >
            {saved ? (
              <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{saving ? 'Enregistrement…' : saved ? 'Enregistré' : 'Enregistrer'}</span>
            {dirty && !saving && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="Modifications non enregistrées" />
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handlePublish}
            disabled={publishing}
            className={`h-8 text-xs gap-1.5 ${
              funnel.status === 'published'
                ? 'bg-slate-800 hover:bg-slate-900 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{funnel.status === 'published' ? 'Dépublier' : 'Publier'}</span>
          </Button>
        </div>
      </header>

      {/* ── Main 3-Panel Studio Layout ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT SIDEBAR — Shopify Outline / Blocks / Theme / Stats */}
        <aside className="w-72 flex-shrink-0 bg-white border-r border-slate-200 flex flex-col min-h-0 overflow-hidden">
          <nav className="grid grid-cols-4 border-b border-slate-200 bg-white shrink-0">
            {[
              { id: 'outline', label: 'Sections', icon: Layers },
              { id: 'blocks', label: 'Blocs', icon: LayoutGrid },
              { id: 'theme', label: 'Thème', icon: Palette },
              { id: 'analytics', label: 'Stats', icon: BarChart2 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer border-b-2 ${
                    active
                      ? 'text-indigo-600 border-indigo-600 bg-indigo-50/40'
                      : 'text-slate-500 border-transparent hover:text-slate-800 hover:bg-slate-50/50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {/* TAB 1: Shopify-Style Section Outline Tree */}
            {activeTab === 'outline' && (
              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between px-1 pb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Structure de la page ({blocks.length})
                  </span>
                </div>

                {blocks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center space-y-2">
                    <p className="text-xs font-semibold text-slate-600">Page vide</p>
                    <p className="text-[11px] text-slate-400">
                      Ajoutez votre première section ou chargez un modèle prêt à convertir.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {blocks.map((block, index) => {
                      const meta = block_types[block.type];
                      const Icon = (meta?.icon && BLOCK_ICON_MAP[meta.icon]) || Layers;
                      const isSelected = selectedBlockId === block._tempId;

                      return (
                        <div
                          key={block._tempId}
                          draggable={true}
                          onDragStart={(e) => {
                            setDraggedBlockIndex(index);
                            e.dataTransfer.setData('application/funnel-block-reorder', String(index));
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDropTargetIndex(index);
                            const rect = e.currentTarget.getBoundingClientRect();
                            setDropPosition(e.clientY - rect.top < rect.height / 2 ? 'above' : 'below');
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const fromStr = e.dataTransfer.getData('application/funnel-block-reorder');
                            const fromIdx = fromStr ? parseInt(fromStr, 10) : draggedBlockIndex;
                            if (fromIdx !== null && !isNaN(fromIdx)) {
                              reorderBlockTo(fromIdx, index, dropPosition);
                            }
                            setDraggedBlockIndex(null);
                            setDropTargetIndex(null);
                          }}
                          onDragEnd={() => {
                            setDraggedBlockIndex(null);
                            setDropTargetIndex(null);
                          }}
                          onClick={() => selectAndScroll(block._tempId)}
                          className={`group flex items-center gap-2 px-2 py-2 rounded-xl border text-xs transition-all cursor-pointer ${
                            isSelected
                              ? 'border-indigo-300 bg-indigo-50/70 text-indigo-900 font-semibold shadow-2xs'
                              : 'border-transparent hover:border-slate-200 hover:bg-slate-50/70 text-slate-700'
                          } ${!block.is_visible ? 'opacity-50' : ''}`}
                        >
                          <GripVertical className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500 shrink-0 cursor-grab" />
                          <div
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <span className="truncate flex-1">{meta?.label || block.type}</span>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleBlockVisibility(block._tempId);
                              }}
                              className="p-1 rounded hover:bg-white text-slate-500 hover:text-slate-900 cursor-pointer"
                              title={block.is_visible ? 'Masquer' : 'Afficher'}
                            >
                              {block.is_visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateBlock(block._tempId);
                              }}
                              className="p-1 rounded hover:bg-white text-slate-500 hover:text-indigo-600 cursor-pointer"
                              title="Dupliquer"
                            >
                              <CopyPlus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteBlock(block._tempId);
                              }}
                              className="p-1 rounded hover:bg-white text-slate-500 hover:text-rose-600 cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveTab('blocks')}
                  className="w-full mt-2 gap-1.5 text-xs h-9 border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50/50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter une section
                </Button>
              </div>
            )}

            {/* TAB 2: Searchable Block Palette */}
            {activeTab === 'blocks' && (
              <FunnelBlockPalette blockTypes={block_types} onAdd={addBlock} />
            )}

            {/* TAB 3: Global Theme, Conversion Boosters & SEO */}
            {activeTab === 'theme' && (
              <div className="p-4 space-y-5">
                {/* 1-click Palettes */}
                <div className="space-y-2 pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Palettes rapides
                  </p>
                  <div className="space-y-1.5">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => applyThemePreset(preset)}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl border border-slate-200/80 bg-white hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-full border border-white shadow-xs"
                            style={{ backgroundColor: preset.accent }}
                          />
                          <span className="text-xs font-semibold text-slate-800">{preset.name}</span>
                        </div>
                        <span className="text-[10px] text-slate-400">{preset.font.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Global Style Controls */}
                <div className="space-y-3 pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Style global
                  </p>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-700">Couleur principale</Label>
                    <div className="flex gap-2 items-center">
                      <input
                        type="color"
                        className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 bg-white p-0.5"
                        value={funnel.settings?.accent_color || '#16a34a'}
                        onChange={(e) => updateFunnelSetting('accent_color', e.target.value)}
                      />
                      <Input
                        className="h-8 text-xs font-mono"
                        value={funnel.settings?.accent_color || '#16a34a'}
                        onChange={(e) => updateFunnelSetting('accent_color', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-700">Fond de page</Label>
                    <div className="flex gap-2 items-center">
                      <input
                        type="color"
                        className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 bg-white p-0.5"
                        value={funnel.settings?.bg_color || '#ffffff'}
                        onChange={(e) => updateFunnelSetting('bg_color', e.target.value)}
                      />
                      <Input
                        className="h-8 text-xs font-mono"
                        value={funnel.settings?.bg_color || '#ffffff'}
                        onChange={(e) => updateFunnelSetting('bg_color', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-700">Police d'écriture</Label>
                    <select
                      className="w-full h-8 text-xs rounded-lg border border-slate-200 bg-white px-2"
                      value={funnel.settings?.font_family || 'Inter'}
                      onChange={(e) => updateFunnelSetting('font_family', e.target.value)}
                    >
                      <option value="Inter">Inter (Moderne)</option>
                      <option value="Plus Jakarta Sans">Plus Jakarta Sans (Shopify)</option>
                      <option value="Outfit">Outfit (Marketing)</option>
                      <option value="Poppins">Poppins (E-commerce)</option>
                      <option value="Playfair Display">Playfair Display (Luxe)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-slate-700">Largeur</Label>
                      <select
                        className="w-full h-8 text-xs rounded-lg border border-slate-200 bg-white px-2"
                        value={funnel.settings?.max_width || '860px'}
                        onChange={(e) => updateFunnelSetting('max_width', e.target.value)}
                      >
                        <option value="540px">540px (COD Mobile)</option>
                        <option value="860px">860px (Standard)</option>
                        <option value="1040px">1040px (Shopify)</option>
                        <option value="100%">Plein écran</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-slate-700">Boutons</Label>
                      <select
                        className="w-full h-8 text-xs rounded-lg border border-slate-200 bg-white px-2"
                        value={funnel.settings?.button_radius || 'xl'}
                        onChange={(e) => updateFunnelSetting('button_radius', e.target.value)}
                      >
                        <option value="sm">Carré</option>
                        <option value="lg">Doux</option>
                        <option value="xl">Arrondi</option>
                        <option value="full">Pilule</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Conversion Boosters (YouCan / Shopify) */}
                <div className="space-y-2.5 pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Boosters de conversion
                  </p>
                  {[
                    { key: 'show_header', label: 'En-tête boutique sticky', def: false },
                    { key: 'sticky_bar', label: 'Barre d\'achat fixe en bas', def: true },
                    { key: 'social_proof_popup', label: 'Notifications achats récents', def: false },
                    { key: 'whatsapp_float', label: 'Bouton WhatsApp flottant', def: false },
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-center justify-between py-1 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <span>{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={
                          funnel.settings?.[opt.key] !== undefined
                            ? !!funnel.settings[opt.key]
                            : opt.def
                        }
                        onChange={(e) => updateFunnelSetting(opt.key, e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                      />
                    </label>
                  ))}

                  {funnel.settings?.whatsapp_float && (
                    <div className="space-y-1 pt-1">
                      <Label className="text-xs text-slate-600">Numéro WhatsApp</Label>
                      <Input
                        className="h-8 text-xs font-mono"
                        placeholder={store.phone || 'Ex : 2250700000000'}
                        value={funnel.settings?.whatsapp_phone || ''}
                        onChange={(e) => updateFunnelSetting('whatsapp_phone', e.target.value)}
                      />
                    </div>
                  )}

                  {funnel.settings?.social_proof_popup && (
                    <div className="space-y-1 pt-1">
                      <Label className="text-xs text-slate-600">Prénoms & villes (1 par ligne)</Label>
                      <textarea
                        rows={3}
                        placeholder={'Aminata K. - Abidjan\nMoussa D. - Dakar'}
                        className="w-full text-xs rounded-lg border border-slate-200 p-2 resize-none"
                        value={funnel.settings?.social_proof_entries || ''}
                        onChange={(e) => updateFunnelSetting('social_proof_entries', e.target.value)}
                      />
                    </div>
                  )}
                </div>

                {/* SEO + Live Google Snippet */}
                <div className="space-y-3 pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Lien & Référencement (SEO)
                  </p>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-700">Slug URL</Label>
                    <Input
                      className="h-8 text-xs font-mono"
                      value={funnel.slug}
                      onChange={(e) =>
                        updateFunnelField((prev) => ({
                          ...prev,
                          slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-700">Titre SEO</Label>
                    <Input
                      className="h-8 text-xs"
                      value={funnel.seo_title || ''}
                      onChange={(e) => updateFunnelField((prev) => ({ ...prev, seo_title: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-700">Description SEO</Label>
                    <textarea
                      rows={2}
                      className="w-full text-xs rounded-lg border border-slate-200 p-2 resize-none"
                      value={funnel.seo_description || ''}
                      onChange={(e) =>
                        updateFunnelField((prev) => ({ ...prev, seo_description: e.target.value }))
                      }
                    />
                  </div>

                  {/* Mini Google Preview */}
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-0.5">
                    <p className="text-[10px] text-slate-400 truncate">
                      {store.slug}/funnel/{funnel.slug}
                    </p>
                    <p className="text-xs font-semibold text-blue-700 truncate">
                      {funnel.seo_title || product?.name || funnel.name}
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-2">
                      {funnel.seo_description || 'Commandez directement en ligne avec paiement à la livraison.'}
                    </p>
                  </div>
                </div>

                {/* Custom CSS */}
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-700">CSS personnalisé (avancé)</Label>
                  <textarea
                    rows={4}
                    className="w-full text-xs rounded-lg border border-slate-200 p-2 font-mono resize-none"
                    placeholder=".funnel-block-wrapper { ... }"
                    value={funnel.custom_css || ''}
                    onChange={(e) => updateFunnelField((prev) => ({ ...prev, custom_css: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {/* TAB 4: Analytics & Share */}
            {activeTab === 'analytics' && (
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-indigo-50/70 rounded-xl p-3 border border-indigo-100">
                    <div className="flex items-center gap-1.5 text-indigo-600 text-[11px] font-semibold">
                      <Eye className="h-3.5 w-3.5" /> Vues
                    </div>
                    <div className="text-xl font-extrabold text-indigo-900 mt-1 tabular-nums">
                      {funnel.views_count.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-sky-50/70 rounded-xl p-3 border border-sky-100">
                    <div className="flex items-center gap-1.5 text-sky-600 text-[11px] font-semibold">
                      <MousePointerClick className="h-3.5 w-3.5" /> Clics CTA
                    </div>
                    <div className="text-xl font-extrabold text-sky-900 mt-1 tabular-nums">
                      {funnel.clicks_count.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
                    <div className="flex items-center gap-1.5 text-emerald-600 text-[11px] font-semibold">
                      <ShoppingBag className="h-3.5 w-3.5" /> Commandes
                    </div>
                    <div className="text-xl font-extrabold text-emerald-900 mt-1 tabular-nums">
                      {funnel.orders_count.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
                    <div className="flex items-center gap-1.5 text-amber-600 text-[11px] font-semibold">
                      <BarChart2 className="h-3.5 w-3.5" /> Conversion
                    </div>
                    <div className="text-xl font-extrabold text-amber-900 mt-1 tabular-nums">
                      {funnel.conversion_rate}%
                    </div>
                  </div>
                </div>

                {/* Visual Funnel Breakdown */}
                <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-3">
                  <p className="text-xs font-bold text-slate-800">Entonnoir de conversion</p>
                  <div className="space-y-2 text-xs">
                    <div>
                      <div className="flex justify-between text-slate-600 mb-1">
                        <span>Taux de clic (CTR)</span>
                        <span className="font-bold text-slate-900">{ctr}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-500"
                          style={{ width: `${Math.min(100, Number(ctr))}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-600 mb-1">
                        <span>Taux d'achat</span>
                        <span className="font-bold text-emerald-700">{funnel.conversion_rate}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.min(100, Number(funnel.conversion_rate) * 4)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Share URL Card */}
                <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2">
                  <p className="text-xs font-bold text-slate-800">Lien du tunnel</p>
                  <div className="flex gap-1.5">
                    <Input className="h-8 text-xs font-mono bg-slate-50/50" value={funnel.public_url} readOnly />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 shrink-0"
                      onClick={() => {
                        navigator.clipboard.writeText(funnel.public_url);
                        toast.success('Lien copié !');
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {funnel.status !== 'published' && (
                    <p className="text-[11px] text-amber-700">
                      Brouillon : seul vous pouvez prévisualiser ce lien avant publication.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER — Interactive Visual Canvas */}
        <main
          className="flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain py-6 pb-20 px-4 sm:px-8"
          style={{
            backgroundColor: '#f8fafc',
            backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          onClick={() => setSelectedBlockId(null)}
        >
          {/* Device Bezel Wrapper */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full mx-auto transition-all duration-300 ${
              previewMode === 'mobile'
                ? 'rounded-[2.25rem] border-[10px] border-slate-900 shadow-2xl bg-white overflow-x-clip'
                : previewMode === 'tablet'
                  ? 'rounded-2xl border-[6px] border-slate-800 shadow-2xl bg-white overflow-x-clip'
                  : 'rounded-2xl border border-slate-200/90 shadow-xl bg-white overflow-x-clip'
            }`}
            style={{ maxWidth: canvasMaxWidth }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const paletteType = e.dataTransfer.getData('application/funnel-block-type');
              if (paletteType && blocks.length === 0) addBlock(paletteType);
              setDraggedBlockIndex(null);
              setDropTargetIndex(null);
            }}
          >
            {/* Mobile notch indicator */}
            {previewMode === 'mobile' && (
              <div className="h-6 bg-slate-900 flex items-center justify-center">
                <div className="w-20 h-3.5 rounded-full bg-slate-800" />
              </div>
            )}

            {/* Optional Header Preview inside Canvas */}
            {funnel.settings?.show_header && (
              <div className="px-4 h-12 bg-white border-b border-slate-200 flex items-center justify-between">
                <span className="font-extrabold text-xs text-slate-900">{store.name}</span>
                <span
                  className="px-3 py-1 rounded-md text-[11px] font-bold text-white"
                  style={{ backgroundColor: funnel.settings?.accent_color || '#16a34a' }}
                >
                  Commander
                </span>
              </div>
            )}

            {blocks.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center py-24 px-6 text-center m-5 rounded-2xl border-2 border-dashed border-slate-200 hover:border-indigo-400 transition-colors bg-white"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const paletteType = e.dataTransfer.getData('application/funnel-block-type');
                  if (paletteType) addBlock(paletteType);
                }}
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                  <Plus className="h-6 w-6" />
                </div>
                <p className="text-sm font-bold text-slate-800 mb-1">Commencez à construire votre page</p>
                <p className="text-xs text-slate-500 max-w-xs mb-4">
                  Glissez un bloc depuis la gauche ou choisissez un modèle haute conversion.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab('blocks')}
                    className="text-xs gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" /> Ajouter un bloc
                  </Button>
                  {templates.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setTemplateDialogOpen(true)}
                      className="text-xs gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Choisir un modèle
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              blocks.map((block, index) => {
                const isBeingDragged = draggedBlockIndex === index;
                const isTarget = dropTargetIndex === index;
                const showIndicatorAbove = isTarget && dropPosition === 'above';
                const showIndicatorBelow = isTarget && dropPosition === 'below';
                const isSelected = selectedBlockId === block._tempId;

                return (
                  <React.Fragment key={block._tempId}>
                    {showIndicatorAbove && (
                      <div className="relative z-30 h-1 bg-indigo-600 my-0.5 flex items-center justify-center">
                        <span className="absolute -top-2.5 bg-indigo-600 text-white text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider shadow-sm">
                          Insérer ici
                        </span>
                      </div>
                    )}

                    <div
                      ref={(el) => {
                        blockNodeRefs.current[block._tempId] = el;
                      }}
                      draggable={true}
                      onDragStart={(e) => {
                        setDraggedBlockIndex(index);
                        e.dataTransfer.setData('text/plain', String(index));
                        e.dataTransfer.setData('application/funnel-block-reorder', String(index));
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = e.clientY - rect.top < rect.height / 2 ? 'above' : 'below';
                        setDropTargetIndex(index);
                        setDropPosition(pos);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const paletteType = e.dataTransfer.getData('application/funnel-block-type');
                        const reorderIdxStr = e.dataTransfer.getData('application/funnel-block-reorder');
                        if (paletteType) {
                          insertBlockAt(paletteType, index, dropPosition);
                        } else if (reorderIdxStr || draggedBlockIndex !== null) {
                          const fromIdx = reorderIdxStr ? parseInt(reorderIdxStr, 10) : draggedBlockIndex!;
                          if (!isNaN(fromIdx)) reorderBlockTo(fromIdx, index, dropPosition);
                        }
                        setDraggedBlockIndex(null);
                        setDropTargetIndex(null);
                      }}
                      onDragEnd={() => {
                        setDraggedBlockIndex(null);
                        setDropTargetIndex(null);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBlockId(block._tempId);
                      }}
                      className={`relative group cursor-pointer transition-all ${
                        isSelected
                          ? 'ring-2 ring-indigo-600 ring-inset z-10'
                          : 'hover:ring-2 hover:ring-indigo-300/80 hover:ring-inset'
                      } ${!block.is_visible ? 'opacity-40 grayscale-[50%]' : ''} ${
                        isBeingDragged ? 'opacity-30' : ''
                      }`}
                    >
                      {/* Top-left section badge + drag handle */}
                      <div
                        className={`absolute top-2 left-2 z-20 flex items-center gap-1 transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center gap-1 bg-indigo-600 text-white text-[11px] font-bold px-2 py-1 rounded-lg shadow-md cursor-grab active:cursor-grabbing">
                          <GripVertical className="h-3 w-3 opacity-80" />
                          <span>{block_types[block.type]?.label || block.type}</span>
                        </div>
                      </div>

                      {/* Top-right floating block toolbar */}
                      <div
                        className={`absolute top-2 right-2 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg p-0.5 shadow-md transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveBlock(block._tempId, 'up');
                          }}
                          disabled={index === 0}
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                          title="Monter"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveBlock(block._tempId, 'down');
                          }}
                          disabled={index === blocks.length - 1}
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                          title="Descendre"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateBlock(block._tempId);
                          }}
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
                          title="Dupliquer"
                        >
                          <CopyPlus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBlockVisibility(block._tempId);
                          }}
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 hover:text-sky-600 cursor-pointer"
                          title={block.is_visible ? 'Masquer' : 'Afficher'}
                        >
                          {block.is_visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteBlock(block._tempId);
                          }}
                          className="p-1 rounded-md text-slate-600 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Actual Block Preview */}
                      <FunnelBlockPreview
                        block={block}
                        product={product}
                        store={store}
                        pageSettings={funnel.settings}
                        isMobile={previewMode === 'mobile'}
                      />

                      {/* Systeme.io / Shopify Between-Block Quick Insert "+" */}
                      <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 z-20 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInsertModalIndex(index);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold shadow-md cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          Ajouter ici
                        </button>
                      </div>
                    </div>

                    {showIndicatorBelow && (
                      <div className="relative z-30 h-1 bg-indigo-600 my-0.5 flex items-center justify-center">
                        <span className="absolute -top-2.5 bg-indigo-600 text-white text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider shadow-sm">
                          Insérer ici
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </div>
        </main>

        {/* RIGHT INSPECTOR — Block Settings */}
        <aside className="w-80 flex-shrink-0 bg-white border-l border-slate-200 flex flex-col min-h-0 overflow-hidden">
          {selectedBlock ? (
            <>
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-white shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-slate-900 truncate">
                      {block_types[selectedBlock.type]?.label || selectedBlock.type}
                    </p>
                    <p className="text-[10px] text-slate-400">Propriétés de la section</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-slate-500 hover:text-indigo-600"
                    onClick={() => duplicateBlock(selectedBlock._tempId)}
                    title="Dupliquer"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-slate-500 hover:text-rose-600"
                    onClick={() => deleteBlock(selectedBlock._tempId)}
                    title="Supprimer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                <FunnelBlockEditor
                  key={selectedBlock._tempId}
                  block={selectedBlock}
                  product={product}
                  onChange={(updates) => updateBlockSettings(selectedBlock._tempId, updates)}
                />
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-center text-slate-400">
                <Settings className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800">Aucune section sélectionnée</p>
                <p className="text-xs text-slate-500">
                  Cliquez sur une section de la page pour personnaliser son texte, ses couleurs et sa mise en page.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveTab('theme')}
                className="text-xs gap-1.5"
              >
                <Palette className="h-3.5 w-3.5" />
                Thème & boosters
              </Button>
            </div>
          )}
        </aside>
      </div>

      {/* ── Quick Insert Block Modal (Systeme.io / Shopify "+" between sections) ── */}
      <Dialog open={insertModalIndex !== null} onOpenChange={(open) => !open && setInsertModalIndex(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-5 pt-5 pb-3 border-b border-slate-100">
            <DialogTitle className="text-base font-bold">Insérer une section</DialogTitle>
            <DialogDescription className="text-xs">
              Choisissez le bloc à insérer juste en dessous de cette section.
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto flex-1 min-h-0 px-2 pb-4">
            <FunnelBlockPalette
              blockTypes={block_types}
              compact
              onAdd={(type) => {
                if (insertModalIndex !== null) {
                  insertBlockAt(type, insertModalIndex, 'below');
                }
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* ── 1-Click Template Switcher Modal ── */}
      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">Modèles de tunnel prêts à convertir</DialogTitle>
            <DialogDescription className="text-xs">
              Appliquez une structure inspirée de YouCan, Shopify ou Systeme.io. Vous pouvez annuler avec Ctrl+Z.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {templates.map((tpl) => {
              const isCurrent = funnel.settings?.template === tpl.key;
              return (
                <div
                  key={tpl.key}
                  className={`rounded-2xl border-2 p-4 bg-white flex flex-col justify-between gap-4 transition-all ${
                    isCurrent ? 'border-indigo-500 shadow-sm' : 'border-slate-200/80 hover:border-indigo-300'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: tpl.accent }}
                      >
                        {tpl.tag}
                      </span>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600">
                          <Check className="h-3.5 w-3.5" /> Actuel
                        </span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-sm text-slate-900">{tpl.name}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{tpl.description}</p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {tpl.blocks_preview.slice(0, 6).map((lbl) => (
                        <span
                          key={lbl}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/80 text-slate-600"
                        >
                          {lbl}
                        </span>
                      ))}
                      {tpl.blocks_preview.length > 6 && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 text-slate-400">
                          +{tpl.blocks_preview.length - 6}
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => applyTemplate(tpl)}
                    className="w-full text-xs font-bold"
                    style={{ backgroundColor: tpl.accent, color: '#ffffff' }}
                  >
                    Appliquer
                  </Button>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
