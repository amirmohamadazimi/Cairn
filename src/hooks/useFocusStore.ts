import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type { FocusSession, FocusTag, SessionDraftInput, UserPreferences } from '../types/focus';
import {
  createSeedData,
  determineCelestialType,
  generateSafeId,
  isValidHexColor,
  MAX_DAILY_GOAL_MINUTES,
  MIN_DAILY_GOAL_MINUTES,
  normalizeCelestialType,
  normalizeTagList,
  sanitizeTagName,
  sanitizeTaskTitle,
  TAG_COLOR_PALETTE,
  validateSessionDraft,
} from '../utils/focusEngine';

const LOCAL_STORAGE_KEY = 'cairn_focus_workspace_v1';

interface LocalWorkspacePayload {
  preferences: UserPreferences;
  tags: FocusTag[];
  sessions: FocusSession[];
}

function loadLocalWorkspace(): LocalWorkspacePayload {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalWorkspacePayload>;
      if (Array.isArray(parsed.sessions) && Array.isArray(parsed.tags)) {
        const migratedSessions: FocusSession[] = parsed.sessions.map((s) => {
          const raw = s as FocusSession & { stoneType?: string };
          const status = raw.status === 'abandoned' ? 'abandoned' : 'completed';
          const durationMinutes = Number(raw.durationMinutes || 1);
          return {
            id: raw.id,
            taskTitle: raw.taskTitle,
            tags: Array.isArray(raw.tags) ? raw.tags : [],
            durationMinutes,
            targetMinutes: Number(raw.targetMinutes || durationMinutes),
            status,
            celestialType: normalizeCelestialType(
              raw.celestialType ?? raw.stoneType,
              durationMinutes,
              status
            ),
            dateKey: raw.dateKey,
            startedAtMs: Number(raw.startedAtMs || Date.now()),
          };
        });
        return {
          preferences: {
            displayName: parsed.preferences?.displayName || 'Guest',
            dailyGoalMinutes:
              typeof parsed.preferences?.dailyGoalMinutes === 'number'
                ? parsed.preferences.dailyGoalMinutes
                : 120,
          },
          tags: parsed.tags,
          sessions: migratedSessions,
        };
      }
    }
  } catch {
    // Fall through to deterministic seed data
  }

  const seeded = createSeedData(new Date());
  const initial: LocalWorkspacePayload = {
    preferences: { displayName: 'Guest', dailyGoalMinutes: 120 },
    tags: seeded.tags,
    sessions: seeded.sessions,
  };
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // Storage unavailable
  }
  return initial;
}

