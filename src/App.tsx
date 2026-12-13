import React, { useCallback, useMemo, useState } from 'react';
import { LogOut, Upload } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FocusView } from './components/FocusView';
import { SanctuaryView } from './components/SanctuaryView';
import { AnalyticsView } from './components/AnalyticsView';
import { LogView } from './components/LogView';
import { FloatingMiniWindow } from './components/FloatingMiniWindow';
import { useFocusStore } from './hooks/useFocusStore';
import { useFocusTimer } from './hooks/useFocusTimer';
import type { NavTab } from './types/focus';
import { calculateStreak } from './utils/focusEngine';

const NAV_ITEMS: readonly { id: NavTab; label: string }[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'sanctuary', label: 'Sanctuary' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'log', label: 'Log' },
];

function CairnWorkspace() {
  const store = useFocusStore();
  const [activeTab, setActiveTab] = useState<NavTab>('focus');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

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

  return (
    <div className="min-h-screen max-w-full overflow-x-clip bg-[#F8F9FA] text-[#0F172A] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('focus')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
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
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {store.user ? (
              <button
                type="button"
                onClick={() => void store.signOutUser()}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">
                  {store.preferences.displayName}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void store.signIn()}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Compact mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-100 px-4 flex items-center justify-between gap-2 h-10 bg-white"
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
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {store.authError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3"
          >
            {store.authError}
          </div>
        )}

        {store.hasLocalDataToImport && (
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-600">
              Your cloud sanctuary is empty. Bring in your recent local sessions and tags?
            </p>
            <button
              type="button"
              disabled={importing}
              onClick={() => void handleImportLocal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{importing ? 'Syncing...' : 'Import local sessions'}</span>
            </button>
          </div>
        )}

        {activeTab === 'focus' && (
          <FocusView
            sessions={store.sessions}
            tags={store.tags}
            dailyGoalMinutes={store.preferences.dailyGoalMinutes}
            currentStreak={streak.currentStreak}
            timer={timer}
            onLogSession={store.addSession}
            onAddTag={store.addTag}
            onDeleteSession={store.deleteSession}
            onUpdateDailyGoal={store.updateDailyGoal}
            onNotify={notify}
          />
        )}

        {activeTab === 'sanctuary' && (
          <SanctuaryView
            sessions={store.sessions}
            tags={store.tags}
            currentStreak={streak.currentStreak}
            longestStreak={streak.longestStreak}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            sessions={store.sessions}
            tags={store.tags}
            dailyGoalMinutes={store.preferences.dailyGoalMinutes}
            currentStreak={streak.currentStreak}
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
      </main>

      {/* Desktop Floating Mini-Window (Document PiP / Video PiP / Draggable fallback) */}
      <FloatingMiniWindow
        timer={timer}
        onJumpToFocus={activeTab !== 'focus' ? () => setActiveTab('focus') : undefined}
      />

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg ${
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
