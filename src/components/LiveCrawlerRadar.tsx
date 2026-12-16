import React, { useEffect, useState } from 'react';
import { Globe, Radio, Search } from 'lucide-react';
import type { AuditInput } from '../types/geo';

interface LiveCrawlerRadarProps {
  input: AuditInput;
}

const RADAR_STAGES = [
  {
    label: 'Querying Live Search Index...',
    detail: 'Dispatching real-time brand, regional, and site index queries.',
  },
  {
    label: 'Analyzing Competitor Citations...',
    detail: 'Benchmarking dominant category sources and AI answer authority.',
  },
  {
    label: 'Extracting Grounding Sources...',
    detail: 'Verifying clickable web citations and compiling structured fixes.',
  },
];

export const LiveCrawlerRadar: React.FC<LiveCrawlerRadarProps> = ({ input }) => {
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStageIdx((prev) => (prev + 1) % RADAR_STAGES.length);
    }, 2100);
    return () => window.clearInterval(timer);
  }, []);

  let domain = input.websiteUrl.trim();
  try {
    domain = new URL(
      domain.startsWith('http') ? domain : `https://${domain}`
    ).hostname.replace(/^www\./, '');
  } catch {
    domain = domain.replace(/^https?:\/\//, '').split('/')[0] || 'brand-domain';
  }

  const activeProbes = [
    `${input.brandName || 'Brand'} ${input.targetRegion || 'Region'}`,
    `Best ${input.industry || 'Category'} in ${input.targetRegion || 'Region'}`,
    `site:${domain}`,
  ];

  const currentStage = RADAR_STAGES[stageIdx];

  return (
    <section
      aria-live="polite"
      aria-label="Live Web Crawler Radar"
      className="glass-panel rounded-3xl p-6 sm:p-8 tab-panel-enter"
    >
      <div className="flex flex-col md:flex-row items-center gap-8">
        <div className="relative w-48 h-48 shrink-0 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-2 rounded-full bg-emerald-500/12 blur-xl"
          />

          <div className="relative w-44 h-44 rounded-full border border-emerald-500/35 dark:border-emerald-400/25 bg-slate-900 dark:bg-[#040812]/90 overflow-hidden shadow-inner shadow-emerald-500/15">
            <div className="absolute inset-4 rounded-full border border-cyan-400/25" />
            <div className="absolute inset-9 rounded-full border border-emerald-400/25" />
            <div className="absolute inset-14 rounded-full border border-amber-400/25" />

            <div className="absolute inset-y-0 left-1/2 w-px bg-white/15" />
            <div className="absolute inset-x-0 top-1/2 h-px bg-white/15" />

            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full animate-[spin_3s_linear_infinite]"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(16, 185, 129, 0.45) 0deg, rgba(6, 182, 212, 0.16) 55deg, transparent 110deg, transparent 360deg)',
              }}
            />

            <span className="absolute top-7 right-11 w-2 h-2 rounded-full bg-emerald-300 shadow-[0_0_10px_#10B981] animate-pulse" />
            <span className="absolute bottom-10 left-9 w-2 h-2 rounded-full bg-cyan-300 shadow-[0_0_10px_#06B6D4] animate-pulse" />
            <span className="absolute top-14 left-10 w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_#F59E0B] animate-pulse" />

            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-8 h-8 rounded-full bg-emerald-500/25 border border-emerald-400/60 flex items-center justify-center">
                <Radio className="w-4 h-4 text-emerald-300" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-4 w-full">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 mb-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>Live Web Crawler Radar</span>
            </div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
              {currentStage.label}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {currentStage.detail}
            </p>
          </div>

          <div className="space-y-2">
            <div className="h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-amber-400 spring-transition"
                style={{ width: `${((stageIdx + 1) / RADAR_STAGES.length) * 100}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>Stage {stageIdx + 1} of 3</span>
              <span>Google Search Grounding Active</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {activeProbes.map((probe, idx) => {
              const isHighlighted = idx === stageIdx;
              return (
                <div
                  key={probe}
                  className={`rounded-xl px-3 py-2.5 border text-xs transition-all spring-transition ${
                    isHighlighted
                      ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-900 dark:text-emerald-100'
                      : 'bg-slate-900/[0.03] dark:bg-white/[0.03] border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-medium mb-1">
                    <Search className="w-3 h-3 shrink-0 text-cyan-600 dark:text-cyan-300" />
                    <span className="truncate">Probe 0{idx + 1}</span>
                  </div>
                  <p className="font-mono text-[11px] truncate text-slate-700 dark:text-slate-300">
                    {probe}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
