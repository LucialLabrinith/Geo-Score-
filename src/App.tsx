import { useEffect, useState } from 'react';
import { HelpCircle, KeyRound, Sparkles } from 'lucide-react';
import { ApiKeyVaultModal } from './components/ApiKeyVaultModal';
import { CommandCenter } from './components/CommandCenter';
import { HowItWorksModal } from './components/HowItWorksModal';
import { InputConsole } from './components/InputConsole';
import { LicenseGateOverlay } from './components/LicenseGateOverlay';
import { DEMO_PROFILES } from './lib/demoData';
import {
  LICENSE_STORAGE_KEY,
  getStoredApiKey,
  runDeepGeoAudit,
  saveStoredApiKey,
} from './services/auditService';
import type { AuditInput, GeoAuditResult } from './types/geo';

// Optional License Gate Toggle (ready for Gumroad / Polar monetization)
const REQUIRE_LICENSE = false;

const EMPTY_INPUT: AuditInput = {
  brandName: '',
  websiteUrl: '',
  industry: '',
  targetRegion: '',
  primaryOffer: '',
  competitorOne: '',
  competitorTwo: '',
  goal: 'Local Dominance',
};

export default function App() {
  const [input, setInput] = useState<AuditInput>(EMPTY_INPUT);
  const [demoIndex, setDemoIndex] = useState(0);
  const [auditResult, setAuditResult] = useState<GeoAuditResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [byokKey, setByokKey] = useState<string>(() => getStoredApiKey());
  const [serverKeyAvailable, setServerKeyAvailable] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);

  const [licenseUnlocked, setLicenseUnlocked] = useState<boolean>(() => {
    if (!REQUIRE_LICENSE) return true;
    try {
      return Boolean(localStorage.getItem(LICENSE_STORAGE_KEY));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.serverKeyConfigured) {
          setServerKeyAvailable(true);
        }
      })
      .catch(() => {
        // Static zero-server deployment; BYOK mode handles all requests directly
      });
  }, []);

  const [statusToast, setStatusToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleDemoFill = () => {
    const profile = DEMO_PROFILES[demoIndex % DEMO_PROFILES.length];
    setInput(profile);
    setDemoIndex((prev) => (prev + 1) % DEMO_PROFILES.length);
    setErrorMessage(null);
    showToast(`Loaded sample brand: ${profile.brandName}`);
  };

  const handleSaveApiKey = (nextKey: string) => {
    saveStoredApiKey(nextKey);
    setByokKey(nextKey);
    setErrorMessage(null);
  };

  const handleUnlockLicense = (licenseKey: string) => {
    try {
      localStorage.setItem(LICENSE_STORAGE_KEY, licenseKey);
    } catch {
      // Ignore storage error
    }
    setLicenseUnlocked(true);
  };

  const handleRunAudit = async (overrideInput?: AuditInput) => {
    const targetInput = overrideInput ?? input;
    setErrorMessage(null);

    if (!byokKey && !serverKeyAvailable) {
      setErrorMessage(
        'Save your free Gemini API key in the API Key Vault to run a live AI Citation Audit.'
      );
      setIsVaultOpen(true);
      return;
    }

    setIsLoading(true);
    try {
      const result = await runDeepGeoAudit(targetInput);
      setAuditResult(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to complete the AI citation audit. Please check your API key and retry.';
      setErrorMessage(message);
      const code = (err as { code?: string })?.code;
      if (code === 'MISSING_API_KEY') {
        setIsVaultOpen(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handlePopulateAndRunSample = () => {
    const profile = DEMO_PROFILES[demoIndex % DEMO_PROFILES.length];
    setInput(profile);
    setDemoIndex((prev) => (prev + 1) % DEMO_PROFILES.length);
    void handleRunAudit(profile);
  };

  return (
    <div className="relative min-h-screen bg-[#060913] text-slate-100 overflow-x-hidden">
      {/* Ambient Animated Aurora Light Orbs (Emerald, Cyan, Warm Gold — Zero Purple) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0 no-print"
      >
        <div
          className="aurora-orb-emerald absolute -top-32 -left-24 w-[36rem] h-[36rem] rounded-full opacity-25 blur-[130px]"
          style={{
            background:
              'radial-gradient(circle, rgba(16, 185, 129, 0.75) 0%, transparent 70%)',
          }}
        />
        <div
          className="aurora-orb-cyan absolute top-1/4 -right-32 w-[38rem] h-[38rem] rounded-full opacity-20 blur-[140px]"
          style={{
            background:
              'radial-gradient(circle, rgba(6, 182, 212, 0.75) 0%, transparent 70%)',
          }}
        />
        <div
          className="aurora-orb-gold absolute -bottom-40 left-1/3 w-[34rem] h-[34rem] rounded-full opacity-15 blur-[140px]"
          style={{
            background:
              'radial-gradient(circle, rgba(245, 158, 11, 0.7) 0%, transparent 70%)',
          }}
        />
      </div>

      {/* License Gate Overlay (when REQUIRE_LICENSE = true) */}
      {!licenseUnlocked && (
        <LicenseGateOverlay onUnlock={handleUnlockLicense} />
      )}

      {/* Subtle Floating Confirmation Toast */}
      {statusToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-xl glass-panel px-4 py-2.5 text-xs font-medium text-emerald-200 border border-emerald-400/35 shadow-xl tab-panel-enter no-print"
        >
          {statusToast}
        </div>
      )}

      {/* Top Floating Glass Navbar */}
      <div className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-4 no-print">
        <header className="max-w-[1400px] mx-auto rounded-2xl glass-panel px-4 sm:px-6 py-3 flex items-center justify-between gap-4 sm:gap-8">
          {/* Brand Mark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 rounded-lg"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400/25 via-cyan-400/20 to-amber-400/20 border border-white/20 flex items-center justify-center shadow-lg shadow-emerald-500/15">
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 text-emerald-300"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </span>
            <span className="font-display text-base sm:text-lg font-semibold text-white tracking-tight">
              GEO Score Pro
            </span>
          </a>

          {/* Navigation & Utility Actions */}
          <nav className="flex items-center gap-2 sm:gap-3 overflow-x-auto">
            <button
              type="button"
              onClick={() => setIsHowItWorksOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">How It Works</span>
              <span className="sm:hidden">Guide</span>
            </button>

            <button
              type="button"
              onClick={handleDemoFill}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-emerald-200 bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/30 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span>Live Demo Fill</span>
            </button>

            <button
              type="button"
              onClick={() => setIsVaultOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-md shadow-emerald-500/20"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>API Key Vault</span>
              {byokKey && (
                <span className="hidden md:inline text-[11px] font-medium text-slate-900/80">
                  · Saved
                </span>
              )}
            </button>
          </nav>
        </header>
      </div>

      {/* Main Split Workspace */}
      <main
        id="top"
        className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 xl:col-span-4 lg:sticky lg:top-24">
            <InputConsole
              input={input}
              onChange={setInput}
              onSubmit={() => void handleRunAudit()}
              isLoading={isLoading}
              errorMessage={errorMessage}
              onOpenVault={() => setIsVaultOpen(true)}
            />
          </div>

          <div className="lg:col-span-8 xl:col-span-8 min-w-0">
            <CommandCenter
              input={input}
              result={auditResult}
              isLoading={isLoading}
              onPopulateAndRunSample={handlePopulateAndRunSample}
              onFillSampleOnly={handleDemoFill}
              onOpenVault={() => setIsVaultOpen(true)}
            />
          </div>
        </div>
      </main>

      {/* Modals */}
      <ApiKeyVaultModal
        isOpen={isVaultOpen}
        onClose={() => setIsVaultOpen(false)}
        currentKey={byokKey}
        onSaveKey={handleSaveApiKey}
        serverKeyAvailable={serverKeyAvailable}
      />

      <HowItWorksModal
        isOpen={isHowItWorksOpen}
        onClose={() => setIsHowItWorksOpen(false)}
      />
    </div>
  );
}
