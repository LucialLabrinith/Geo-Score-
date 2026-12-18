import React from 'react';
import {
  AlertOctagon,
  ExternalLink,
  Globe,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { GroundingSource } from '../types/geo';

interface LiveGroundingProofPanelProps {
  sources: GroundingSource[];
  searchQueries: string[];
  groundingSummary?: string;
  groundingNotice?: string;
  freeTierMode?: boolean;
  modelUsed?: string;
  brandName: string;
  onOpenVault?: () => void;
}

export const LiveGroundingProofPanel: React.FC<LiveGroundingProofPanelProps> = ({
  sources,
  searchQueries,
  groundingSummary,
  groundingNotice,
  freeTierMode,
  modelUsed,
  brandName,
  onOpenVault,
}) => {
  const hasCitations = sources.length > 0;
  const isFreeTierFallback = Boolean(freeTierMode || groundingNotice) && !hasCitations;

  return (
    <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
            <span>Live Search Grounding Verification</span>
            {modelUsed && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {modelUsed}
                </span>
              </>
            )}
          </div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Live Grounding Proof · Sources &amp; Citations Found on the Web
          </h3>
        </div>

        {hasCitations ? (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-800 dark:text-emerald-200 whitespace-nowrap shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
            <span className="tabular-nums">
              {sources.length} Live Web {sources.length === 1 ? 'Citation' : 'Citations'} Verified
            </span>
          </div>
        ) : isFreeTierFallback ? (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs font-medium text-amber-900 dark:text-amber-200 shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
            <span>
              {groundingNotice ||
                'Generated in Free-Tier Mode (Add Tier 1 billing in AI Studio for Live Web Search)'}
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-red-500/15 border border-red-500/50 text-xs font-semibold text-red-800 dark:text-red-200 whitespace-nowrap shrink-0 shadow-[0_0_24px_rgba(239,68,68,0.28)]">
            <AlertOctagon className="w-4 h-4 text-red-600 dark:text-red-400" />
            <span>0 Live Web Citations Found — Critical Alert</span>
          </div>
        )}
      </div>

      {groundingSummary && (
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {groundingSummary}
        </p>
      )}

      {searchQueries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 pt-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-300">
            <Search className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
            <span>Queries Executed:</span>
          </span>
          {searchQueries.map((query, idx) => (
            <span
              key={query}
              className="font-mono text-[11px] text-cyan-700 dark:text-cyan-200/90"
            >
              &ldquo;{query}&rdquo;{idx < searchQueries.length - 1 ? ' · ' : ''}
            </span>
          ))}
        </div>
      )}

      {hasCitations ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 pt-1">
          {sources.map((src, idx) => (
            <a
              key={`${src.url}-${idx}`}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-2xl glass-surface-subtle p-3.5 flex items-start justify-between gap-3 hover:bg-emerald-500/[0.06] dark:hover:bg-white/[0.07] hover:border-emerald-500/40 transition-all spring-transition"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-200 transition-colors line-clamp-2">
                  {src.title}
                </p>
                <p className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300/90 truncate">
                  {src.domain || src.url}
                </p>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-300 shrink-0 mt-0.5 transition-colors" />
            </a>
          ))}
        </div>
      ) : isFreeTierFallback ? (
        <div className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p className="flex-1 min-w-[220px]">
            Full entity analysis, rewrites, JSON-LD schema, prompt simulations, and 30-day sprint were generated for{' '}
            <strong className="font-semibold text-slate-900 dark:text-white">{brandName}</strong>{' '}
            using Free-Tier Mode without external Google Search URLs.
          </p>
          {onOpenVault && (
            <button
              type="button"
              onClick={onOpenVault}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/15 border border-slate-900/12 dark:border-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              API Key &amp; Billing Settings
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-red-500/[0.08] border border-red-500/35 p-4 text-xs sm:text-sm text-red-900 dark:text-red-100 leading-relaxed">
          Live Google Search returned zero grounded web citations for{' '}
          <strong className="font-semibold text-red-950 dark:text-white">
            {brandName}
          </strong>
          . AI answer engines currently lack verifiable public sources to
          reference your brand—prioritize the blindspots and JSON-LD schema
          fixes below.
        </div>
      )}
    </div>
  );
};
