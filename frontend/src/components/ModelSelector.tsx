import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Check, ChevronDown, RefreshCw, Sparkles, Zap } from 'lucide-react';
import type { AIModelInfo } from '../types';

interface ModelSelectorProps {
  models: AIModelInfo[];
  selectedModel: string;
  autoRoute: boolean;
  onSelectModel: (modelId: string, isAuto: boolean) => void;
  onRefreshModels: () => Promise<void>;
}

function formatContext(ctx?: number | null): string {
  if (!ctx) return '';
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(1).replace('.0', '')}M ctx`;
  if (ctx >= 1_000) return `${Math.round(ctx / 1_000)}K ctx`;
  return `${ctx} ctx`;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  selectedModel,
  autoRoute,
  onSelectModel,
  onRefreshModels,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentModel = models.find((m) => m.id === selectedModel);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.specialty.toLowerCase().includes(q)
    );
  }, [models, search]);

  const featured = filtered.filter((m) => m.is_featured);
  const others = filtered.filter((m) => !m.is_featured);

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setRefreshing(true);
    try {
      await onRefreshModels();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-charcoal border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors text-xs"
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            autoRoute
              ? 'bg-[#C8A878]'
              : currentModel?.is_available === false
              ? 'bg-red-500'
              : 'bg-emerald-500'
          }`}
        />
        <span className="font-medium text-neutral-900 dark:text-ivory truncate max-w-[170px] sm:max-w-[230px]">
          {autoRoute ? 'Auto Router (Task-Based)' : currentModel?.name || selectedModel}
        </span>
        {!autoRoute && currentModel?.context_length && (
          <span className="hidden md:inline font-mono text-[10px] text-neutral-400">
            {formatContext(currentModel.context_length)}
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 z-50 w-[330px] sm:w-[400px] rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-charcoal shadow-2xl overflow-hidden">
          {/* Search & Refresh */}
          <div className="p-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search models, providers, specialties..."
              className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none"
            />
            <button
              type="button"
              onClick={handleRefresh}
              title="Verify live model availability"
              className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="max-h-[380px] overflow-y-auto p-2 space-y-2">
            {/* Automatic Task-Based Router */}
            <button
              type="button"
              onClick={() => {
                onSelectModel('openrouter/free', true);
                setOpen(false);
              }}
              className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-start justify-between gap-2 ${
                autoRoute
                  ? 'border-[#C8A878]/70 bg-[#C8A878]/10'
                  : 'border-neutral-200/80 dark:border-neutral-800 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/50'
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-ivory">
                  <Zap className="w-3.5 h-3.5 text-[#C8A878]" />
                  <span>Auto Model Routing</span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-500">
                    FREE ONLY
                  </span>
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Routes Nemotron (reasoning), Flint (coding), Gemma (chat), Particle (agentic), Muse Ember (fast).
                </div>
              </div>
              {autoRoute && <Check className="w-4 h-4 text-[#C8A878] shrink-0 mt-0.5" />}
            </button>

            {featured.length > 0 && (
              <div>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  Curated Free Models
                </div>
                <div className="space-y-1">
                  {featured.map((m) => (
                    <ModelRow
                      key={m.id}
                      model={m}
                      selected={!autoRoute && m.id === selectedModel}
                      onSelect={() => {
                        onSelectModel(m.id, false);
                        setOpen(false);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {others.length > 0 && (
              <div>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  Other Free OpenRouter Models
                </div>
                <div className="space-y-1">
                  {others.map((m) => (
                    <ModelRow
                      key={m.id}
                      model={m}
                      selected={!autoRoute && m.id === selectedModel}
                      onSelect={() => {
                        onSelectModel(m.id, false);
                        setOpen(false);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const ModelRow: React.FC<{
  model: AIModelInfo;
  selected: boolean;
  onSelect: () => void;
}> = ({ model, selected, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    className={`w-full text-left px-2.5 py-2 rounded-xl transition-colors flex items-start justify-between gap-2 ${
      selected
        ? 'bg-neutral-200/80 dark:bg-neutral-800'
        : 'hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
    }`}
  >
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5">
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            model.is_available ? 'bg-emerald-500' : 'bg-red-500'
          }`}
          title={model.is_available ? 'Available' : 'Unavailable'}
        />
        <span className="text-xs font-medium text-neutral-900 dark:text-ivory truncate">
          {model.name}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-neutral-500 dark:text-neutral-400">
        <span className="font-medium">{model.provider}</span>
        {model.context_length && (
          <>
            <span>·</span>
            <span className="font-mono">{formatContext(model.context_length)}</span>
          </>
        )}
        {model.specialty && (
          <>
            <span>·</span>
            <span className="text-[#B89660] dark:text-[#C8A878]">{model.specialty}</span>
          </>
        )}
      </div>
    </div>
    <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
      {model.is_free && (
        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          FREE
        </span>
      )}
      {selected && <Sparkles className="w-3.5 h-3.5 text-[#C8A878]" />}
    </div>
  </button>
);
