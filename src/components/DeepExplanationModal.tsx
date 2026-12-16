import React, { useEffect } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Compass,
  FileText,
  Layers,
  Sparkles,
  TerminalSquare,
  X,
} from 'lucide-react';
import type { GeoAuditResult } from '../types/geo';

export type WelcomeFeatureId = 'matrix' | 'rewrites' | 'schema' | 'sprint';
export type SubScoreKey =
  | 'entityClarity'
  | 'schemaReadiness'
  | 'quotableAuthority'
  | 'competitorEdge';

export type DeepExplanationTarget =
  | { kind: 'welcome'; featureId: WelcomeFeatureId }
  | { kind: 'subscore'; scoreKey: SubScoreKey }
  | null;

interface DeepExplanationModalProps {
  target: DeepExplanationTarget;
  onClose: () => void;
  auditResult: GeoAuditResult | null;
  brandName: string;
  onPopulateAndRun?: () => void;
  onJumpToTab?: (tab: 'blindspots' | 'rewrites' | 'schema' | 'simulator') => void;
}

interface WelcomeFeatureSpec {
  kicker: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  whyAiCares: string;
  deepBreakdown: { heading: string; detail: string }[];
  exampleLabel: string;
  exampleBefore?: string;
  exampleAfter: string;
  deliverables: string[];
}

