import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  Code2,
  Compass,
  Download,
  FileText,
  Flame,
  Info,
  MessageSquareText,
  Printer,
  ShieldAlert,
  Sparkles,
  TerminalSquare,
} from 'lucide-react';
import type { AuditInput, BlindspotItem, GeoAuditResult } from '../types/geo';
import { CHECKLIST_STORAGE_PREFIX, buildMarkdownReport } from '../services/auditService';
import { CitationScoreGauge } from './CitationScoreGauge';
import { CopyButton } from './CopyButton';
import {
  DeepExplanationModal,
  type DeepExplanationTarget,
  type SubScoreKey,
  type WelcomeFeatureId,
} from './DeepExplanationModal';
import { JsonLdHighlighter } from './JsonLdHighlighter';
import { LiveCrawlerRadar } from './LiveCrawlerRadar';
import { LiveGroundingProofPanel } from './LiveGroundingProofPanel';
import { TiltGlassCard } from './TiltGlassCard';

interface CommandCenterProps {
  input: AuditInput;
  result: GeoAuditResult | null;
  isLoading: boolean;
  onPopulateAndRunSample: () => void;
  onFillSampleOnly: () => void;
  onOpenVault: () => void;
}

type TabId = 'blindspots' | 'rewrites' | 'schema' | 'simulator';

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'blindspots', label: 'AI Blindspots & Fixes', icon: ShieldAlert },
  { id: 'rewrites', label: 'Quotable Rewrites & FAQ', icon: FileText },
  { id: 'schema', label: 'JSON-LD Schema', icon: Code2 },
  { id: 'simulator', label: 'Prompt Simulator & 30-Day Plan', icon: TerminalSquare },
];

