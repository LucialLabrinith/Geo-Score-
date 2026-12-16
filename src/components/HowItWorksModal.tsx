import React from 'react';
import { Code2, Compass, FileText, Layers, X } from 'lucide-react';

interface HowItWorksModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PILLARS = [
  {
    icon: Compass,
    title: '01. Entity Clarity',
    accent: 'text-emerald-600 dark:text-emerald-300',
    description:
      'Measures how unambiguously ChatGPT, Gemini, and Perplexity can identify who you are, what category you own, and where you operate without confusing you with similarly named competitors.',
  },
  {
    icon: Code2,
    title: '02. Schema Readiness',
    accent: 'text-cyan-600 dark:text-cyan-300',
    description:
      'Evaluates machine-readable JSON-LD signals (Organization, LocalBusiness, and FAQPage graphs) that ground LLM retrieval and prevent hallucinated pricing, services, or locations.',
  },
  {
    icon: FileText,
    title: '03. Quotable Authority',
    accent: 'text-amber-600 dark:text-amber-300',
    description:
      'Transforms vague marketing fluff into dense, verifiable, fact-first statements and Q&A blocks designed specifically for zero-click AI answer extraction.',
  },
  {
    icon: Layers,
    title: '04. Competitor Edge',
    accent: 'text-emerald-600 dark:text-emerald-300',
    description:
      'Benchmarks your positioning against top category rivals and surfaces high-intent buyer prompts plus a 30-day roadmap to win recurring AI citations.',
  },
];

export const HowItWorksModal: React.FC<HowItWorksModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-it-works-title"
    >
      <div className="w-full max-w-2xl rounded-3xl glass-panel p-6 sm:p-8 tab-panel-enter max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2
              id="how-it-works-title"
              className="font-display text-2xl font-semibold text-slate-900 dark:text-white"
            >
              How Generative Engine Optimization Works
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Traditional SEO ranks blue links. GEO makes AI answer engines
              verify, quote, and recommend your brand by name.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How It Works"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl glass-surface-subtle p-5 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${pillar.accent}`} />
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {pillar.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-6 pt-5 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Tip: Click <span className="text-slate-900 dark:text-slate-200 font-medium">Live Demo Fill</span> in the top bar to test a full audit in seconds.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