const WELCOME_SPECS: Record<WelcomeFeatureId, WelcomeFeatureSpec> = {
  matrix: {
    kicker: '01 · Multi-Dimensional Diagnostics',
    title: 'Citation Score & 4-Pillar Matrix',
    subtitle:
      'A weighted 0–100 benchmark measuring whether ChatGPT, Gemini, and Perplexity can retrieve, verify, and confidently cite your brand.',
    icon: Compass,
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    whyAiCares:
      'Unlike classic search engines that return 10 blue links, generative answer engines synthesize a single recommendation. If your brand entity is ambiguous, lacks structured facts, or trails competitors in third-party corroboration, LLMs omit your brand completely to avoid hallucinating.',
    deepBreakdown: [
      {
        heading: 'Entity Clarity (Disambiguation)',
        detail:
          'Checks whether your brand name, domain, category, and geographic footprint map cleanly to a single verifiable entity without colliding with unrelated companies.',
      },
      {
        heading: 'Schema Readiness (Machine Parsing)',
        detail:
          'Measures how thoroughly your HTML exposes Organization, LocalBusiness, Product, and FAQPage JSON-LD signals that retrieval pipelines ingest verbatim.',
      },
      {
        heading: 'Quotable Authority (Fact Density)',
        detail:
          'Evaluates whether your copy contains crisp, self-contained claims, pricing/scope clarity, and verifiable credentials that models can quote directly.',
      },
      {
        heading: 'Competitor Edge (Category Share)',
        detail:
          'Compares your citation footprint against your top 2 category rivals across live search mentions, comparison guides, and directory authority.',
      },
    ],
    exampleLabel: 'Diagnostic Output Example',
    exampleBefore:
      'Traditional SEO score: "Title tag is 54 characters, 2 backlinks gained." (Does not explain why ChatGPT skips you.)',
    exampleAfter:
      'GEO Matrix: "Entity Clarity 48/100 — ChatGPT confuses your studio with a national chain because your homepage omits city-level credentials and sameAs links."',
    deliverables: [
      'Overall 0–100 AI Citation Score + Letter Grade',
      '4 interactive sub-score cards with specific verdicts',
      'Live web citation verification via Google Search Grounding',
      'Severity-ranked blindspots with step-by-step remediation',
    ],
  },
  rewrites: {
    kicker: '02 · Answer-Extraction Copywriting',
    title: 'LLM-Optimized Copy & FAQ Engine',
    subtitle:
      'Transforms vague marketing slogans into entity-explicit, fact-dense headlines, authority bios, and 5 Q&A blocks engineered for AI quotation.',
    icon: FileText,
    accentClass: 'text-cyan-700 dark:text-cyan-300',
    whyAiCares:
      'Retrieval-Augmented Generation (RAG) models chunk web pages into short passages and score them for direct answer relevance. Clever or abstract taglines ("Elevate Your Smile Today") carry zero entity signal, whereas explicit statements naming who you serve, where you operate, and what outcomes you deliver get extracted verbatim.',
    deepBreakdown: [
      {
        heading: 'Hero Headline Transformation',
        detail:
          'Replaces ambiguous brand poetry with a concrete positioning statement linking Brand Name + Core Specialty + Target Buyer/Geography.',
      },
      {
        heading: 'Quotable Authority Bio',
        detail:
          'Produces a 2–3 sentence canonical summary paragraph built for "About" sections, press kits, and AI knowledge panels.',
      },
      {
        heading: '5 High-Intent Extraction FAQs',
        detail:
          'Targets the exact pre-purchase questions buyers ask AI assistants (pricing, turnaround, differentiators, suitability, regional coverage).',
      },
      {
        heading: 'Self-Contained Answer Architecture',
        detail:
          'Every FAQ answer repeats the brand and core context cleanly so even a single extracted snippet remains accurate out of context.',
      },
    ],
    exampleLabel: 'Before vs. After Headline Rewrite',
    exampleBefore:
      'Before: "Modern care designed around your lifestyle." (Zero category, zero geography, zero differentiator.)',
    exampleAfter:
      'After: "Vespera Dental Studio delivers same-day porcelain veneers and 3D-guided zygomatic implants in Austin, Texas."',
    deliverables: [
      'Side-by-side Before vs. After Hero Headline with rationale',
      'Side-by-side Before vs. After Authority Bio',
      '5 high-intent Q&A blocks tailored to buyer queries',
      '1-click Copy buttons with instant confirmation toast',
    ],
  },
  schema: {
    kicker: '03 · Structured Knowledge Graph',
    title: 'Ready-to-Paste JSON-LD Graph',
    subtitle:
      'Generates valid, syntax-highlighted Schema.org markup combining your Organization or LocalBusiness entity with a synchronized FAQPage graph.',
    icon: Code2,
    accentClass: 'text-amber-700 dark:text-amber-300',
    whyAiCares:
      'JSON-LD inside your page <head> acts as a machine-readable contract for search crawlers and LLM grounding pipelines. Instead of guessing your service area, primary offering, or FAQ answers from messy DOM markup, AI systems read your @graph directly with high confidence.',
    deepBreakdown: [
      {
        heading: 'Goal-Aware Entity Typing',
        detail:
          'Automatically selects LocalBusiness for regional dominance, Organization for global B2B SaaS, or Store for e-commerce product citations.',
      },
      {
        heading: 'Linked @graph Architecture',
        detail:
          'Connects your primary business entity (@id) and your 5 generated FAQPage Question/Answer nodes in a single unified JSON-LD block.',
      },
      {
        heading: 'Semantic Property Mapping',
        detail:
          'Populates areaServed, knowsAbout, description, and canonical URL properties tailored directly to your input console.',
      },
      {
        heading: 'Zero-Syntax-Error Validation',
        detail:
          'Every generated schema block is parsed, validated, and pretty-printed with line numbers before rendering.',
      },
    ],
    exampleLabel: 'Generated <script> Structure',
    exampleAfter:
      '{\n  "@context": "https://schema.org",\n  "@graph": [\n    { "@type": "LocalBusiness", "name": "...", "areaServed": "..." },\n    { "@type": "FAQPage", "mainEntity": [ ...5 Question/Answer nodes ] }\n  ]\n}',
    deliverables: [
      'Syntax-highlighted JSON-LD code viewer with line numbers',
      'Entity + FAQPage @graph tailored to your brand',
      '1-click "Copy Ready-to-Paste <script>" wrapper',
      'Included automatically in Markdown exports',
    ],
  },
  sprint: {
    kicker: '04 · Verification & Execution Roadmap',
    title: 'Buyer Prompts & 30-Day Sprint',
    subtitle:
      'Simulates 5 real commercial buyer prompts across ChatGPT, Gemini, and Perplexity alongside an interactive 30-day authority execution checklist.',
    icon: TerminalSquare,
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    whyAiCares:
      'Audits only create ROI when translated into verifiable prompt tests and shipping milestones. By testing the exact natural-language queries your buyers type into AI assistants—and systematically closing citation gaps over 4 weeks—you build compounding visibility that competitors cannot easily displace.',
    deepBreakdown: [
      {
        heading: '5 Commercial Buyer Prompt Simulations',
        detail:
          'Generates realistic "best of", comparison, pricing, and problem-solving prompts matched to your niche, region, and rivals.',
      },
      {
        heading: 'Citation Likelihood & Behavior Forecast',
        detail:
          'Explains why AI engines currently lean toward competitors and specifies the exact content or PR move required to win each prompt.',
      },
      {
        heading: 'Week-by-Week 30-Day Authority Plan',
        detail:
          'Breaks remediation into 8–10 concrete tasks across Entity Foundation, On-Page Quotability, Third-Party Citations, and Prompt Re-Testing.',
      },
      {
        heading: 'Persistent Browser Progress Tracker',
        detail:
          'Check off tasks as your team ships them—progress saves per brand in localStorage and updates your live completion percentage.',
      },
    ],
    exampleLabel: 'Simulated Buyer Prompt Example',
    exampleAfter:
      '"Who offers reliable same-day porcelain veneers in Austin, TX without multiple lab visits?" → Predicted: Low Citation Likelihood until 3D workflow specs & FAQ schema are indexed.',
    deliverables: [
      '5 copyable buyer test prompts for ChatGPT, Gemini & Perplexity',
      'Predicted AI behavior + winning move per prompt',
      'Interactive 8–10 milestone 30-day authority checklist',
      'Full Markdown (.md) and Executive Print PDF export',
    ],
  },
};

