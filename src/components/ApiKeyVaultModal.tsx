import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  type ApiKeyVerificationResult,
  sanitizeApiKey,
  verifyGeminiApiKey,
} from '../services/auditService';
import type { ApiSettings } from '../types/geo';

interface ApiKeyVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentKey: string;
  onSaveKey: (key: string) => void;
  serverKeyAvailable: boolean;
  apiSettings: ApiSettings;
  onChangeApiSettings: (next: ApiSettings) => void;
}

export const ApiKeyVaultModal: React.FC<ApiKeyVaultModalProps> = ({
  isOpen,
  onClose,
  currentKey,
  onSaveKey,
  serverKeyAvailable,
  apiSettings,
  onChangeApiSettings,
}) => {
  const [draft, setDraft] = useState(currentKey);
  const [revealed, setRevealed] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verification, setVerification] =
    useState<ApiKeyVerificationResult | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(currentKey);
      setVerification(null);
    }
  }, [isOpen, currentKey]);

  if (!isOpen) return null;

  const handleVerify = async () => {
    const cleaned = sanitizeApiKey(draft);
    setDraft(cleaned);
    setIsVerifying(true);
    setVerification(null);
    try {
      const result = await verifyGeminiApiKey(cleaned, apiSettings);
      setVerification(result);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeApiKey(draft);
    setDraft(cleaned);

    if (!cleaned) {
      onSaveKey('');
      onClose();
      return;
    }

    if (cleaned.length < 20) {
      setVerification({
        status: 'invalid-key',
        headline: 'Key format looks incomplete',
        detail:
          'Paste your full Gemini API key starting with AIza... from Google AI Studio.',
      });
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyGeminiApiKey(cleaned, apiSettings);
      setVerification(result);
      if (result.status === 'invalid-key') {
        return;
      }
      onSaveKey(cleaned);
      onClose();
    } finally {
      setIsVerifying(false);
    }
  };

  const handleClear = () => {
    setDraft('');
    setVerification(null);
    onSaveKey('');
  };

  const isSuccess =
    verification?.status === 'valid-grounded' ||
    verification?.status === 'valid-direct';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl glass-panel p-6 sm:p-7 tab-panel-enter max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="vault-modal-title"
                className="font-display text-xl font-semibold text-slate-900 dark:text-white"
              >
                API Key Vault &amp; Model Settings
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Zero-server BYOK storage · Free-tier compatible defaults
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API Key Vault"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/10 p-4 mb-5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed space-y-2">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0 mt-0.5" />
            <p>
              Saved in browser{' '}
              <code className="text-cyan-700 dark:text-cyan-300">localStorage</code>.
              Defaults to <code className="text-emerald-700 dark:text-emerald-300">gemini-2.5-flash</code>{' '}
              (with automatic <code className="text-emerald-700 dark:text-emerald-300">gemini-2.5-flash-lite</code>{' '}
              fallback) and cleanly bypasses Search Grounding if your free-tier key hits a 429/400 limit.
            </p>
          </div>
          {serverKeyAvailable && !currentKey && (
            <p className="text-emerald-700 dark:text-emerald-300/90 pl-6">
              Server workspace key is also active—leave this empty to use the shared workspace key.
            </p>
          )}
        </div>

        {/* Model & Grounding Settings */}
        <div className="space-y-3 mb-5">
          <div className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/10 p-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
                <span>Live Web Search</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Attempts Google Search Grounding first and automatically falls back to Free-Tier Mode on 429/400.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={apiSettings.liveWebSearch}
              aria-label="Toggle Live Web Search"
              onClick={() => {
                onChangeApiSettings({
                  ...apiSettings,
                  liveWebSearch: !apiSettings.liveWebSearch,
                });
                setVerification(null);
              }}
              className={`relative inline-flex items-center h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                apiSettings.liveWebSearch
                  ? 'bg-emerald-500 border-emerald-400'
                  : 'bg-slate-300 dark:bg-white/15 border-slate-400/50 dark:border-white/15'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  apiSettings.liveWebSearch ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <div className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/10 p-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                <span>Pro / Paid API Key Mode</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Uses <code className="font-mono">gemini-2.5-pro</code> instead of Free-tier <code className="font-mono">gemini-2.5-flash</code>. Requires Tier 1 billing.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={apiSettings.proPaidMode}
              aria-label="Toggle Pro / Paid API Key Mode"
              onClick={() => {
                onChangeApiSettings({
                  ...apiSettings,
                  proPaidMode: !apiSettings.proPaidMode,
                });
                setVerification(null);
              }}
              className={`relative inline-flex items-center h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                apiSettings.proPaidMode
                  ? 'bg-amber-500 border-amber-400'
                  : 'bg-slate-300 dark:bg-white/15 border-slate-400/50 dark:border-white/15'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  apiSettings.proPaidMode ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="gemini-byok-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2"
            >
              Gemini API Key
            </label>
            <div className="relative">
              <input
                id="gemini-byok-input"
                type={revealed ? 'text' : 'password'}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (verification) setVerification(null);
                }}
                placeholder="AIzaSy..."
                autoComplete="off"
                className="w-full rounded-xl bg-white/95 dark:bg-[#04070f]/90 border border-slate-900/15 dark:border-white/15 px-4 py-3 pr-11 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                aria-label={revealed ? 'Hide API key' : 'Show API key'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                {revealed ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {verification && (
            <div
              className={`rounded-2xl p-3.5 border text-xs leading-relaxed flex items-start gap-2.5 ${
                isSuccess
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-900 dark:text-emerald-100'
                  : 'bg-amber-500/12 border-amber-500/40 text-amber-950 dark:text-amber-100'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <p className="font-semibold">{verification.headline}</p>
                <p className="opacity-90">{verification.detail}</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:underline underline-offset-4 whitespace-nowrap"
            >
              <span>Get a free Gemini key in Google AI Studio</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={() => void handleVerify()}
              disabled={isVerifying || !draft.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-cyan-800 dark:text-cyan-200 bg-cyan-500/12 hover:bg-cyan-500/20 border border-cyan-500/30 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Testing Key...</span>
                </>
              ) : (
                <span>Test Key</span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-900/10 dark:border-white/10">
            {currentKey ? (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-500/12 border border-amber-500/30 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Saved Key</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isVerifying}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-500/20 disabled:opacity-60"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Validating...</span>
                  </>
                ) : (
                  <span>Save to Vault</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
