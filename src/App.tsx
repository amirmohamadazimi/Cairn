import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, LogOut, MonitorDown, Moon, Sun, Upload, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FocusView } from './components/FocusView';
import { SanctuaryView } from './components/SanctuaryView';
import { AnalyticsView } from './components/AnalyticsView';
import { LogView } from './components/LogView';
import { WeeklyTasksView } from './components/WeeklyTasksView';
import { FloatingMiniWindow } from './components/FloatingMiniWindow';
import { DesktopInstallModal } from './components/DesktopInstallModal';
import { useFocusStore } from './hooks/useFocusStore';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useGoogleTasks } from './hooks/useGoogleTasks';
import { usePWAInstall } from './hooks/usePWAInstall';
import type { CelestialSkinId, NavTab, ThemeMode } from './types/focus';
import { CELESTIAL_SKINS } from './utils/celestialSkins';
import { calculateStreak } from './utils/focusEngine';

const THEME_STORAGE_KEY = 'cairn_theme_v1';
const SKIN_STORAGE_KEY = 'cairn_cosmos_skin_v1';

const NAV_ITEMS: readonly { id: NavTab; label: string }[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'sanctuary', label: 'Sanctuary' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'log', label: 'Log' },
];

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

function getInitialSkin(): CelestialSkinId {
  try {
    const saved = window.localStorage.getItem(SKIN_STORAGE_KEY);
    if (saved && CELESTIAL_SKINS.some((s) => s.id === saved)) {
      return saved as CelestialSkinId;
    }
  } catch {
    // Ignore storage errors
  }
  return 'observatory';
}