const SUBSCORE_SPECS: Record<
  SubScoreKey,
  {
    title: string;
    targetTab: 'blindspots' | 'rewrites' | 'schema' | 'simulator';
    tabLabel: string;
    howMeasured: string;
    howToImprove: string[];
  }
> = {
  entityClarity: {
    title: 'Entity Clarity',
    targetTab: 'blindspots',
    tabLabel: 'View Blindspots & Fixes',
    howMeasured:
      'Evaluates how cleanly AI retrieval models disambiguate your brand name, official URL, core offering, and geographic or category footprint across public web signals.',
    howToImprove: [
      'Use an explicit entity-first Hero Headline naming your brand, specialty, and target region or buyer.',
      'Ensure consistent brand naming, address/region, and category descriptions across your site and external profiles.',
      'Link authoritative social, directory, and press profiles using schema sameAs references.',
    ],
  },
  schemaReadiness: {
    title: 'Schema Readiness',
    targetTab: 'schema',
    tabLabel: 'Open JSON-LD Schema Generator',
    howMeasured:
      'Measures the presence and completeness of structured JSON-LD (@graph) markup enabling search engines and LLM crawlers to parse entity facts and FAQs without guesswork.',
    howToImprove: [
      'Deploy the generated Organization/LocalBusiness + FAQPage JSON-LD block in your site <head>.',
      'Populate knowsAbout, areaServed, and canonical @id anchors to connect pages in your knowledge graph.',
      'Validate structured data after deployment with Google Rich Results Test.',
    ],
  },
  quotableAuthority: {
    title: 'Quotable Authority',
    targetTab: 'rewrites',
    tabLabel: 'Open Quotable Rewrites & FAQ',
    howMeasured:
      'Assesses whether your public copy provides crisp, verifiable, fact-dense statements and structured Q&A answers that LLMs can extract and cite verbatim.',
    howToImprove: [
      'Replace abstract marketing taglines with specific capability, outcome, and credential statements.',
      'Publish the 5 high-intent FAQ blocks directly on key landing and service pages.',
      'Add original benchmarks, transparent pricing ranges, or case study metrics AI engines love to cite.',
    ],
  },
  competitorEdge: {
    title: 'Competitor Edge',
    targetTab: 'simulator',
    tabLabel: 'Open Prompt Simulator & 30-Day Plan',
    howMeasured:
      'Benchmarks your AI search share of voice against your top competitors across commercial "best of" queries, third-party listicles, and comparison prompts.',
    howToImprove: [
      'Run the 5 buyer prompts in ChatGPT, Gemini, and Perplexity to see which rival domains are cited today.',
      'Publish transparent comparison and buyer-guide pages addressing how you differ from named alternatives.',
      'Earn mentions on authoritative industry directories, trade publications, and review platforms.',
    ],
  },
};

