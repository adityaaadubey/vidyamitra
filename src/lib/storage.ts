import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type {
  Conversation,
  CustomAiConfig,
  CustomFormula,
  CustomGem,
  CustomSourceLink,
  DoubtTopicStat,
  NoteKind,
  QuizAttempt,
  SavedNote,
  StudentProfile,
  TutorMessage,
} from '../types/app';
import { db, handleFirestoreError, OperationType } from './firebase';

const LOCAL_KEYS = {
  profile: 'vm_profile_v1',
  profileExtras: 'vm_profile_extras_v1',
  conversations: 'vm_conversations_v1',
  starredConvs: 'vm_starred_convs_v1',
  notes: 'vm_notes_v1',
  whiteboards: 'vm_whiteboard_notes_v1',
  quizzes: 'vm_quizzes_v1',
  doubtStats: 'vm_doubt_stats_v1',
  customAiConfig: 'vm_custom_ai_config_v1',
  customGems: 'vm_custom_gems_v1',
  customFormulas: 'vm_custom_formulas_v1',
  customSources: 'vm_custom_sources_v1',
  customTopics: 'vm_custom_topics_v1',
};

export interface ProfileExtras {
  avatarId: string;
  interests: string[];
  onboardingDone: boolean;
  localEmail?: string;
}

