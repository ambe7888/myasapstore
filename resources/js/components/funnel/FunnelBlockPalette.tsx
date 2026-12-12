import React, { useMemo, useState } from 'react';
import {
  Layout,
  ShoppingBag,
  CheckCircle,
  MessageSquare,
  Clock,
  PlayCircle,
  Type,
  Image,
  HelpCircle,
  Shield,
  Award,
  Tag,
  MousePointer,
  Minus,
  Split,
  Megaphone,
  ClipboardCheck,
  MessageCircle,
  Columns2,
  GitCompare,
  Truck,
  BarChart3,
  Flame,
  LayoutGrid,
  Search,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';

export const BLOCK_ICON_MAP: Record<string, React.FC<any>> = {
  megaphone: Megaphone,
  layout: Layout,
  'shopping-bag': ShoppingBag,
  'clipboard-check': ClipboardCheck,
  'message-circle': MessageCircle,
  columns: Columns2,
  'git-compare': GitCompare,
  truck: Truck,
  'bar-chart': BarChart3,
  flame: Flame,
  grid: LayoutGrid,
  'check-circle': CheckCircle,
  'message-square': MessageSquare,
  clock: Clock,
  'play-circle': PlayCircle,
  type: Type,
  image: Image,
  'help-circle': HelpCircle,
  shield: Shield,
  award: Award,
  tag: Tag,
  'mouse-pointer': MousePointer,
  minus: Minus,
  'separator-horizontal': Split,
};

const CATEGORY_ORDER = ['conversion', 'header', 'product', 'content', 'social', 'urgency', 'media', 'layout'];
const CATEGORY_LABELS: Record<string, string> = {
  conversion: 'Conversion & Commande',
  header: 'En-tête & Hero',
  product: 'Produit & Offre',
  content: 'Contenu & Arguments',
  social: 'Preuve sociale',
  urgency: 'Urgence',
  media: 'Médias',
  layout: 'Mise en page',
};

interface Props {
  blockTypes: Record<string, { label: string; icon: string; category: string }>;
  onAdd: (type: string) => void;
  compact?: boolean;
}

export default function FunnelBlockPalette({ blockTypes, onAdd, compact = false }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map: Record<string, Array<{ type: string; label: string; icon: string }>> = {};
    Object.entries(blockTypes).forEach(([type, info]) => {
      if (q && !info.label.toLowerCase().includes(q) && !type.toLowerCase().includes(q)) {
        return;
      }
      if (!map[info.category]) map[info.category] = [];
      map[info.category].push({ type, ...info });
    });
    return map;
  }, [blockTypes, query]);

  const categories = CATEGORY_ORDER.filter((cat) => grouped[cat]?.length);

  return (
    <div className="p-3 space-y-4">
      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Rechercher un bloc...')}
          className="h-8 pl-8 text-xs bg-white border-slate-200 focus-visible:ring-1 focus-visible:ring-indigo-500"
        />
      </div>

      {categories.length === 0 ? (
        <p className="text-xs text-center text-slate-400 py-6">{t('Aucun bloc trouvé')}</p>
      ) : (
        categories.map((category) => (
          <div key={category}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 px-0.5">
              {t(CATEGORY_LABELS[category] || category)}
            </p>
            <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2'} gap-2`}>
              {grouped[category].map(({ type, label, icon }) => {
                const Icon = BLOCK_ICON_MAP[icon] || Layout;
                return (
                  <button
                    key={type}
                    type="button"
                    draggable={true}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', type);
                      e.dataTransfer.setData('application/funnel-block-type', type);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => onAdd(type)}
                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl border border-slate-200/80 bg-white hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700 shadow-2xs transition-all text-slate-700 group cursor-pointer active:cursor-grabbing select-none"
                    title={t('Cliquer ou glisser sur la page')}
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-50 group-hover:bg-indigo-100/70 flex items-center justify-center transition-colors">
                      <Icon className="h-4 w-4 text-slate-500 group-hover:text-indigo-600 transition-colors" />
                    </div>
                    <span className="text-[11px] font-semibold text-center leading-tight line-clamp-2">
                      {t(label)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
