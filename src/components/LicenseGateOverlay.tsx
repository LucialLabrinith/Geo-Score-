import React, { useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';

interface LicenseGateOverlayProps {
  onUnlock: (licenseKey: string) => void;
}

export const LicenseGateOverlay: React.FC<LicenseGateOverlayProps> = ({
  onUnlock,
}) => {
  const [licenseKey, setLicenseKey] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = licenseKey.trim();
    if (cleaned.length < 8) {
      setError('Enter a valid Gumroad or Polar license key (minimum 8 characters).');
      return;
    }
    setError('');
    onUnlock(cleaned);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 dark:bg-[#060913]/90 backdrop-blur-2xl">
      <div className="w-full max-w-md rounded-3xl glass-panel p-7 sm:p-8 tab-panel-enter">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 dark:border-amber-400/35 flex items-center justify-center text-amber-700 dark:text-amber-300 mb-5">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Unlock GEO Score Pro
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
          Enter your Gumroad or Polar studio license key to activate unlimited
          AI Search Visibility &amp; Citation audits.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="license-key-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2"
            >
              License Key
            </label>
            <input
              id="license-key-input"
              type="text"
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
              placeholder="GSP-XXXX-XXXX-XXXX"
              className="w-full rounded-xl bg-white/90 dark:bg-[#04070f]/90 border border-slate-900/15 dark:border-white/15 px-4 py-3 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60 dark:focus:border-amber-400/60 focus:ring-2 focus:ring-amber-400/20"
            />
            {error && (
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-2">
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-300 via-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Activate Studio License</span>
          </button>
        </form>
      </div>
    </div>
  );
};
