import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, ExternalLink, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';

interface ApiKeyVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentKey: string;
  onSaveKey: (key: string) => void;
  serverKeyAvailable: boolean;
}

export const ApiKeyVaultModal: React.FC<ApiKeyVaultModalProps> = ({
  isOpen,
  onClose,
  currentKey,
  onSaveKey,
  serverKeyAvailable,
}) => {
  const [draft, setDraft] = useState(currentKey);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(currentKey);
    }
  }, [isOpen, currentKey]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKey(draft.trim());
    onClose();
  };

  const handleClear = () => {
    setDraft('');
    onSaveKey('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl glass-panel p-6 sm:p-7 tab-panel-enter">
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
                API Key Vault
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Zero-server BYOK storage · Saved locally in your browser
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
              Your Gemini API key is stored exclusively in browser{' '}
              <code className="text-cyan-700 dark:text-cyan-300">localStorage</code>{' '}
              and runs real-time Google Search-grounded audits directly from
              your browser.
            </p>
          </div>
          {serverKeyAvailable && !currentKey && (
            <p className="text-emerald-700 dark:text-emerald-300/90 pl-6">
              Server environment key is also active for instant workspace trials
              if you leave this field empty.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
                onChange={(e) => setDraft(e.target.value)}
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

          <div className="flex items-center justify-between gap-4 pt-1">
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:underline underline-offset-4 whitespace-nowrap"
            >
              <span>Get a free Gemini key in Google AI Studio</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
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
                className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-500/20"
              >
                Save to Vault
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
