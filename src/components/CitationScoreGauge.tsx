import React, { useEffect, useState } from 'react';
import { TiltGlassCard } from './TiltGlassCard';

interface CitationScoreGaugeProps {
  score: number;
  grade: string;
  brandName: string;
  executiveSummary: string;
}

export const CitationScoreGauge: React.FC<CitationScoreGaugeProps> = ({
  score,
  grade,
  brandName,
  executiveSummary,
}) => {
  const [animatedScore, setAnimatedScore] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const duration = 900;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease out
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(eased * score));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [score]);

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (animatedScore / 100) * circumference;

  const tone =
    score >= 75
      ? {
          stroke: '#10B981',
          glow: 'rgba(16, 185, 129, 0.35)',
          label: 'Strong Citation Readiness',
          textClass: 'text-emerald-300',
        }
      : score >= 50
        ? {
            stroke: '#06B6D4',
            glow: 'rgba(6, 182, 212, 0.32)',
            label: 'Emerging AI Visibility',
            textClass: 'text-cyan-300',
          }
        : {
            stroke: '#F59E0B',
            glow: 'rgba(245, 158, 11, 0.32)',
            label: 'High Citation Upside',
            textClass: 'text-amber-300',
          };

  return (
    <TiltGlassCard
      glowColor={score >= 75 ? 'emerald' : score >= 50 ? 'cyan' : 'amber'}
      maxTilt={5}
      className="p-6"
    >
      <div className="flex flex-col sm:flex-row items-center gap-6">
        {/* 3D Animated Circular SVG Gauge */}
        <div className="relative shrink-0 flex items-center justify-center w-40 h-40">
          <svg
            viewBox="0 0 160 160"
            className="w-40 h-40 -rotate-90"
            aria-label={`Overall AI Citation Score ${score} out of 100`}
          >
            <defs>
              <linearGradient id="geoGaugeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="55%" stopColor="#06B6D4" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            {/* Outer subtle tick track */}
            <circle
              cx="80"
              cy="80"
              r={radius + 10}
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
              strokeDasharray="2 6"
            />
            {/* Base track */}
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="11"
            />
            {/* Progress arc */}
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke="url(#geoGaugeGradient)"
              strokeWidth="11"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeOffset}
              style={{
                filter: `drop-shadow(0 0 10px ${tone.glow})`,
                transition: 'stroke-dashoffset 140ms linear',
              }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-medium text-slate-400">
              GEO Score
            </span>
            <span className="font-display text-4xl font-bold text-white tabular-nums leading-none mt-1">
              {animatedScore}
            </span>
            <span className={`text-xs font-semibold mt-1.5 ${tone.textClass}`}>
              Grade {grade}
            </span>
          </div>
        </div>

        {/* Executive Diagnosis */}
        <div className="flex-1 min-w-0 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-400 mb-2">
            <span className="font-medium text-slate-200">{brandName}</span>
            <span aria-hidden="true">·</span>
            <span className={tone.textClass}>{tone.label}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight mb-2.5 text-balance">
            Overall AI Citation Readiness
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {executiveSummary}
          </p>
        </div>
      </div>
    </TiltGlassCard>
  );
};
