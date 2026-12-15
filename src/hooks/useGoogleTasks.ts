import { useCallback, useEffect, useState } from 'react';
import type { GoogleTaskItem, GoogleTaskList } from '../types/focus';

interface UseGoogleTasksOptions {
  accessToken: string | null;
  onUnauthorized: () => void;
}

export interface GoogleTasksState {
  taskLists: GoogleTaskList[];
  selectedListId: string | null;
  setSelectedListId: (id: string) => void;
  tasks: GoogleTaskItem[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

interface RawTaskListResponse {
  items?: { id?: string; title?: string; updated?: string }[];
}

interface RawTasksResponse {
  items?: {
    id?: string;
    title?: string;
    notes?: string;
    status?: string;
    due?: string;
    updated?: string;
    deleted?: boolean;
    hidden?: boolean;
  }[];
}

export function useGoogleTasks({
  accessToken,
  onUnauthorized,
}: UseGoogleTasksOptions): GoogleTasksState {
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTasksForList = useCallback(
    async (token: string, listId: string) => {
      const res = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
          listId
        )}/tasks?showCompleted=true&showHidden=false&maxResults=50`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (res.status === 401) {
        onUnauthorized();
        return;
      }

      if (!res.ok) {
        throw new Error(`Could not load Google Tasks (${res.status}).`);
      }

      const data = (await res.json()) as RawTasksResponse;
      const parsed: GoogleTaskItem[] = (data.items || [])
        .filter((item) => item.id && item.title && !item.deleted && !item.hidden)
        .map((item) => ({
          id: String(item.id),
          title: String(item.title),
          notes: item.notes,
          status: item.status === 'completed' ? 'completed' : 'needsAction',
          due: item.due,
          updated: item.updated,
          listId,
        }));

      // Put incomplete tasks first, then completed
      parsed.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'needsAction' ? -1 : 1;
        return 0;
      });
      setTasks(parsed);
    },
    [onUnauthorized]
  );

  const loadAll = useCallback(
    async (preferredListId?: string | null) => {
      if (!accessToken) {
        setTaskLists([]);
        setTasks([]);
        setSelectedListId(null);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (res.status === 401) {
          onUnauthorized();
          setLoading(false);
          return;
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
        if (lists.length === 0) {
          setSelectedListId(null);
          setTasks([]);
          return;
        }

        const nextListId =
          preferredListId && lists.some((l) => l.id === preferredListId)
            ? preferredListId
            : lists[0].id;
        setSelectedListId(nextListId);
        await fetchTasksForList(accessToken, nextListId);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load Google Tasks right now.'
        );
      } finally {
        setLoading(false);
      }
    },
    [accessToken, fetchTasksForList, onUnauthorized]
  );

  useEffect(() => {
    void loadAll(selectedListId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const handleSelectList = useCallback(
    (nextListId: string) => {
      setSelectedListId(nextListId);
      if (!accessToken) return;
      setLoading(true);
      setError(null);
      void fetchTasksForList(accessToken, nextListId)
        .catch((err) => {
          setError(
            err instanceof Error ? err.message : 'Unable to load tasks for this list.'
          );
        })
        .finally(() => setLoading(false));
    },
    [accessToken, fetchTasksForList]
  );

  const refresh = useCallback(async () => {
    await loadAll(selectedListId);
  }, [loadAll, selectedListId]);

  return {
    taskLists,
    selectedListId,
    setSelectedListId: handleSelectList,
    tasks,
    loading,
    error,
    refresh,
  };
}