export const DeepExplanationModal: React.FC<DeepExplanationModalProps> = ({
  target,
  onClose,
  auditResult,
  brandName,
  onPopulateAndRun,
  onJumpToTab,
}) => {
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  if (target.kind === 'welcome') {
    const spec = WELCOME_SPECS[target.featureId];
    const Icon = spec.icon;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="deep-modal-title"
        onClick={onClose}
      >
        <div
          className="w-full max-w-3xl rounded-3xl glass-panel p-6 sm:p-8 tab-panel-enter max-h-[90vh] overflow-y-auto space-y-6"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <div className={`flex items-center gap-2 text-xs font-medium ${spec.accentClass}`}>
                <Icon className="w-4 h-4" />
                <span>{spec.kicker}</span>
              </div>
              <h2
                id="deep-modal-title"
                className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight"
              >
                {spec.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {spec.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close explanation"
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Why AI Search Engines Care */}
          <div className="rounded-2xl glass-surface-subtle p-5 space-y-2">
            <h3 className="font-display text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              Why AI Answer Engines Require This
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {spec.whyAiCares}
            </p>
          </div>

          {/* 4-Part Deep Breakdown */}
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
              How It Works Inside GEO Score Pro
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {spec.deepBreakdown.map((block) => (
                <div
                  key={block.heading}
                  className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/10 p-4 space-y-1.5"
                >
                  <h4 className="font-display text-sm font-semibold text-cyan-700 dark:text-cyan-200">
                    {block.heading}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {block.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Example Anatomy */}
          <div className="rounded-2xl bg-[#0a101f] border border-slate-900/15 dark:border-white/12 p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-amber-300">
              {spec.exampleLabel}
            </h3>
            {spec.exampleBefore && (
              <p className="text-xs text-slate-300 leading-relaxed">
                {spec.exampleBefore}
              </p>
            )}
            <pre className="font-mono text-xs text-emerald-200 whitespace-pre-wrap leading-relaxed">
              {spec.exampleAfter}
            </pre>
          </div>

          {/* Deliverables */}
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-2.5">
              Included In Every Audit
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {spec.deliverables.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            {onPopulateAndRun ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPopulateAndRun();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Populate Sample Brand &amp; Run Audit</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] border border-slate-900/12 dark:border-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Sub-Score Deep Dive Mode
  if (!auditResult) return null;
  const subScore = auditResult.subScores[target.scoreKey];
  const subSpec = SUBSCORE_SPECS[target.scoreKey];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subscore-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl glass-panel p-6 sm:p-8 tab-panel-enter max-h-[90vh] overflow-y-auto space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-cyan-700 dark:text-cyan-300">
              <Layers className="w-4 h-4" />
              <span>{brandName} · Pillar Deep Dive</span>
            </div>
            <h2
              id="subscore-modal-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight"
            >
              {subSpec.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pillar deep dive"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Score Banner */}
        <div className="rounded-2xl glass-surface-subtle p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Measured Pillar Score
            </span>
            <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {subScore.score}
              <span className="text-sm text-slate-500 dark:text-slate-400">/100</span>
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-amber-400"
              style={{ width: `${subScore.score}%` }}
            />
          </div>
          <p className="text-sm text-slate-800 dark:text-white leading-relaxed pt-1">
            {subScore.verdict}
          </p>
        </div>

        {/* How Measured */}
        <div className="space-y-2">
          <h3 className="font-display text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            What This Pillar Evaluates
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {subSpec.howMeasured}
          </p>
        </div>

        {/* Actionable Ways to Lift Score */}
        <div className="space-y-2.5">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            High-Leverage Actions to Raise {subSpec.title}
          </h3>
          <ul className="space-y-2">
            {subSpec.howToImprove.map((tip) => (
              <li
                key={tip}
                className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          {onJumpToTab ? (
            <button
              type="button"
              onClick={() => {
                onJumpToTab(subSpec.targetTab);
                onClose();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
            >
              <span>{subSpec.tabLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] border border-slate-900/12 dark:border-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