export const CommandCenter: React.FC<CommandCenterProps> = ({
  input,
  result,
  isLoading,
  onPopulateAndRunSample,
  onFillSampleOnly,
  onOpenVault,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('blindspots');
  const [expandedBlindspots, setExpandedBlindspots] = useState<Record<string, boolean>>({});
  const [checkedTasks, setCheckedTasks] = useState<Record<string, boolean>>({});
  const [deepTarget, setDeepTarget] = useState<DeepExplanationTarget>(null);

  // Persist 30-day checklist progress per brand domain
  const checklistKey = `${CHECKLIST_STORAGE_PREFIX}${(input.brandName || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(checklistKey);
      setCheckedTasks(raw ? JSON.parse(raw) : {});
    } catch {
      setCheckedTasks({});
    }
  }, [checklistKey]);

  useEffect(() => {
    if (result?.blindspots?.length) {
      const initial: Record<string, boolean> = {};
      result.blindspots.forEach((b, idx) => {
        initial[b.id || String(idx)] = idx === 0;
      });
      setExpandedBlindspots(initial);
    }
  }, [result]);

  const toggleChecklistTask = (taskId: string) => {
    setCheckedTasks((prev) => {
      const next = { ...prev, [taskId]: !prev[taskId] };
      try {
        localStorage.setItem(checklistKey, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleExportMarkdown = () => {
    if (!result) return;
    const md = buildMarkdownReport(input, result);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = (input.brandName || 'brand')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `geo-audit-${slug}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  if (isLoading) {
    return <LiveCrawlerRadar input={input} />;
  }

  if (!result) {
    const welcomeCards: {
      id: WelcomeFeatureId;
      title: string;
      desc: string;
      accent: string;
    }[] = [
      {
        id: 'matrix',
        title: '01. Citation Score & 4-Pillar Matrix',
        desc: 'Quantifies Entity Clarity, Schema Readiness, Quotable Authority, and Competitor Edge.',
        accent: 'group-hover:text-emerald-300',
      },
      {
        id: 'rewrites',
        title: '02. LLM-Optimized Copy & FAQ Engine',
        desc: 'Side-by-side vague-to-quotable rewrites plus 5 answer-extraction Q&A blocks.',
        accent: 'group-hover:text-cyan-300',
      },
      {
        id: 'schema',
        title: '03. Ready-to-Paste JSON-LD Graph',
        desc: 'Syntax-highlighted Organization/LocalBusiness + FAQPage schema tailored to your domain.',
        accent: 'group-hover:text-amber-300',
      },
      {
        id: 'sprint',
        title: '04. Buyer Prompts & 30-Day Sprint',
        desc: 'Test realistic buyer prompts across answer engines with an interactive execution tracker.',
        accent: 'group-hover:text-emerald-300',
      },
    ];

    return (
      <>
        <section className="glass-panel rounded-3xl p-7 sm:p-10 flex flex-col justify-between min-h-[540px]">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-emerald-300 mb-3">
              AI Search Visibility Command Center
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white leading-tight text-balance">
              See why AI answer engines cite your rivals—and ship the exact fixes.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed mt-4">
              Enter your brand details on the left or run a live sample brand to
              generate a structured Generative Engine Optimization audit across
              ChatGPT, Gemini, and Perplexity.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onPopulateAndRunSample}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-500/20"
              >
                <Sparkles className="w-4 h-4" />
                <span>Populate Sample Brand</span>
              </button>
              <button
                type="button"
                onClick={onFillSampleOnly}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Fill Form Only</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-10 pt-8 border-t border-white/10">
            {welcomeCards.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setDeepTarget({ kind: 'welcome', featureId: item.id })
                }
                className="group text-left rounded-2xl glass-surface-subtle p-4 sm:p-5 hover:bg-white/[0.07] hover:border-white/25 transition-all cursor-pointer spring-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3
                    className={`font-display text-sm font-semibold text-white transition-colors ${item.accent}`}
                  >
                    {item.title}
                  </h3>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 mt-0.5" />
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  {item.desc}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-300/90 mt-3 group-hover:text-emerald-300 transition-colors">
                  <span>Click for deep explanation</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <DeepExplanationModal
          target={deepTarget}
          onClose={() => setDeepTarget(null)}
          auditResult={null}
          brandName={input.brandName}
          onPopulateAndRun={onPopulateAndRunSample}
        />
      </>
    );
  }

  const subScoreCards: {
    key: SubScoreKey;
    score: number;
    label: string;
    verdict: string;
    glow: 'emerald' | 'cyan' | 'amber';
    barClass: string;
  }[] = [
    {
      key: 'entityClarity',
      ...result.subScores.entityClarity,
      glow: 'emerald',
      barClass: 'from-emerald-400 to-emerald-300',
    },
    {
      key: 'schemaReadiness',
      ...result.subScores.schemaReadiness,
      glow: 'cyan',
      barClass: 'from-cyan-400 to-cyan-300',
    },
    {
      key: 'quotableAuthority',
      ...result.subScores.quotableAuthority,
      glow: 'amber',
      barClass: 'from-amber-400 to-amber-300',
    },
    {
      key: 'competitorEdge',
      ...result.subScores.competitorEdge,
      glow: 'emerald',
      barClass: 'from-emerald-400 to-cyan-300',
    },
  ];

  const totalChecklist = result.checklist.length;
  const completedCount = result.checklist.filter(
    (item) => checkedTasks[item.id]
  ).length;
  const completionPct =
    totalChecklist > 0 ? Math.round((completedCount / totalChecklist) * 100) : 0;

  const getSeverityPresentation = (severity: BlindspotItem['severity']) => {
    if (severity === 'Critical') {
      return {
        icon: Flame,
        textClass: 'text-amber-200',
        containerClass: 'bg-amber-500/15 border-amber-400/35',
      };
    }
    if (severity === 'High') {
      return {
        icon: AlertTriangle,
        textClass: 'text-cyan-200',
        containerClass: 'bg-cyan-500/15 border-cyan-400/35',
      };
    }
    return {
      icon: Info,
      textClass: 'text-emerald-200',
      containerClass: 'bg-emerald-500/15 border-emerald-400/35',
    };
  };

  return (
    <section className="space-y-6">
      {/* Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 glass-surface-subtle rounded-2xl px-4 py-3 no-print">
        <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
          <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="truncate font-medium text-slate-200">
            {input.brandName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{input.goal}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-300" />
            <span>Export Full Audit (.md)</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-cyan-300" />
            <span>Print Executive PDF Report</span>
          </button>
        </div>
      </div>

      {/* Top Hero Bento Row */}
      <div className="space-y-4">
        <CitationScoreGauge
          score={result.overallScore}
          grade={result.grade}
          brandName={input.brandName}
          executiveSummary={result.executiveSummary}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {subScoreCards.map((card) => (
            <TiltGlassCard
              key={card.key}
              glowColor={card.glow}
              maxTilt={8}
              className="p-0"
            >
              <button
                type="button"
                onClick={() =>
                  setDeepTarget({ kind: 'subscore', scoreKey: card.key })
                }
                className="group w-full h-full text-left p-4 sm:p-5 cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 rounded-2xl"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-2.5">
                    <h3 className="font-display text-sm font-semibold text-white group-hover:text-emerald-200 transition-colors">
                      {card.label}
                    </h3>
                    <span className="font-mono text-lg font-semibold text-white tabular-nums">
                      {card.score}
                      <span className="text-xs text-slate-400">/100</span>
                    </span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden mb-3">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${card.barClass} spring-transition`}
                      style={{ width: `${card.score}%` }}
                    />
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {card.verdict}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/[0.07] flex items-center justify-between text-[11px] font-medium text-cyan-300/90 group-hover:text-emerald-300 transition-colors">
                  <span>Deep explanation</span>
                  <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </TiltGlassCard>
          ))}
        </div>
      </div>

      {/* Live Grounding Proof Panel */}
      <LiveGroundingProofPanel
        sources={result.groundingSources || []}
        searchQueries={result.searchQueries || []}
        groundingSummary={result.groundingSummary}
        groundingNotice={result.groundingNotice}
        brandName={input.brandName}
        onOpenVault={onOpenVault}
      />

      {/* 4 Interactive Glass Tabs */}
      <div className="glass-panel rounded-3xl overflow-hidden no-print">
        <div
          role="tablist"
          aria-label="GEO Audit Sections"
          className="flex items-center gap-1.5 p-2 border-b border-white/10 overflow-x-auto bg-white/[0.02]"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer spring-transition ${
                  isActive
                    ? 'bg-white/[0.11] text-white border border-white/20 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    isActive ? 'text-emerald-300' : 'text-slate-400'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6">
          {/* TAB 1: Critical AI Blindspots & Fixes */}
          {activeTab === 'blindspots' && (
            <div key="tab-blindspots" className="space-y-4 tab-panel-enter">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2">
                <div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Critical AI Blindspots &amp; Remediation
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Why ChatGPT, Gemini, and Perplexity skip {input.brandName}—and exact steps to fix retrieval.
                  </p>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {result.blindspots.length} findings identified
                </span>
              </div>

              {result.blindspots.map((item, idx) => {
                const id = item.id || String(idx);
                const isOpen = Boolean(expandedBlindspots[id]);
                const sev = getSeverityPresentation(item.severity);
                const SevIcon = sev.icon;

                return (
                  <div
                    key={id}
                    className="rounded-2xl glass-surface-subtle overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBlindspots((prev) => ({
                          ...prev,
                          [id]: !prev[id],
                        }))
                      }
                      aria-expanded={isOpen}
                      className="w-full text-left p-5 flex items-start justify-between gap-4 hover:bg-white/[0.02] transition-colors cursor-pointer"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-medium ${sev.containerClass} ${sev.textClass}`}
                          >
                            <SevIcon className="w-3 h-3" />
                            <span>{item.severity}</span>
                          </span>
                          <span className="text-slate-400">
                            {item.affectedEngines.join(' · ')}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-emerald-300 font-medium">
                            {item.expectedLift}
                          </span>
                        </div>
                        <h4 className="font-display text-base font-semibold text-white">
                          {idx + 1}. {item.title}
                        </h4>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 mt-1 spring-transition ${
                          isOpen ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="px-5 pb-5 pt-1 border-t border-white/[0.08] space-y-4">
                        <div>
                          <p className="text-xs font-medium text-slate-400 mb-1">
                            Why AI Engines Skip Your Brand
                          </p>
                          <p className="text-sm text-slate-200 leading-relaxed">
                            {item.whySkipped}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs font-medium text-emerald-300 mb-2">
                            Exact Step-by-Step Fixes
                          </p>
                          <ol className="space-y-2">
                            {item.exactFixSteps.map((step, sIdx) => (
                              <li
                                key={sIdx}
                                className="flex items-start gap-3 text-sm text-slate-300 leading-relaxed"
                              >
                                <span className="font-mono text-xs text-cyan-300 tabular-nums mt-0.5 shrink-0">
                                  0{sIdx + 1}.
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: AI-Quotable Rewrites & FAQ Engine */}
          {activeTab === 'rewrites' && (
            <div key="tab-rewrites" className="space-y-6 tab-panel-enter">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  AI-Quotable Rewrites &amp; FAQ Engine
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Fact-dense copy formatted so LLMs extract and cite {input.brandName} verbatim.
                </p>
              </div>

              {/* Hero Headline Rewrite */}
              <div className="rounded-2xl glass-surface-subtle p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-base font-semibold text-white">
                      Hero Headline Rewrite
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {result.rewrites.heroHeadline.whyItWorks}
                    </p>
                  </div>
                  <CopyButton text={result.rewrites.heroHeadline.afterOptimized} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-black/30 border border-white/10 p-4">
                    <span className="block text-xs font-medium text-slate-400 mb-2">
                      Before (Vague Marketing Copy)
                    </span>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      {result.rewrites.heroHeadline.beforeVague}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-500/[0.06] border border-emerald-400/25 p-4">
                    <span className="block text-xs font-medium text-emerald-300 mb-2">
                      After (LLM-Optimized &amp; Entity-Explicit)
                    </span>
                    <p className="text-sm text-white font-medium leading-relaxed">
                      {result.rewrites.heroHeadline.afterOptimized}
                    </p>
                  </div>
                </div>
              </div>

              {/* Authority Bio Rewrite */}
              <div className="rounded-2xl glass-surface-subtle p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-base font-semibold text-white">
                      Quotable Authority Bio
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {result.rewrites.authorityBio.whyItWorks}
                    </p>
                  </div>
                  <CopyButton text={result.rewrites.authorityBio.afterOptimized} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-black/30 border border-white/10 p-4">
                    <span className="block text-xs font-medium text-slate-400 mb-2">
                      Before (Vague)
                    </span>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      {result.rewrites.authorityBio.beforeVague}
                    </p>
                  </div>
                  <div className="rounded-xl bg-cyan-500/[0.06] border border-cyan-400/25 p-4">
                    <span className="block text-xs font-medium text-cyan-300 mb-2">
                      After (LLM-Optimized)
                    </span>
                    <p className="text-sm text-white leading-relaxed">
                      {result.rewrites.authorityBio.afterOptimized}
                    </p>
                  </div>
                </div>
              </div>

              {/* 5 High-Intent Q&A Blocks */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="font-display text-base font-semibold text-white">
                    5 High-Intent AI Answer Extraction FAQs
                  </h4>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {result.rewrites.faqs.length} blocks
                  </span>
                </div>

                {result.rewrites.faqs.map((faq, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl glass-surface-subtle p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <span className="text-xs text-cyan-300 font-medium">
                          Q{idx + 1} · {faq.intentType}
                        </span>
                        <h5 className="font-display text-sm sm:text-base font-semibold text-white">
                          {faq.question}
                        </h5>
                      </div>
                      <CopyButton text={`${faq.question}\n\n${faq.answer}`} />
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: One-Click JSON-LD Schema Generator */}
          {activeTab === 'schema' && (
            <div key="tab-schema" className="space-y-4 tab-panel-enter">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  One-Click JSON-LD Schema Generator
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Paste directly inside your website&apos;s{' '}
                  <code className="text-cyan-300">&lt;head&gt;</code> tag to
                  anchor entity facts and FAQ pairs for LLM crawlers.
                </p>
              </div>
              <JsonLdHighlighter jsonString={result.jsonLdSchema} />
            </div>
          )}

          {/* TAB 4: Live AI Prompt Simulator & 30-Day Authority Checklist */}
          {activeTab === 'simulator' && (
            <div key="tab-simulator" className="space-y-8 tab-panel-enter">
              {/* Prompt Simulator */}
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Live AI Buyer Prompt Simulator
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Copy and test these 5 high-intent buyer queries in ChatGPT,
                    Gemini, or Perplexity to benchmark live brand recall.
                  </p>
                </div>

                <div className="space-y-3">
                  {result.promptSimulations.map((sim, idx) => {
                    const likelihoodTone =
                      sim.citationLikelihood === 'High'
                        ? 'text-emerald-300'
                        : sim.citationLikelihood === 'Moderate'
                          ? 'text-cyan-300'
                          : 'text-amber-300';
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl glass-surface-subtle p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                              <span>{sim.targetPlatform}</span>
                              <span aria-hidden="true">·</span>
                              <span>{sim.buyerIntent}</span>
                              <span aria-hidden="true">·</span>
                              <span className={`font-medium ${likelihoodTone}`}>
                                {sim.citationLikelihood} Citation Likelihood
                              </span>
                            </div>
                            <p className="font-display text-sm sm:text-base font-medium text-white flex items-start gap-2 pt-1">
                              <MessageSquareText className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                              <span>&ldquo;{sim.prompt}&rdquo;</span>
                            </p>
                          </div>
                          <CopyButton text={sim.prompt} label="Copy Prompt" />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-white/[0.07] text-xs leading-relaxed">
                          <div>
                            <span className="block font-medium text-slate-400 mb-1">
                              Predicted AI Response Behavior
                            </span>
                            <p className="text-slate-300">
                              {sim.predictedBehavior}
                            </p>
                          </div>
                          <div>
                            <span className="block font-medium text-emerald-300 mb-1">
                              Winning Authority Move
                            </span>
                            <p className="text-slate-200">{sim.winningMove}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 30-Day Authority Checklist */}
              <div className="space-y-4 pt-6 border-t border-white/10">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">
                      30-Day AI Authority Execution Checklist
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Click milestones as you ship them. Progress saves
                      automatically in your browser.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
                      {completedCount} / {totalChecklist} completed ·{' '}
                      {completionPct}%
                    </span>
                  </div>
                </div>

                {/* Live Completion Progress Bar */}
                <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-amber-300 spring-transition"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>

                <div className="space-y-2.5">
                  {result.checklist.map((item) => {
                    const done = Boolean(checkedTasks[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleChecklistTask(item.id)}
                        className={`w-full text-left rounded-2xl p-4 flex items-start gap-3.5 transition-all cursor-pointer spring-transition border ${
                          done
                            ? 'bg-emerald-500/[0.07] border-emerald-400/30'
                            : 'bg-white/[0.025] hover:bg-white/[0.05] border-white/10'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1">
                            <span className="font-medium text-cyan-300">
                              {item.week}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.dayWindow}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.impactArea}</span>
                          </div>
                          <p
                            className={`text-sm leading-relaxed ${
                              done
                                ? 'text-slate-400 line-through'
                                : 'text-slate-100'
                            }`}
                          >
                            {item.task}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Print-Only Comprehensive Executive Report */}
      <div className="hidden print-only space-y-6 pt-4">
        <div className="border-b border-slate-300 pb-4">
          <h2 className="text-xl font-bold text-slate-900">
            Live Web Grounding Sources ({result.groundingSources?.length || 0})
          </h2>
          {result.groundingSummary && (
            <p className="text-xs text-slate-700 mt-1">{result.groundingSummary}</p>
          )}
          {result.groundingSources?.length ? (
            <ul className="list-disc pl-5 mt-2 text-xs text-slate-800 space-y-1">
              {result.groundingSources.map((s, idx) => (
                <li key={idx}>
                  {s.title} — {s.url}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-red-700 font-semibold mt-2">
              0 live web citations found during search grounding.
            </p>
          )}
        </div>

        <div className="border-b border-slate-300 pb-4">
          <h2 className="text-xl font-bold text-slate-900">
            1. Critical AI Blindspots &amp; Fixes
          </h2>
          <div className="mt-3 space-y-3">
            {result.blindspots.map((b, i) => (
              <div key={b.id || i} className="border border-slate-300 rounded-lg p-3">
                <p className="font-semibold text-slate-900">
                  {i + 1}. {b.title} ({b.severity}) — {b.expectedLift}
                </p>
                <p className="text-xs text-slate-700 mt-1">{b.whySkipped}</p>
                <ul className="list-disc pl-5 mt-2 text-xs text-slate-800 space-y-1">
                  {b.exactFixSteps.map((s, j) => (
                    <li key={j}>{s}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="border-b border-slate-300 pb-4">
          <h2 className="text-xl font-bold text-slate-900">
            2. AI-Quotable Rewrites &amp; FAQs
          </h2>
          <p className="text-xs text-slate-700 mt-2">
            <strong>Optimized Hero:</strong> {result.rewrites.heroHeadline.afterOptimized}
          </p>
          <p className="text-xs text-slate-700 mt-2">
            <strong>Optimized Bio:</strong> {result.rewrites.authorityBio.afterOptimized}
          </p>
          <div className="mt-3 space-y-2">
            {result.rewrites.faqs.map((f, i) => (
              <div key={i} className="text-xs text-slate-800">
                <p className="font-semibold">Q{i + 1}: {f.question}</p>
                <p>{f.answer}</p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold text-slate-900">
            3. Buyer Prompts &amp; 30-Day Checklist
          </h2>
          <ul className="list-disc pl-5 mt-2 text-xs text-slate-800 space-y-1">
            {result.promptSimulations.map((p, i) => (
              <li key={i}>
                <strong>{p.prompt}</strong> ({p.citationLikelihood}) — {p.winningMove}
              </li>
            ))}
          </ul>
          <ul className="list-disc pl-5 mt-3 text-xs text-slate-800 space-y-1">
            {result.checklist.map((c) => (
              <li key={c.id}>
                [{checkedTasks[c.id] ? 'x' : ' '}] {c.week} ({c.dayWindow}): {c.task}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <DeepExplanationModal
        target={deepTarget}
        onClose={() => setDeepTarget(null)}
        auditResult={result}
        brandName={input.brandName}
        onJumpToTab={(tab) => setActiveTab(tab)}
      />
    </section>
  );
};
