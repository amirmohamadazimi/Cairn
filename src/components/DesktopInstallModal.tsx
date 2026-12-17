import React from 'react';
import { Check, Download, Laptop, MonitorDown, Terminal, X } from 'lucide-react';

interface DesktopInstallModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onTriggerPWAInstall: () => Promise<boolean>;
}

export const DesktopInstallModal: React.FC<DesktopInstallModalProps> = ({
  open,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onTriggerPWAInstall,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-install-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-600 dark:text-teal-300">
              <MonitorDown className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="desktop-install-title"
                className="text-sm font-semibold text-slate-900 dark:text-white"
              >
                Install Cairn on Desktop / Windows (.exe)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Run Cairn in its own standalone desktop window
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-600 dark:text-slate-300">
          {/* Option 1: Instant Desktop App (PWA) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <Laptop className="w-4 h-4 text-teal-500 dark:text-teal-300" aria-hidden="true" />
                <span>Option 1 — Instant Desktop App (1-Click)</span>
              </div>
              {isInstalled && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-600 dark:text-teal-300">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Installed
                </span>
              )}
            </div>

            {isInstallable ? (
              <div className="space-y-2.5">
                <p>
                  Install Cairn directly onto Windows, macOS, or Linux as a standalone app window
                  with offline support and Start Menu shortcut.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void onTriggerPWAInstall().then((accepted) => {
                      if (accepted) onClose();
                    });
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white dark:text-slate-950 bg-slate-900 dark:bg-teal-400 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-300 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Install Cairn Desktop App</span>
                </button>
              </div>
            ) : isIOS ? (
              <p>
                On iPhone/iPad Safari, tap <strong>Share</strong> and choose{' '}
                <strong>Add to Home Screen</strong>.
              </p>
            ) : isInstalled ? (
              <p>Cairn is already running in standalone desktop mode.</p>
            ) : (
              <p>
                In <strong>Chrome</strong> or <strong>Microsoft Edge</strong>, click the{' '}
                <strong>Install</strong> icon in the address bar (or open{' '}
                <strong>Menu → Apps → Install Cairn</strong> /{' '}
                <strong>Cast, save, and share → Install page as app</strong>) to pin it as a
                standalone Windows app immediately.
              </p>
            )}
          </div>

          {/* Option 2: Standalone Windows .exe via GitHub / Electron */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Terminal className="w-4 h-4 text-sky-500 dark:text-sky-300" aria-hidden="true" />
              <span>Option 2 — Standalone Windows .exe Installer</span>
            </div>
            <p>
              This repository includes a dedicated Windows Electron packager (
              <code className="font-mono text-[11px] px-1 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800">
                desktop/
              </code>
              ) and a GitHub Actions workflow (
              <code className="font-mono text-[11px] px-1 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800">
                Build Windows Desktop (.exe)
              </code>
              ).
            </p>
            <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                <strong>From GitHub Actions:</strong> Push to your GitHub repo and open{' '}
                <strong>Actions → Build Windows Desktop (.exe)</strong> to download{' '}
                <code className="font-mono text-[11px]">Cairn-Portable.exe</code> or{' '}
                <code className="font-mono text-[11px]">Cairn-Setup.exe</code>.
              </li>
              <li>
                <strong>Locally on Windows:</strong> Run{' '}
                <code className="font-mono text-[11px]">npm run build</code>, copy{' '}
                <code className="font-mono text-[11px]">dist</code> into{' '}
                <code className="font-mono text-[11px]">desktop/dist</code>, then run{' '}
                <code className="font-mono text-[11px]">cd desktop &amp;&amp; npm install &amp;&amp; npm run dist:win</code>.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
