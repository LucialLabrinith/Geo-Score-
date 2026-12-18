import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Globe, Loader2, Sparkles } from 'lucide-react';
import type { ApiSettings, AuditGoal, AuditInput } from '../types/geo';

interface InputConsoleProps {
  input: AuditInput;
  onChange: (next: AuditInput) => void;
  onSubmit: () => void;
  isLoading: boolean;
  errorMessage: string | null;
  onOpenVault: () => void;
  apiSettings: ApiSettings;
  onChangeApiSettings: (next: ApiSettings) => void;
}

const GOALS: AuditGoal[] = [
  'Local Dominance',
  'Global SaaS Authority',
  'E-Commerce Product Citations',
];

const AUDIT_STAGES = [
  'Querying Live Search Index...',
  'Analyzing Competitor Citations...',
  'Extracting Grounding Sources...',
];

export const InputConsole: React.FC<InputConsoleProps> = ({
  input,
  onChange,
  onSubmit,
  isLoading,
  errorMessage,
  onOpenVault,
  apiSettings,
  onChangeApiSettings,
}) => {
  const [stageIndex, setStageIndex] = useState(0);
  const [magnet, setMagnet] = useState({ x: 0, y: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isLoading) {
      setStageIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setStageIndex((prev) => (prev + 1) % AUDIT_STAGES.length);
    }, 1700);
    return () => window.clearInterval(timer);
  }, [isLoading]);

  const updateField = <K extends keyof AuditInput>(
    field: K,
    value: AuditInput[K]
  ) => {
    onChange({ ...input, [field]: value });
  };

  const handleBtnMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isLoading) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 5;
    setMagnet({ x: dx, y: dy });
  };

  const handleBtnMouseLeave = () => {
    setMagnet({ x: 0, y: 0 });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoading) {
      onSubmit();
    }
  };

  const inputClass =
    'w-full rounded-xl bg-white/90 dark:bg-[#04070f]/85 border border-slate-900/12 dark:border-white/12 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-500/20';

  return (
    <aside className="glass-panel rounded-3xl p-5 sm:p-6 no-print">
      <div className="mb-5">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Brand Entity Console
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
          Configure your entity profile to benchmark AI answer citations.
        </p>
      </div>

      <form onSubmit={handleFormSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="brandName"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Brand / Business Name
          </label>
          <input
            id="brandName"
            type="text"
            required
            value={input.brandName}
            onChange={(e) => updateField('brandName', e.target.value)}
            placeholder="e.g., Vespera Dental Studio"
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="websiteUrl"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Website URL
          </label>
          <input
            id="websiteUrl"
            type="text"
            required
            value={input.websiteUrl}
            onChange={(e) => updateField('websiteUrl', e.target.value)}
            placeholder="https://yourdomain.com"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="industry"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Industry / Niche
            </label>
            <input
              id="industry"
              type="text"
              required
              value={input.industry}
              onChange={(e) => updateField('industry', e.target.value)}
              placeholder="e.g., B2B FinTech SaaS"
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="targetRegion"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Target City / Region
            </label>
            <input
              id="targetRegion"
              type="text"
              required
              value={input.targetRegion}
              onChange={(e) => updateField('targetRegion', e.target.value)}
              placeholder="e.g., Austin, TX or Global"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="primaryOffer"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Primary Product / Service
          </label>
          <textarea
            id="primaryOffer"
            rows={2}
            required
            value={input.primaryOffer}
            onChange={(e) => updateField('primaryOffer', e.target.value)}
            placeholder="Describe your signature product or core high-margin service..."
            className={`${inputClass} resize-none leading-relaxed`}
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Top 2 Competitors
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
            <input
              type="text"
              aria-label="Competitor 1"
              value={input.competitorOne}
              onChange={(e) => updateField('competitorOne', e.target.value)}
              placeholder="Competitor 1"
              className={inputClass}
            />
            <input
              type="text"
              aria-label="Competitor 2"
              value={input.competitorTwo}
              onChange={(e) => updateField('competitorTwo', e.target.value)}
              placeholder="Competitor 2"
              className={inputClass}
            />
          </div>
        </div>

        {/* Interactive Tone / Goal Selector */}
        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Citation Strategy Goal
          </span>
          <div className="flex flex-col gap-1.5">
            {GOALS.map((goal) => {
              const active = input.goal === goal;
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => updateField('goal', goal)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer spring-transition flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-emerald-500/15 dark:bg-gradient-to-r dark:from-emerald-500/20 dark:to-cyan-500/15 text-emerald-900 dark:text-emerald-200 border border-emerald-500/45 shadow-sm shadow-emerald-500/10'
                      : 'bg-slate-900/[0.03] dark:bg-white/[0.03] hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-300 border border-slate-900/10 dark:border-white/10'
                  }`}
                >
                  <span className="truncate">{goal}</span>
                  {active && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-2">
            <p>{errorMessage}</p>
            {(errorMessage.toLowerCase().includes('key') ||
              errorMessage.toLowerCase().includes('quota') ||
              errorMessage.includes('429')) && (
              <button
                type="button"
                onClick={onOpenVault}
                className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline underline-offset-4 cursor-pointer"
              >
                Open API Key Vault
              </button>
            )}
          </div>
        )}

        {/* Live Web Search Toggle & Model Tier Summary */}
        <div className="rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
              <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
              <span className="truncate">Live Web Search</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {apiSettings.proPaidMode
                ? 'Pro Mode (gemini-2.5-pro)'
                : 'Free-Tier Default (gemini-2.5-flash)'}
              {' · '}
              <button
                type="button"
                onClick={onOpenVault}
                className="text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
              >
                Settings
              </button>
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={apiSettings.liveWebSearch}
            aria-label="Toggle Live Web Search"
            onClick={() =>
              onChangeApiSettings({
                ...apiSettings,
                liveWebSearch: !apiSettings.liveWebSearch,
              })
            }
            className={`relative inline-flex items-center h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${
              apiSettings.liveWebSearch
                ? 'bg-emerald-500 border-emerald-400'
                : 'bg-slate-300 dark:bg-white/15 border-slate-400/50 dark:border-white/15'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                apiSettings.liveWebSearch ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {/* Glowing Magnetic Primary CTA */}
        <div className="pt-1">
          <button
            ref={btnRef}
            type="submit"
            disabled={isLoading}
            onMouseMove={handleBtnMouseMove}
            onMouseLeave={handleBtnMouseLeave}
            style={{
              transform: `translate3d(${magnet.x}px, ${magnet.y}px, 0)`,
              transition: isLoading
                ? 'opacity 200ms ease'
                : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), filter 200ms ease',
            }}
            className="group relative w-full overflow-hidden rounded-xl px-5 py-3.5 text-sm font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 via-cyan-300 to-emerald-400 shadow-lg shadow-emerald-500/25 hover:brightness-105 disabled:opacity-80 disabled:cursor-wait cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <span className="relative z-10 flex items-center justify-center gap-2 whitespace-nowrap">
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-slate-950 shrink-0" />
                  <span>{AUDIT_STAGES[stageIndex]}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-slate-950 shrink-0" />
                  <span>Run Deep AI Citation Audit</span>
                  <ArrowRight className="w-4 h-4 text-slate-950 transition-transform duration-200 group-hover:translate-x-0.5 shrink-0" />
                </>
              )}
            </span>
          </button>

          {isLoading && (
            <div className="mt-3 space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-amber-400 spring-transition"
                  style={{ width: `${((stageIndex + 1) / AUDIT_STAGES.length) * 100}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Stage {stageIndex + 1} of 3</span>
                <span>
                  {apiSettings.liveWebSearch
                    ? 'Live Web Search'
                    : 'Free-Tier Direct Mode'}
                </span>
              </div>
            </div>
          )}
        </div>
      </form>
    </aside>
  );
};
