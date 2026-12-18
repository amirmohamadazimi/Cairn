import { useCallback, useEffect, useState } from 'react';
import type {
  GoogleTaskItem,
  GoogleTaskList,
  TaskMetaOverride,
  TaskPriority,
} from '../types/focus';
import { clampTaskMinutes, getTaskMetaKey, toGoogleTaskDueIso } from '../utils/taskPlanner';

const TASK_META_STORAGE_KEY = 'cairn_gtasks_meta_v1';

function loadTaskMetaOverrides(): Record<string, TaskMetaOverride> {
  try {
    const raw = window.localStorage.getItem(TASK_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, TaskMetaOverride> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as { priority?: unknown; estimatedMinutes?: unknown };
      const out: TaskMetaOverride = {};
      if (entry.priority === 'high' || entry.priority === 'medium' || entry.priority === 'low') {
        out.priority = entry.priority;
      }
      if (typeof entry.estimatedMinutes === 'number' && Number.isFinite(entry.estimatedMinutes)) {
        out.estimatedMinutes = clampTaskMinutes(entry.estimatedMinutes);
      }
      if (out.priority !== undefined || out.estimatedMinutes !== undefined) {
        clean[key] = out;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveTaskMetaOverrides(map: Record<string, TaskMetaOverride>): void {
  try {
    window.localStorage.setItem(TASK_META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

interface UseGoogleTasksOptions {
  accessToken: string | null;
  onUnauthorized: () => void;
}

export type TaskMutationResult =
  | { ok: true; updated: GoogleTaskItem }
  | { ok: false; error: string; needsReconnect?: boolean };

export interface GoogleTasksState {
  taskLists: GoogleTaskList[];
  selectedListId: string; // 'all' or specific Google Task list ID
  setSelectedListId: (id: string) => void;
  tasks: GoogleTaskItem[];
  metaOverrides: Record<string, TaskMetaOverride>;
  loading: boolean;
  mutatingTaskId: string | null;
  error: string | null;
  needsReconnect: boolean;
  refresh: () => Promise<void>;
  setTaskPriority: (listId: string, taskId: string, priority: TaskPriority) => void;
  setTaskEstimate: (listId: string, taskId: string, minutes: number) => void;
  toggleTaskStatus: (task: GoogleTaskItem) => Promise<TaskMutationResult>;
  moveTaskToDate: (task: GoogleTaskItem, targetDateKey: string | null) => Promise<TaskMutationResult>;
}

interface RawTaskListResponse {
  items?: { id?: string; title?: string; updated?: string }[];
}

interface RawTaskRecord {
  id?: string;
  title?: string;
  notes?: string;
  status?: string;
  due?: string;
  updated?: string;
  deleted?: boolean;
  hidden?: boolean;
}

interface RawTasksResponse {
  items?: RawTaskRecord[];
}

function mapRawTask(item: RawTaskRecord, listId: string): GoogleTaskItem {
  return {
    id: String(item.id || ''),
    title: String(item.title || ''),
    notes: item.notes,
    status: item.status === 'completed' ? 'completed' : 'needsAction',
    due: item.due,
    updated: item.updated,
    listId,
  };
}

export function useGoogleTasks({
  accessToken,
  onUnauthorized,
}: UseGoogleTasksOptions): GoogleTasksState {
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('all');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [metaOverrides, setMetaOverrides] = useState<Record<string, TaskMetaOverride>>(() =>
    loadTaskMetaOverrides()
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [mutatingTaskId, setMutatingTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState<boolean>(false);

  useEffect(() => {
    saveTaskMetaOverrides(metaOverrides);
  }, [metaOverrides]);

  const fetchTasksForSingleList = useCallback(
    async (token: string, listId: string): Promise<GoogleTaskItem[] | null> => {
      const res = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
          listId
        )}/tasks?showCompleted=true&showHidden=false&maxResults=100`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (res.status === 401) {
        onUnauthorized();
        return null;
      }

      if (res.status === 403) {
        setNeedsReconnect(true);
        throw new Error('Reconnect Google Tasks to grant access to your task lists.');
      }

      if (!res.ok) {
        throw new Error(`Could not load Google Tasks (${res.status}).`);
      }

      const data = (await res.json()) as RawTasksResponse;
      return (data.items || [])
        .filter((item) => item.id && item.title && !item.deleted && !item.hidden)
        .map((item) => mapRawTask(item, listId));
    },
    [onUnauthorized]
  );

  const loadTasksForSelection = useCallback(
    async (token: string, lists: GoogleTaskList[], selection: string) => {
      if (lists.length === 0) {
        setTasks([]);
        return;
      }

      const targetLists =
        selection === 'all'
          ? lists
          : lists.filter((l) => l.id === selection);

      const effectiveLists = targetLists.length > 0 ? targetLists : lists;
      const results = await Promise.all(
        effectiveLists.map((list) => fetchTasksForSingleList(token, list.id))
      );

      if (results.some((r) => r === null)) return;
      const merged = results.flatMap((items) => items || []);
      setTasks(merged);
    },
    [fetchTasksForSingleList]
  );

  const loadAll = useCallback(
    async (preferredListId?: string) => {
      if (!accessToken) {
        setTaskLists([]);
        setTasks([]);
        setSelectedListId('all');
        setError(null);
        setNeedsReconnect(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setNeedsReconnect(false);
      try {
        const res = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (res.status === 401) {
          onUnauthorized();
          setLoading(false);
          return;
        }

        if (res.status === 403) {
          setNeedsReconnect(true);
          throw new Error('Reconnect Google Tasks to enable viewing and updating your tasks.');
        }

        if (!res.ok) {
          throw new Error(`Unable to reach Google Tasks (${res.status}).`);
        }

        const data = (await res.json()) as RawTaskListResponse;
        const lists: GoogleTaskList[] = (data.items || [])
          .filter((item) => item.id && item.title)
          .map((item) => ({
            id: String(item.id),
            title: String(item.title),
            updated: item.updated,
          }));

        setTaskLists(lists);
        const selection =
          preferredListId &&
          (preferredListId === 'all' || lists.some((l) => l.id === preferredListId))
            ? preferredListId
            : 'all';
        setSelectedListId(selection);
        await loadTasksForSelection(accessToken, lists, selection);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load Google Tasks right now.'
        );
      } finally {
        setLoading(false);
      }
    },
    [accessToken, loadTasksForSelection, onUnauthorized]
  );

  useEffect(() => {
    void loadAll(selectedListId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const handleSelectList = useCallback(
    (nextListId: string) => {
      setSelectedListId(nextListId);
      if (!accessToken || taskLists.length === 0) return;
      setLoading(true);
      setError(null);
      void loadTasksForSelection(accessToken, taskLists, nextListId)
        .catch((err) => {
          setError(
            err instanceof Error ? err.message : 'Unable to load tasks for this list.'
          );
        })
        .finally(() => setLoading(false));
    },
    [accessToken, loadTasksForSelection, taskLists]
  );

  const refresh = useCallback(async () => {
    await loadAll(selectedListId);
  }, [loadAll, selectedListId]);

  const setTaskPriority = useCallback((listId: string, taskId: string, priority: TaskPriority) => {
    const key = getTaskMetaKey(listId, taskId);
    setMetaOverrides((prev) => ({
      ...prev,
      [key]: { ...prev[key], priority },
    }));
  }, []);

  const setTaskEstimate = useCallback((listId: string, taskId: string, minutes: number) => {
    const key = getTaskMetaKey(listId, taskId);
    const clamped = clampTaskMinutes(minutes);
    setMetaOverrides((prev) => ({
      ...prev,
      [key]: { ...prev[key], estimatedMinutes: clamped },
    }));
  }, []);

  const patchGoogleTask = useCallback(
    async (
      task: GoogleTaskItem,
      payload: Record<string, string | null>
    ): Promise<TaskMutationResult> => {
      if (!accessToken) {
        return { ok: false, error: 'Sign in with Google first to update tasks.', needsReconnect: true };
      }

      setMutatingTaskId(task.id);
      setError(null);
      try {
        const res = await fetch(
          `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
            task.listId
          )}/tasks/${encodeURIComponent(task.id)}`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          }
        );

        if (res.status === 401) {
          onUnauthorized();
          return {
            ok: false,
            error: 'Your Google session expired. Sign in again to save changes.',
            needsReconnect: true,
          };
        }

        if (res.status === 403) {
          setNeedsReconnect(true);
          return {
            ok: false,
            error: 'Please sign in again to approve updating Google Tasks.',
            needsReconnect: true,
          };
        }

        if (!res.ok) {
          throw new Error(`Could not update task in Google Tasks (${res.status}).`);
        }

        const raw = (await res.json()) as RawTaskRecord;
        const updated: GoogleTaskItem = {
          ...task,
          title: raw.title ? String(raw.title) : task.title,
          notes: raw.notes !== undefined ? raw.notes : task.notes,
          status: raw.status === 'completed' ? 'completed' : 'needsAction',
          due: raw.due,
          updated: raw.updated || new Date().toISOString(),
        };

        setTasks((prev) =>
          prev.map((t) => (t.id === task.id && t.listId === task.listId ? updated : t))
        );
        return { ok: true, updated };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to update this task right now.',
        };
      } finally {
        setMutatingTaskId(null);
      }
    },
    [accessToken, onUnauthorized]
  );

  const toggleTaskStatus = useCallback(
    async (task: GoogleTaskItem): Promise<TaskMutationResult> => {
      if (task.status === 'completed') {
        return patchGoogleTask(task, { status: 'needsAction', completed: null });
      }
      return patchGoogleTask(task, { status: 'completed' });
    },
    [patchGoogleTask]
  );

  const moveTaskToDate = useCallback(
    async (task: GoogleTaskItem, targetDateKey: string | null): Promise<TaskMutationResult> => {
      const dueIso = toGoogleTaskDueIso(targetDateKey);
      return patchGoogleTask(task, { due: dueIso });
    },
    [patchGoogleTask]
  );

  return {
    taskLists,
    selectedListId,
    setSelectedListId: handleSelectList,
    tasks,
    metaOverrides,
    loading,
    mutatingTaskId,
    error,
    needsReconnect,
    refresh,
    setTaskPriority,
    setTaskEstimate,
    toggleTaskStatus,
    moveTaskToDate,
  };
}