export function createDefaultProfile(uid = 'guest'): StudentProfile {
  const now = new Date().toISOString();
  return {
    userId: uid,
    displayName: 'Learner',
    language: 'en',
    grade: 'All Levels',
    board: 'Maharashtra State Board',
    subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science'],
    goal: 'Build deep conceptual understanding step by step.',
    explanationStyle: 'simple',
    fontSize: 'md',
    theme: 'dark',
    voiceRate: 0.95,
    dailyGoalMinutes: 45,
    streakDays: 0,
    questionsSolved: 0,
    studyMinutes: 0,
    avatarId: 'owl',
    interests: ['Mathematics', 'Physics', 'Geometry & Visuals'],
    onboardingDone: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function loadProfileExtras(): ProfileExtras {
  return readLocal<ProfileExtras>(LOCAL_KEYS.profileExtras, {
    avatarId: 'owl',
    interests: ['Mathematics', 'Physics', 'Geometry & Visuals'],
    onboardingDone: false,
  });
}

export function saveProfileExtras(extras: ProfileExtras): void {
  writeLocal(LOCAL_KEYS.profileExtras, extras);
}

export function loadLocalWhiteboardMap(): Record<string, string> {
  return readLocal<Record<string, string>>(LOCAL_KEYS.whiteboards, {});
}

export function saveLocalWhiteboardMap(map: Record<string, string>): void {
  writeLocal(LOCAL_KEYS.whiteboards, map);
}

export function safeId(prefix: string): string {
  let rand = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
  } else {
    rand = Math.random().toString(36).slice(2, 10);
  }
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function toIso(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value) {
    return (value as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadLocalState() {
  return {
    profile: readLocal<StudentProfile>(LOCAL_KEYS.profile, createDefaultProfile('guest')),
    conversations: readLocal<Conversation[]>(LOCAL_KEYS.conversations, []),
    notes: readLocal<SavedNote[]>(LOCAL_KEYS.notes, []),
    quizzes: readLocal<QuizAttempt[]>(LOCAL_KEYS.quizzes, []),
  };
}

export function saveLocalProfile(profile: StudentProfile): void {
  writeLocal(LOCAL_KEYS.profile, profile);
}

export function saveLocalConversations(conversations: Conversation[]): void {
  writeLocal(LOCAL_KEYS.conversations, conversations.slice(0, 40));
}

export function loadStarredConvIds(): string[] {
  return readLocal<string[]>(LOCAL_KEYS.starredConvs, []);
}

export function saveStarredConvIds(ids: string[]): void {
  writeLocal(LOCAL_KEYS.starredConvs, Array.from(new Set(ids)).slice(0, 100));
}

export function saveLocalNotes(notes: SavedNote[]): void {
  writeLocal(LOCAL_KEYS.notes, notes.slice(0, 120));
}

export function saveLocalQuizzes(quizzes: QuizAttempt[]): void {
  writeLocal(LOCAL_KEYS.quizzes, quizzes.slice(0, 80));
}

export function loadLocalDoubtStats(): DoubtTopicStat[] {
  return readLocal<DoubtTopicStat[]>(LOCAL_KEYS.doubtStats, []);
}

export function loadCustomAiConfig(): CustomAiConfig | null {
  if (typeof window === 'undefined') return null;
  const raw = readLocal<CustomAiConfig | null>(LOCAL_KEYS.customAiConfig, null);
  if (!raw || typeof raw.apiKey !== 'string' || !raw.apiKey.trim()) return null;
  return {
    apiKey: raw.apiKey.trim(),
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : undefined,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export function saveCustomAiConfig(config: { apiKey: string; model?: string }): CustomAiConfig | null {
  const cleanKey = config.apiKey.trim();
  const cleanModel = config.model?.trim() || undefined;
  if (!cleanKey) {
    clearCustomAiConfig();
    return null;
  }
  const saved: CustomAiConfig = {
    apiKey: cleanKey,
    model: cleanModel,
    updatedAt: new Date().toISOString(),
  };
  writeLocal(LOCAL_KEYS.customAiConfig, saved);
  return saved;
}

export function clearCustomAiConfig(): void {
  try {
    window.localStorage.removeItem(LOCAL_KEYS.customAiConfig);
  } catch {
    // Ignore
  }
}

export function loadCustomGems(): CustomGem[] {
  return readLocal<CustomGem[]>(LOCAL_KEYS.customGems, []);
}

export function saveCustomGems(gems: CustomGem[]): void {
  writeLocal(LOCAL_KEYS.customGems, gems.slice(0, 50));
}

export function loadCustomFormulas(): CustomFormula[] {
  return readLocal<CustomFormula[]>(LOCAL_KEYS.customFormulas, []);
}

export function saveCustomFormulas(formulas: CustomFormula[]): void {
  writeLocal(LOCAL_KEYS.customFormulas, formulas.slice(0, 100));
}

export function loadCustomSources(): CustomSourceLink[] {
  return readLocal<CustomSourceLink[]>(LOCAL_KEYS.customSources, []);
}

export function saveCustomSources(sources: CustomSourceLink[]): void {
  writeLocal(LOCAL_KEYS.customSources, sources.slice(0, 80));
}

export function loadCustomTopics(): string[] {
  return readLocal<string[]>(LOCAL_KEYS.customTopics, []);
}

export function saveCustomTopics(topics: string[]): void {
  const unique = Array.from(
    new Set(topics.map((t) => t.trim()).filter((t) => t.length >= 2 && t.length <= 60))
  );
  writeLocal(LOCAL_KEYS.customTopics, unique.slice(0, 40));
}

export function recordLocalDoubtStat(subject: string, topic: string): DoubtTopicStat[] {
  const cleanSubject = subject.trim() || 'General';
  const cleanTopic = topic.trim() || 'Conceptual Doubt';
  const current = loadLocalDoubtStats();
  const idx = current.findIndex(
    (item) =>
      item.topic.toLowerCase() === cleanTopic.toLowerCase() &&
      item.subject.toLowerCase() === cleanSubject.toLowerCase()
  );
  const now = new Date().toISOString();
  let next: DoubtTopicStat[];
  if (idx >= 0) {
    next = current.map((item, i) =>
      i === idx ? { ...item, count: item.count + 1, lastAskedAt: now } : item
    );
  } else {
    next = [{ subject: cleanSubject, topic: cleanTopic, count: 1, lastAskedAt: now }, ...current];
  }
  next.sort((a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt));
  const trimmed = next.slice(0, 60);
  writeLocal(LOCAL_KEYS.doubtStats, trimmed);
  return trimmed;
}

export function clearLocalState(): void {
  Object.values(LOCAL_KEYS).forEach((k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  });
}

// Firestore Cloud Sync Operations (strictly bounded & owner-scoped)

export async function fetchCloudProfile(uid: string): Promise<StudentProfile | null> {
  if (!db) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      userId: String(d.userId || uid),
      displayName: String(d.displayName || 'Student'),
      email: typeof d.email === 'string' ? d.email : undefined,
      language: d.language === 'hi' || d.language === 'mr' ? d.language : 'en',
      grade: String(d.grade || 'All Levels'),
      board: (d.board as StudentProfile['board']) || 'Maharashtra State Board',
      subjects: Array.isArray(d.subjects) ? d.subjects.slice(0, 16) : ['Mathematics'],
      goal: typeof d.goal === 'string' ? d.goal : '',
      explanationStyle:
        d.explanationStyle === 'detailed' || d.explanationStyle === 'exam'
          ? d.explanationStyle
          : 'simple',
      fontSize: d.fontSize === 'sm' || d.fontSize === 'lg' ? d.fontSize : 'md',
      theme: d.theme === 'dark' ? 'dark' : 'light',
      voiceRate: typeof d.voiceRate === 'number' ? d.voiceRate : 0.95,
      dailyGoalMinutes: typeof d.dailyGoalMinutes === 'number' ? d.dailyGoalMinutes : 45,
      streakDays: typeof d.streakDays === 'number' ? d.streakDays : 0,
      questionsSolved: typeof d.questionsSolved === 'number' ? d.questionsSolved : 0,
      studyMinutes: typeof d.studyMinutes === 'number' ? d.studyMinutes : 0,
      createdAt: toIso(d.createdAt),
      updatedAt: toIso(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertCloudProfile(
  uid: string,
  profile: StudentProfile,
  exists: boolean,
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  const cleanSubjects = profile.subjects
    .map((s) => s.trim().slice(0, 60))
    .filter((s) => s.length >= 1)
    .slice(0, 16);
  const cleanEmail = profile.email?.trim().slice(0, 254);

  const payload = {
    userId: uid,
    displayName: profile.displayName.trim().slice(0, 100) || 'Learner',
    ...(cleanEmail && cleanEmail.length >= 3 ? { email: cleanEmail } : {}),
    language: profile.language,
    grade: profile.grade.trim().slice(0, 40) || 'All Levels',
    board: profile.board,
    subjects: cleanSubjects,
    goal: profile.goal.slice(0, 240),
    explanationStyle: profile.explanationStyle,
    fontSize: profile.fontSize,
    theme: profile.theme,
    voiceRate: Math.max(0.5, Math.min(2, Number(profile.voiceRate) || 0.95)),
    dailyGoalMinutes: Math.max(5, Math.min(720, Math.round(profile.dailyGoalMinutes || 45))),
    streakDays: Math.max(0, Math.round(profile.streakDays || 0)),
    questionsSolved: Math.max(0, Math.round(profile.questionsSolved || 0)),
    studyMinutes: Math.max(0, Math.round(profile.studyMinutes || 0)),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'users', uid);
    const shouldUpdate = exists || (await getDoc(ref)).exists();
    if (shouldUpdate) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

const VALID_NOTE_KINDS = new Set<NoteKind>([
  'note',
  'explanation',
  'flashcard',
  'bookmark',
  'whiteboard',
]);

export async function fetchCloudNotes(uid: string): Promise<SavedNote[]> {
  if (!db) return [];
  const path = `users/${uid}/notes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'notes'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const rawKind = typeof d.kind === 'string' && VALID_NOTE_KINDS.has(d.kind as NoteKind)
        ? (d.kind as NoteKind)
        : 'note';
      return {
        id: docSnap.id,
        userId: String(d.userId || uid),
        title: String(d.title || 'Untitled Note'),
        content: String(d.content || ''),
        subject: String(d.subject || 'General'),
        topic: String(d.topic || ''),
        language: d.language === 'hi' || d.language === 'mr' ? d.language : 'en',
        kind: rawKind,
        offlineSaved: Boolean(d.offlineSaved),
        whiteboardJson: typeof d.whiteboardJson === 'string' ? d.whiteboardJson : undefined,
        createdAt: toIso(d.createdAt),
        updatedAt: toIso(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudNote(uid: string, note: SavedNote, isNew: boolean): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/notes/${note.id}`;
  const wbPayload =
    note.whiteboardJson && note.whiteboardJson.length <= 40000
      ? { whiteboardJson: note.whiteboardJson }
      : {};
  const base = {
    userId: uid,
    title: note.title.trim().slice(0, 160) || 'Untitled Note',
    content: note.content.slice(0, 20000) || ' ',
    subject: note.subject.slice(0, 80) || 'General',
    topic: note.topic.slice(0, 120),
    language: note.language,
    kind: VALID_NOTE_KINDS.has(note.kind) ? note.kind : 'note',
    offlineSaved: Boolean(note.offlineSaved),
    ...wbPayload,
    updatedAt: serverTimestamp(),
  };
  try {
    const noteRef = doc(db, 'users', uid, 'notes', note.id);
    const existsRemotely = !isNew && (await getDoc(noteRef)).exists();
    if (!existsRemotely) {
      await setDoc(noteRef, {
        ...base,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(noteRef, base);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudNote(uid: string, noteId: string): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudQuizzes(uid: string): Promise<QuizAttempt[]> {
  if (!db) return [];
  const path = `users/${uid}/quizAttempts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'quizAttempts'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        userId: String(d.userId || uid),
        subject: String(d.subject || 'General'),
        topic: String(d.topic || 'Mixed'),
        difficulty:
          d.difficulty === 'beginner' || d.difficulty === 'advanced'
            ? d.difficulty
            : 'intermediate',
        language: d.language === 'hi' || d.language === 'mr' ? d.language : 'en',
        score: Number(d.score || 0),
        totalQuestions: Math.max(1, Number(d.totalQuestions || 1)),
        weakTopics: Array.isArray(d.weakTopics) ? d.weakTopics.slice(0, 10) : [],
        createdAt: toIso(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudQuizAttempt(uid: string, attempt: QuizAttempt): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/quizAttempts/${attempt.id}`;
  const cleanWeak = attempt.weakTopics
    .map((t) => t.trim().slice(0, 120))
    .filter((t) => t.length >= 1)
    .slice(0, 10);
  try {
    await setDoc(doc(db, 'users', uid, 'quizAttempts', attempt.id), {
      userId: uid,
      subject: attempt.subject.slice(0, 80) || 'General',
      topic: attempt.topic.slice(0, 120) || 'Mixed',
      difficulty: attempt.difficulty,
      language: attempt.language,
      score: Math.max(0, Math.min(attempt.totalQuestions, Math.round(attempt.score))),
      totalQuestions: Math.max(1, Math.min(100, Math.round(attempt.totalQuestions))),
      weakTopics: cleanWeak,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCloudConversations(uid: string): Promise<Conversation[]> {
  if (!db) return [];
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    const list: Conversation[] = [];
    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      list.push({
        id: docSnap.id,
        userId: String(d.userId || uid),
        title: String(d.title || 'Tutor Session'),
        mode: (d.mode as Conversation['mode']) || 'doubt',
        subject: String(d.subject || 'General'),
        language: d.language === 'hi' || d.language === 'mr' ? d.language : 'en',
        lastMessage: String(d.lastMessage || ''),
        messageCount: Number(d.messageCount || 0),
        messages: [],
        createdAt: toIso(d.createdAt),
        updatedAt: toIso(d.updatedAt),
      });
    }
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchConversationMessages(
  uid: string,
  convId: string,
): Promise<TutorMessage[]> {
  if (!db) return [];
  const path = `users/${uid}/conversations/${convId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', convId, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        role: d.role === 'assistant' ? 'assistant' : 'user',
        content: String(d.content || ''),
        mode: (d.mode as TutorMessage['mode']) || 'doubt',
        language: d.language === 'hi' || d.language === 'mr' ? d.language : 'en',
        createdAt: toIso(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudConversationTurn(
  uid: string,
  conv: Conversation,
  newMessages: TutorMessage[],
  isNewConv: boolean,
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/conversations/${conv.id}`;
  try {
    const batch = writeBatch(db);
    const convRef = doc(db, 'users', uid, 'conversations', conv.id);
    const existsRemotely = !isNewConv && (await getDoc(convRef)).exists();
    if (!existsRemotely) {
      batch.set(convRef, {
        userId: uid,
        title: conv.title.slice(0, 160) || 'Tutor Session',
        mode: conv.mode,
        subject: conv.subject.slice(0, 80) || 'General',
        language: conv.language,
        lastMessage: conv.lastMessage.slice(0, 400),
        messageCount: Math.max(0, Math.min(5000, conv.messageCount)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(convRef, {
        title: conv.title.slice(0, 160) || 'Tutor Session',
        lastMessage: conv.lastMessage.slice(0, 400),
        messageCount: Math.max(0, Math.min(5000, conv.messageCount)),
        updatedAt: serverTimestamp(),
      });
    }
    for (const msg of newMessages) {
      const msgRef = doc(db, 'users', uid, 'conversations', conv.id, 'messages', msg.id);
      batch.set(msgRef, {
        userId: uid,
        role: msg.role,
        content: msg.content.slice(0, 20000) || ' ',
        mode: msg.mode,
        language: msg.language,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudConversation(uid: string, convId: string): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/conversations/${convId}`;
  try {
    const msgQ = query(
      collection(db, 'users', uid, 'conversations', convId, 'messages'),
      where('userId', '==', uid),
      limit(100),
    );
    const msgSnap = await getDocs(msgQ);
    for (const m of msgSnap.docs) {
      await deleteDoc(m.ref);
    }
    await deleteDoc(doc(db, 'users', uid, 'conversations', convId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllCloudUserData(uid: string): Promise<void> {
  if (!db) return;
  const collections = ['notes', 'studyTasks', 'quizAttempts', 'conversations'];
  for (const col of collections) {
    const path = `users/${uid}/${col}`;
    try {
      const q = query(
        collection(db, 'users', uid, col),
        where('userId', '==', uid),
        limit(100),
      );
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        if (col === 'conversations') {
          const msgQ = query(
            collection(db, 'users', uid, 'conversations', docSnap.id, 'messages'),
            where('userId', '==', uid),
            limit(100),
          );
          const msgSnap = await getDocs(msgQ);
          for (const m of msgSnap.docs) {
            await deleteDoc(m.ref);
          }
        }
        await deleteDoc(docSnap.ref);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