function CairnWorkspace() {
  const store = useFocusStore();
  const [activeTab, setActiveTab] = useState<NavTab>('focus');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [skinId, setSkinId] = useState<CelestialSkinId>(getInitialSkin);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const pwa = usePWAInstall();

  useEffect(() => {
    try {
      window.localStorage.setItem(SKIN_STORAGE_KEY, skinId);
    } catch {
      // ignore
    }
  }, [skinId]);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const notify = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const timer = useFocusTimer({
    tags: store.tags,
    onLogSession: store.addSession,
    onNotify: notify,
  });

  const googleTasks = useGoogleTasks({
    accessToken: store.googleAccessToken,
    onUnauthorized: store.clearGoogleAccessToken,
  });

  const streak = useMemo(
    () => calculateStreak(store.sessions, new Date()),
    [store.sessions]
  );

  const handleImportLocal = async () => {
    setImporting(true);
    try {
      await store.importLocalToCloud();
      notify('Local sessions synced to your account');
    } finally {
      setImporting(false);
    }
  };

  const handleStartFocusFromTask = useCallback(
    (title: string) => {
      timer.switchPhase('focus');
      timer.setTaskTitle(title);
      setActiveTab('focus');
      notify(`Loaded "${title}" into your focus timer`);
    },
    [timer, notify]
  );

  return (
    <div className="min-h-screen max-w-full overflow-x-clip bg-[#F8F9FA] dark:bg-[#060A14] text-[#0F172A] dark:text-slate-100 flex flex-col transition-colors">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#080D1B]/95 border-b border-slate-200 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('focus')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cairn
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-slate-900 dark:border-teal-400 text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install (.exe / Desktop), Theme toggle, Sign in / Account */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowInstallModal(true)}
              aria-label="Install Cairn desktop app or Windows exe"
              title="Install Desktop App / Windows .exe"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <MonitorDown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-300" aria-hidden="true" />
              <span className="hidden sm:inline">Desktop / .exe</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/90 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {store.user ? (
              <button
                type="button"
                onClick={() => void store.signOutUser()}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">
                  {store.preferences.displayName}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={store.signingIn}
                onClick={() => void store.signIn()}
                className="px-4 py-2 text-xs font-medium text-white dark:text-slate-950 bg-slate-900 dark:bg-white rounded-lg hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-wait"
              >
                {store.signingIn ? 'Signing in...' : 'Sign in'}
              </button>
            )}
          </div>
        </div>

        {/* Compact mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-100 dark:border-slate-800 px-4 flex items-center justify-between gap-2 h-10 bg-white dark:bg-[#080D1B]"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 py-2 text-xs font-medium text-center border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-slate-900 dark:border-teal-400 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 w-full">
        {(store.authError || store.hasLocalDataToImport) && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-3">
            {store.authError && (
              <div
                role="alert"
                className="bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <span className="flex-1 min-w-[200px]">{store.authError}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {store.authErrorDetails?.showOpenInNewTab && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-800 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md hover:bg-red-50 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>Open in new tab</span>
                    </a>
                  )}
                  {store.authErrorDetails?.canTryRedirect && (
                    <button
                      type="button"
                      disabled={store.signingIn}
                      onClick={() => void store.signInWithRedirectFallback()}
                      className="px-2.5 py-1 text-[11px] font-medium text-red-800 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md hover:bg-red-50 transition-colors"
                    >
                      Use redirect sign-in
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={store.clearAuthError}
                    aria-label="Dismiss sign in error"
                    className="p-1 text-red-500 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 rounded"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {store.hasLocalDataToImport && (
              <div className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Your cloud sanctuary is empty. Bring in your recent local sessions and tags?
                </p>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => void handleImportLocal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{importing ? 'Syncing...' : 'Import local sessions'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'focus' && (
          <FocusView
            sessions={store.sessions}
            tags={store.tags}
            dailyGoals={store.dailyGoals}
            dailyGoalMinutes={store.preferences.dailyGoalMinutes}
            currentStreak={streak.currentStreak}
            timer={timer}
            skinId={skinId}
            onChangeSkin={setSkinId}
            googleAccessToken={store.googleAccessToken}
            googleTasks={googleTasks}
            signingIn={store.signingIn}
            authErrorDetails={store.authErrorDetails}
            onConnectGoogle={store.signIn}
            onOpenTasksTab={() => setActiveTab('tasks')}
            onLogSession={store.addSession}
            onAddTag={store.addTag}
            onDeleteSession={store.deleteSession}
            onUpdateDailyGoal={store.updateDailyGoal}
            onAddDailyGoal={store.addDailyGoal}
            onToggleDailyGoal={store.toggleDailyGoal}
            onDeleteDailyGoal={store.deleteDailyGoal}
            onNotify={notify}
          />
        )}

        {activeTab === 'tasks' && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8">
            <WeeklyTasksView
              accessToken={store.googleAccessToken}
              tasksState={googleTasks}
              signingIn={store.signingIn}
              authErrorDetails={store.authErrorDetails}
              onConnectGoogle={store.signIn}
              onTryRedirectSignIn={store.signInWithRedirectFallback}
              onStartFocusWithTask={handleStartFocusFromTask}
              onNotify={notify}
            />
          </div>
        )}

        {activeTab !== 'focus' && activeTab !== 'tasks' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
            {activeTab === 'sanctuary' && (
              <SanctuaryView
                sessions={store.sessions}
                tags={store.tags}
                currentStreak={streak.currentStreak}
                longestStreak={streak.longestStreak}
                skinId={skinId}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsView
                sessions={store.sessions}
                tags={store.tags}
                dailyGoalMinutes={store.preferences.dailyGoalMinutes}
                currentStreak={streak.currentStreak}
                isDark={theme === 'dark'}
              />
            )}

            {activeTab === 'log' && (
              <LogView
                sessions={store.sessions}
                tags={store.tags}
                onUpdateSessionMeta={store.updateSessionMeta}
                onDeleteSession={store.deleteSession}
                onAddTag={store.addTag}
                onDeleteTag={store.deleteTag}
                onNotify={notify}
              />
            )}
          </div>
        )}
      </main>

      {/* Desktop Floating Mini-Window (Movable orthogonal patrol + optional OS PiP) */}
      <FloatingMiniWindow
        timer={timer}
        skinId={skinId}
        onJumpToFocus={activeTab !== 'focus' ? () => setActiveTab('focus') : undefined}
      />

      {/* Desktop App / Windows .exe Install Modal */}
      <DesktopInstallModal
        open={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        isIOS={pwa.isIOS}
        onTriggerPWAInstall={pwa.install}
      />

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 z-50 bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg ${
            timer.floatMode === 'in-app' ? 'left-5' : 'right-5'
          }`}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CairnWorkspace />
    </ErrorBoundary>
  );
}
