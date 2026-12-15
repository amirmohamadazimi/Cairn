import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { FocusSession, FocusTag } from '../types/focus';
import {
  CELESTIAL_CATALOG,
  formatMinutes,
  formatShortDate,
  formatTimeOfDay,
  MAX_TAGS_PER_SESSION,
  MAX_TASK_TITLE_LENGTH,
  sanitizeTagName,
  TAG_COLOR_PALETTE,
} from '../utils/focusEngine';
import { CelestialSwatch } from './SkyIllustration';

interface LogViewProps {
  sessions: FocusSession[];
  tags: FocusTag[];
  onUpdateSessionMeta: (
    sessionId: string,
    updates: { taskTitle?: string; tags?: string[] }
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onAddTag: (
    name: string,
    color?: string
  ) => Promise<{ ok: true; tag: FocusTag } | { ok: false; error: string }>;
  onDeleteTag: (tagId: string) => Promise<void>;
  onNotify: (message: string) => void;
}

export const LogView: React.FC<LogViewProps> = ({
  sessions,
  tags,
  onUpdateSessionMeta,
  onDeleteSession,
  onAddTag,
  onDeleteTag,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTagFilter, setActiveTagFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'abandoned'>('all');

  // Inline session edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  // Tag Manager create form
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<string>(TAG_COLOR_PALETTE[0]);
  const [tagError, setTagError] = useState<string | null>(null);

  const tagColorLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tags) map.set(t.name.toLowerCase(), t.color);
    return map;
  }, [tags]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sessions) {
      for (const t of s.tags) {
        const k = t.toLowerCase();
        counts.set(k, (counts.get(k) || 0) + 1);
      }
    }
    return counts;
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((session) => {
      if (statusFilter !== 'all' && session.status !== statusFilter) return false;
      if (
        activeTagFilter !== 'all' &&
        !session.tags.some((t) => t.toLowerCase() === activeTagFilter.toLowerCase())
      ) {
        return false;
      }
      if (q) {
        const titleHit = session.taskTitle.toLowerCase().includes(q);
        const tagHit = session.tags.some((t) => t.toLowerCase().includes(q));
        if (!titleHit && !tagHit) return false;
      }
      return true;
    });
  }, [sessions, searchQuery, activeTagFilter, statusFilter]);

  const startEdit = (session: FocusSession) => {
    setEditingId(session.id);
    setEditTitle(session.taskTitle);
    setEditTags(session.tags);
    setEditError(null);
  };

  const toggleEditTag = (name: string) => {
    setEditTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === name.toLowerCase());
      if (exists) return prev.filter((t) => t.toLowerCase() !== name.toLowerCase());
      if (prev.length >= MAX_TAGS_PER_SESSION) return prev;
      return [...prev, name];
    });
  };

  const saveEdit = async (sessionId: string) => {
    setEditError(null);
    const res = await onUpdateSessionMeta(sessionId, {
      taskTitle: editTitle,
      tags: editTags,
    });
    if (res.ok) {
      setEditingId(null);
      onNotify('Session updated');
    } else {
      setEditError(res.error);
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    setTagError(null);
    const clean = sanitizeTagName(newTagName);
    if (!clean) {
      setTagError('Enter a tag name.');
      return;
    }
    const res = await onAddTag(clean, newTagColor);
    if (res.ok) {
      setNewTagName('');
      onNotify(`Tag "${res.tag.name}" added`);
    } else {
      setTagError(res.error);
    }
  };

  const filteredTotalMinutes = useMemo(
    () =>
      filteredSessions
        .filter((s) => s.status === 'completed')
        .reduce((sum, s) => sum + s.durationMinutes, 0),
    [filteredSessions]
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Task Log &amp; Tags
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Filter every logged focus session by tag, edit task labels, and organize your tag library.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Showing {filteredSessions.length} of {sessions.length} · {formatMinutes(filteredTotalMinutes)}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Filterable Task Log */}
        <section
          aria-label="Logged focus sessions"
          className="lg:col-span-8 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
        >
          {/* Search + Status + Tag Filter Toolbar */}
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search logged tasks"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks or tags..."
                  className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-950 focus:border-slate-900 dark:focus:border-teal-400 transition-colors"
                />
              </div>

              <div
                role="group"
                aria-label="Filter by session status"
                className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0 self-start"
              >
                {(['all', 'completed', 'abandoned'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === status
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Tag Filter Bar */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
              <button
                type="button"
                onClick={() => setActiveTagFilter('all')}
                aria-pressed={activeTagFilter === 'all'}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  activeTagFilter === 'all'
                    ? 'bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 border-slate-900 dark:border-teal-500'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                All tags
              </button>
              {tags.map((tag) => {
                const active = activeTagFilter.toLowerCase() === tag.name.toLowerCase();
                const count = tagCounts.get(tag.name.toLowerCase()) || 0;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setActiveTagFilter(tag.name)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 border-slate-900 dark:border-teal-500'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: active ? '#0F172A' : tag.color }}
                      aria-hidden="true"
                    />
                    <span>{tag.name}</span>
                    <span className="font-mono tabular-nums opacity-65">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Table */}
          {filteredSessions.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching sessions
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try clearing your search or switching back to All tags.
              </p>
              {(searchQuery || activeTagFilter !== 'all' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveTagFilter('all');
                    setStatusFilter('all');
                  }}
                  className="mt-2 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4">Task &amp; Tags</th>
                    <th className="py-3 px-4">Sky Object</th>
                    <th className="py-3 px-4 text-right">Duration</th>
                    <th className="py-3 px-5 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredSessions.map((session) => {
                    const isEditing = editingId === session.id;
                    return (
                      <tr
                        key={session.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-5 align-top whitespace-nowrap">
                          <span className="block font-mono tabular-nums text-xs font-medium text-slate-800 dark:text-slate-200">
                            {formatShortDate(session.dateKey)}
                          </span>
                          <span className="block font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                            {formatTimeOfDay(session.startedAtMs)}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          {isEditing ? (
                            <div className="space-y-2.5 max-w-md">
                              <input
                                type="text"
                                aria-label="Edit task title"
                                maxLength={MAX_TASK_TITLE_LENGTH}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:border-teal-500"
                              />
                              <div className="flex flex-wrap gap-1">
                                {tags.map((tag) => {
                                  const picked = editTags.some(
                                    (t) => t.toLowerCase() === tag.name.toLowerCase()
                                  );
                                  return (
                                    <button
                                      key={tag.id}
                                      type="button"
                                      onClick={() => toggleEditTag(tag.name)}
                                      className={`px-2 py-0.5 text-xs rounded border ${
                                        picked
                                          ? 'bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 border-slate-900 dark:border-teal-500'
                                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                      }`}
                                    >
                                      {tag.name}
                                    </button>
                                  );
                                })}
                              </div>
                              {editError && (
                                <p className="text-xs text-red-600 dark:text-red-400">{editError}</p>
                              )}
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void saveEdit(session.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-md"
                                >
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Save</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Cancel</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <p className="font-medium text-slate-900 dark:text-slate-100 leading-snug">
                                {session.taskTitle}
                              </p>
                              <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                {session.tags.map((tag, idx) => (
                                  <React.Fragment key={tag}>
                                    {idx > 0 && (
                                      <span aria-hidden="true" className="mx-1 text-slate-300 dark:text-slate-600">
                                        ·
                                      </span>
                                    )}
                                    <span className="inline-flex items-center gap-1.5">
                                      <span
                                        className="w-1.5 h-1.5 rounded-full"
                                        style={{
                                          backgroundColor:
                                            tagColorLookup.get(tag.toLowerCase()) || '#64748B',
                                        }}
                                        aria-hidden="true"
                                      />
                                      <span>{tag}</span>
                                    </span>
                                  </React.Fragment>
                                ))}
                                {session.status === 'abandoned' && (
                                  <>
                                    <span aria-hidden="true" className="mx-1 text-slate-300 dark:text-slate-600">
                                      ·
                                    </span>
                                    <span className="text-amber-700 dark:text-amber-400">Unfinished</span>
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <span className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <CelestialSwatch type={session.celestialType} size={20} />
                            <span>{CELESTIAL_CATALOG[session.celestialType].name}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatMinutes(session.durationMinutes)}
                        </td>

                        <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Edit session ${session.taskTitle}`}
                              onClick={() => startEdit(session)}
                              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete session ${session.taskTitle}`}
                              onClick={() => void onDeleteSession(session.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Panel: Tag Library Manager */}
        <aside
          aria-label="Manage tags"
          className="lg:col-span-4 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Tag Library</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Organize tasks with mineral color tags used across your daily charts.
            </p>
          </div>

          <form onSubmit={(e) => void handleCreateTag(e)} className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="manager-tag-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                New tag name
              </label>
              <input
                id="manager-tag-name"
                type="text"
                maxLength={32}
                value={newTagName}
                onChange={(e) => {
                  setNewTagName(e.target.value);
                  if (tagError) setTagError(null);
                }}
                placeholder="e.g. Research, Client, Reading"
                className="w-full px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Tag color">
                {TAG_COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    role="radio"
                    aria-checked={newTagColor === hex}
                    aria-label={`Select color ${hex}`}
                    onClick={() => setNewTagColor(hex)}
                    className={`w-5 h-5 rounded-full transition-transform ${
                      newTagColor === hex
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add tag</span>
              </button>
            </div>

            {tagError && <p className="text-xs text-red-600 dark:text-red-400">{tagError}</p>}
          </form>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 pt-2 border-t border-slate-100 dark:border-slate-800">
            {tags.map((tag) => {
              const count = tagCounts.get(tag.name.toLowerCase()) || 0;
              return (
                <li
                  key={tag.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tag.color }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {tag.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono tabular-nums text-xs text-slate-400 dark:text-slate-500">
                      {count}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete tag ${tag.name}`}
                      onClick={() => void onDeleteTag(tag.id)}
                      className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
};