function saveLocalWorkspace(payload: LocalWorkspacePayload): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export interface FocusStore {
  user: User | null;
  authReady: boolean;
  syncing: boolean;
  preferences: UserPreferences;
  tags: FocusTag[];
  sessions: FocusSession[];
  hasLocalDataToImport: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  importLocalToCloud: () => Promise<void>;
  addSession: (
    draft: SessionDraftInput
  ) => Promise<{ ok: true; session: FocusSession } | { ok: false; error: string }>;
  updateSessionMeta: (
    sessionId: string,
    updates: { taskTitle?: string; tags?: string[] }
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  deleteSession: (sessionId: string) => Promise<void>;
  addTag: (
    name: string,
    color?: string
  ) => Promise<{ ok: true; tag: FocusTag } | { ok: false; error: string }>;
  updateTag: (
    tagId: string,
    updates: { name?: string; color?: string }
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  deleteTag: (tagId: string) => Promise<void>;
  updateDailyGoal: (minutes: number) => Promise<void>;
}

export function useFocusStore(): FocusStore {
  const initialLocal = useRef<LocalWorkspacePayload | null>(null);
  if (initialLocal.current === null) {
    initialLocal.current = loadLocalWorkspace();
  }

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [preferences, setPreferences] = useState<UserPreferences>(
    initialLocal.current.preferences
  );
  const [tags, setTags] = useState<FocusTag[]>(initialLocal.current.tags);
  const [sessions, setSessions] = useState<FocusSession[]>(
    [...initialLocal.current.sessions].sort((a, b) => b.startedAtMs - a.startedAtMs)
  );
  const [cloudReady, setCloudReady] = useState(false);

  // Persist local workspace whenever signed out
  useEffect(() => {
    if (!authReady || user) return;
    saveLocalWorkspace({ preferences, tags, sessions });
  }, [authReady, user, preferences, tags, sessions]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCloudReady(false);
        const local = loadLocalWorkspace();
        setPreferences(local.preferences);
        setTags(local.tags);
        setSessions([...local.sessions].sort((a, b) => b.startedAtMs - a.startedAtMs));
      }
    });
    return unsubscribe;
  }, []);

  // Ensure user doc exists and attach bounded cloud listeners when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    let cancelled = false;
    let unsubTags: (() => void) | null = null;
    let unsubSessions: (() => void) | null = null;

    const bootstrapCloud = async () => {
      setSyncing(true);
      const userPath = `users/${uid}`;
      const userRef = doc(db, 'users', uid);

      try {
        const snap = await getDoc(userRef);
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data();
          setPreferences({
            displayName:
              typeof data.displayName === 'string' && data.displayName.trim()
                ? data.displayName
                : user.displayName || 'Focus Mason',
            dailyGoalMinutes:
              typeof data.dailyGoalMinutes === 'number' ? data.dailyGoalMinutes : 120,
          });
        } else {
          const displayName = (user.displayName || 'Focus Mason').trim().slice(0, 80) || 'Focus Mason';
          await setDoc(userRef, {
            ownerId: uid,
            displayName,
            dailyGoalMinutes: 120,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setPreferences({ displayName, dailyGoalMinutes: 120 });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }

      if (cancelled) return;

      const tagsPath = `users/${uid}/tags`;
      const tagsQuery = query(
        collection(db, 'users', uid, 'tags'),
        where('ownerId', '==', uid),
        limit(100)
      );
      unsubTags = onSnapshot(
        tagsQuery,
        (snapshot) => {
          const nextTags: FocusTag[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name || ''),
              color: String(data.color || '#0D9488'),
              createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
            };
          });
          nextTags.sort((a, b) => a.name.localeCompare(b.name));
          setTags(nextTags);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, tagsPath);
        }
      );

      const sessionsPath = `users/${uid}/sessions`;
      const sessionsQuery = query(
        collection(db, 'users', uid, 'sessions'),
        where('ownerId', '==', uid),
        limit(250)
      );
      unsubSessions = onSnapshot(
        sessionsQuery,
        (snapshot) => {
          const nextSessions: FocusSession[] = snapshot.docs.map((d) => {
            const data = d.data();
            const status = data.status === 'abandoned' ? 'abandoned' : 'completed';
            const durationMinutes = Number(data.durationMinutes || 1);
            return {
              id: d.id,
              taskTitle: String(data.taskTitle || ''),
              tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
              durationMinutes,
              targetMinutes: Number(data.targetMinutes || 25),
              status,
              celestialType: normalizeCelestialType(
                data.celestialType ?? data.stoneType,
                durationMinutes,
                status
              ),
              dateKey: String(data.dateKey || ''),
              startedAtMs: Number(data.startedAtMs || Date.now()),
            };
          });
          nextSessions.sort((a, b) => b.startedAtMs - a.startedAtMs);
          setSessions(nextSessions);
          setSyncing(false);
          setCloudReady(true);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, sessionsPath);
        }
      );
    };

    void bootstrapCloud();

    return () => {
      cancelled = true;
      if (unsubTags) unsubTags();
      if (unsubSessions) unsubSessions();
    };
  }, [authReady, user]);

  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in right now.';
      if (msg.includes('unauthorized-domain')) {
        setAuthError(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains to enable Google Sign-In on this host.`
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign in could not be completed. Please allow popups and try again.');
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const addTag = useCallback(
    async (
      rawName: string,
      rawColor?: string
    ): Promise<{ ok: true; tag: FocusTag } | { ok: false; error: string }> => {
      const name = sanitizeTagName(rawName);
      if (!name) {
        return { ok: false, error: 'Tag name cannot be empty.' };
      }
      const duplicate = tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
      if (duplicate) {
        return { ok: true, tag: duplicate };
      }
      const fallbackColor = TAG_COLOR_PALETTE[tags.length % TAG_COLOR_PALETTE.length];
      const color = rawColor && isValidHexColor(rawColor) ? rawColor : fallbackColor;
      const newTag: FocusTag = {
        id: generateSafeId('tag'),
        name,
        color,
        createdAtMs: Date.now(),
      };

      if (user) {
        const path = `users/${user.uid}/tags/${newTag.id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'tags', newTag.id), {
            ownerId: user.uid,
            name: newTag.name,
            color: newTag.color,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setTags((prev) => [...prev, newTag].sort((a, b) => a.name.localeCompare(b.name)));
      }
      return { ok: true, tag: newTag };
    },
    [tags, user]
  );

  const updateTag = useCallback(
    async (
      tagId: string,
      updates: { name?: string; color?: string }
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const existing = tags.find((t) => t.id === tagId);
      if (!existing) return { ok: false, error: 'Tag not found.' };

      const payload: { name?: string; color?: string } = {};
      if (updates.name !== undefined) {
        const clean = sanitizeTagName(updates.name);
        if (!clean) return { ok: false, error: 'Tag name cannot be empty.' };
        if (clean !== existing.name) payload.name = clean;
      }
      if (updates.color !== undefined) {
        if (!isValidHexColor(updates.color)) return { ok: false, error: 'Invalid tag color.' };
        if (updates.color !== existing.color) payload.color = updates.color;
      }

      if (Object.keys(payload).length === 0) return { ok: true };

      if (user) {
        const path = `users/${user.uid}/tags/${tagId}`;
        try {
          await updateDoc(doc(db, 'users', user.uid, 'tags', tagId), payload);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        setTags((prev) =>
          prev
            .map((t) => (t.id === tagId ? { ...t, ...payload } : t))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
      }
      return { ok: true };
    },
    [tags, user]
  );

  const deleteTag = useCallback(
    async (tagId: string) => {
      if (user) {
        const path = `users/${user.uid}/tags/${tagId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'tags', tagId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setTags((prev) => prev.filter((t) => t.id !== tagId));
      }
    },
    [user]
  );

  const addSession = useCallback(
    async (
      draft: SessionDraftInput
    ): Promise<{ ok: true; session: FocusSession } | { ok: false; error: string }> => {
      const validation = validateSessionDraft(draft);
      if (validation.valid === false) {
        return { ok: false, error: validation.error };
      }

      const clean = validation.sanitized;
      const celestialType = determineCelestialType(clean.durationMinutes, clean.status);
      const session: FocusSession = {
        id: generateSafeId('sess'),
        taskTitle: clean.taskTitle,
        tags: clean.tags,
        durationMinutes: clean.durationMinutes,
        targetMinutes: clean.targetMinutes,
        status: clean.status,
        celestialType,
        dateKey: clean.dateKey,
        startedAtMs: clean.startedAtMs,
      };

      // Auto-register any new custom tags used on this session
      const existingNames = new Set(tags.map((t) => t.name.toLowerCase()));
      for (const tagName of session.tags) {
        if (!existingNames.has(tagName.toLowerCase())) {
          await addTag(tagName);
          existingNames.add(tagName.toLowerCase());
        }
      }

      if (user) {
        const path = `users/${user.uid}/sessions/${session.id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'sessions', session.id), {
            ownerId: user.uid,
            taskTitle: session.taskTitle,
            tags: session.tags,
            durationMinutes: session.durationMinutes,
            targetMinutes: session.targetMinutes,
            status: session.status,
            celestialType: session.celestialType,
            dateKey: session.dateKey,
            startedAtMs: session.startedAtMs,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setSessions((prev) => [session, ...prev].sort((a, b) => b.startedAtMs - a.startedAtMs));
      }

      return { ok: true, session };
    },
    [tags, user, addTag]
  );

  const updateSessionMeta = useCallback(
    async (
      sessionId: string,
      updates: { taskTitle?: string; tags?: string[] }
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const existing = sessions.find((s) => s.id === sessionId);
      if (!existing) return { ok: false, error: 'Session not found.' };

      const payload: { taskTitle?: string; tags?: string[] } = {};
      if (updates.taskTitle !== undefined) {
        const cleanTitle = sanitizeTaskTitle(updates.taskTitle);
        if (!cleanTitle) return { ok: false, error: 'Task title cannot be empty.' };
        if (cleanTitle !== existing.taskTitle) payload.taskTitle = cleanTitle;
      }
      if (updates.tags !== undefined) {
        const cleanTags = normalizeTagList(updates.tags);
        if (cleanTags.length === 0) return { ok: false, error: 'Keep at least one tag.' };
        payload.tags = cleanTags;
      }
      if (Object.keys(payload).length === 0) return { ok: true };

      if (user) {
        const path = `users/${user.uid}/sessions/${sessionId}`;
        try {
          await updateDoc(doc(db, 'users', user.uid, 'sessions', sessionId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, ...payload } : s))
        );
      }

      return { ok: true };
    },
    [sessions, user]
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (user) {
        const path = `users/${user.uid}/sessions/${sessionId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'sessions', sessionId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      }
    },
    [user]
  );

  const updateDailyGoal = useCallback(
    async (rawMinutes: number) => {
      const clamped = Math.min(
        MAX_DAILY_GOAL_MINUTES,
        Math.max(MIN_DAILY_GOAL_MINUTES, Math.round(rawMinutes))
      );
      if (clamped === preferences.dailyGoalMinutes) return;

      if (user) {
        const path = `users/${user.uid}`;
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            dailyGoalMinutes: clamped,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
      setPreferences((prev) => ({ ...prev, dailyGoalMinutes: clamped }));
    },
    [preferences.dailyGoalMinutes, user]
  );

  const importLocalToCloud = useCallback(async () => {
    if (!user) return;
    const local = loadLocalWorkspace();
    const toImportTags = local.tags.slice(0, 10);
    const toImportSessions = local.sessions.slice(0, 10);

    for (const tag of toImportTags) {
      const safeId = generateSafeId('tag');
      const path = `users/${user.uid}/tags/${safeId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'tags', safeId), {
          ownerId: user.uid,
          name: sanitizeTagName(tag.name) || 'Focus',
          color: isValidHexColor(tag.color) ? tag.color : '#0D9488',
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }

    for (const session of toImportSessions) {
      const safeId = generateSafeId('sess');
      const path = `users/${user.uid}/sessions/${safeId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'sessions', safeId), {
          ownerId: user.uid,
          taskTitle: sanitizeTaskTitle(session.taskTitle) || 'Focus session',
          tags: normalizeTagList(session.tags.length ? session.tags : ['Deep Work']),
          durationMinutes: Math.min(480, Math.max(1, Math.round(session.durationMinutes))),
          targetMinutes: Math.min(480, Math.max(1, Math.round(session.targetMinutes))),
          status: session.status,
          celestialType: session.celestialType,
          dateKey: session.dateKey,
          startedAtMs: session.startedAtMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
  }, [user]);

  const hasLocalDataToImport = Boolean(user && cloudReady && sessions.length === 0);

  return {
    user,
    authReady,
    syncing,
    preferences,
    tags,
    sessions,
    hasLocalDataToImport,
    authError,
    signIn,
    signOutUser,
    importLocalToCloud,
    addSession,
    updateSessionMeta,
    deleteSession,
    addTag,
    updateTag,
    deleteTag,
    updateDailyGoal,
  };
}
