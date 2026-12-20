import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  BarChart3,
  Bookmark,
  Compass,
  Download,
  FlaskConical,
  KeyRound,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  PanelRight,
  Plus,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import { buildApiHeaders } from './lib/authToken';
import {
  clearLocalState,
  createDefaultProfile,
  deleteAllCloudUserData,
  deleteCloudConversation,
  deleteCloudNote,
  fetchCloudConversations,
  fetchCloudNotes,
  fetchCloudProfile,
  fetchCloudQuizzes,
  fetchConversationMessages,
  loadCustomGems,
  loadLocalDoubtStats,
  loadLocalState,
  loadLocalWhiteboardMap,
  loadProfileExtras,
  loadStarredConvIds,
  recordLocalDoubtStat,
  safeId,
  saveCloudConversationTurn,
  saveCloudNote,
  saveCloudQuizAttempt,
  saveCustomGems,
  saveLocalConversations,
  saveLocalNotes,
  saveLocalProfile,
  saveLocalQuizzes,
  saveLocalWhiteboardMap,
  saveProfileExtras,
  saveStarredConvIds,
  upsertCloudProfile,
} from './lib/storage';
import {
  parseShareableAnswerParam,
  type SharedAnswerPayload,
} from './utils/shareLink';
import type {
  Conversation,
  CustomGem,
  DoubtTopicStat,
  Language,
  LearningMode,
  NavTab,
  NoteKind,
  QuizAttempt,
  SavedNote,
  StudentProfile,
  ThemeMode,
  TutorMessage,
  UsageQuotaStatus,
} from './types/app';
import type { WhiteboardScene } from './types/whiteboard';
import { applyThemeToDocument, THEME_STORAGE_KEY, ThemeToggle } from './components/ThemeToggle';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingModal } from './components/OnboardingModal';
import { TutorView } from './components/TutorView';
import { VidyaMitraLogoMark } from './components/VidyaMitraLogo';
import { PixelAvatar } from './components/PixelAvatar';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const HomeView = lazy(() =>
  import('./components/HomeView').then((m) => ({ default: m.HomeView }))
);
const PracticeToolsView = lazy(() =>
  import('./components/PracticeToolsView').then((m) => ({ default: m.PracticeToolsView }))
);
const SavedContentView = lazy(() =>
  import('./components/SavedContentView').then((m) => ({ default: m.SavedContentView }))
);
const LearningView = lazy(() =>
  import('./components/LearningView').then((m) => ({ default: m.LearningView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved =
      window.localStorage.getItem(THEME_STORAGE_KEY) ||
      window.localStorage.getItem('veyralabs_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore
  }
  if (window.matchMedia?.('(prefers-color-scheme: light)').matches) return 'light';
  return 'dark';
}

function getInitialSharedAnswer(): SharedAnswerPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const param = new URLSearchParams(window.location.search).get('share');
    return parseShareableAnswerParam(param);
  } catch {
    return null;
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  // Launch directly into Gemini Chat experience
  const [activeTab, setActiveTab] = useState<NavTab>('tutor');
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [canvasOpen, setCanvasOpen] = useState<boolean>(false);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [cloudProfileExists, setCloudProfileExists] = useState(false);

  const [profile, setProfile] = useState<StudentProfile>(() => {
    const local = loadLocalState().profile;
    const extras = loadProfileExtras();
    return {
      ...local,
      grade: local.grade === 'Class 10' ? 'All Levels' : local.grade,
      avatarId: extras.avatarId || local.avatarId || 'owl',
      interests:
        extras.interests || local.interests || ['Mathematics', 'Physics', 'Geometry & Visuals'],
      onboardingDone: extras.onboardingDone || Boolean(local.onboardingDone),
      email: local.email || extras.localEmail,
    };
  });

  const [sharedAnswer, setSharedAnswer] = useState<SharedAnswerPayload | null>(
    getInitialSharedAnswer
  );

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    // Skip onboarding modal if visitor opened a shared answer link
    if (getInitialSharedAnswer()) return false;
    const extras = loadProfileExtras();
    return !extras.onboardingDone;
  });

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const starredSet = new Set(loadStarredConvIds());
    return loadLocalState().conversations.map((c) => ({
      ...c,
      starred: Boolean(c.starred || starredSet.has(c.id)),
    }));
  });
  // Start on a clean New Chat welcome screen like Gemini App
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStarredOnly, setHistoryStarredOnly] = useState(false);

  const [notes, setNotes] = useState<SavedNote[]>(() => loadLocalState().notes);
  const [whiteboardMap, setWhiteboardMap] = useState<Record<string, string>>(() =>
    loadLocalWhiteboardMap()
  );
  const [quizzes, setQuizzes] = useState<QuizAttempt[]>(() => loadLocalState().quizzes);
  const [doubtStats, setDoubtStats] = useState<DoubtTopicStat[]>(() => loadLocalDoubtStats());
  const [customGems, setCustomGems] = useState<CustomGem[]>(() => loadCustomGems());
  const [customAiNonce, setCustomAiNonce] = useState(0);

  const [quota, setQuota] = useState<UsageQuotaStatus | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.matchMedia?.('(display-mode: standalone)').matches);
  });

  const [pendingTutorPrompt, setPendingTutorPrompt] = useState<{
    text: string;
    mode: LearningMode;
    language?: Language;
    nonce: number;
    openWhiteboard?: boolean;
    customGem?: CustomGem;
  } | null>(null);

  const [pendingPracticeTopic, setPendingPracticeTopic] = useState<{
    subject: string;
    topic: string;
    nonce: number;
  } | null>(null);

  // Sync theme to <html>, <meta>, and localStorage
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Online / offline listeners
  useEffect(() => {
    const up = () => setIsOnline(true);
    const down = () => setIsOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  // PWA installability listener
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsStandalonePwa(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Fetch daily AI usage quota on boot & whenever auth state changes
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    (async () => {
      try {
        const headers = await buildApiHeaders();
        const res = await fetch('/api/usage', { headers });
        if (!res.ok) return;
        const data = (await res.json()) as UsageQuotaStatus;
        if (!cancelled && typeof data.limit === 'number') {
          setQuota(data);
        }
      } catch {
        // Ignore gracefully if offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser, isOnline, customAiNonce]);

  // Firebase Auth listener & cloud sync
  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setCloudProfileExists(false);
        return;
      }

      try {
        const extras = loadProfileExtras();
        const remote = await fetchCloudProfile(user.uid);
        if (remote) {
          setCloudProfileExists(true);
          setProfile((prev) => {
            const merged: StudentProfile = {
              ...remote,
              questionsSolved: Math.max(prev.questionsSolved, remote.questionsSolved),
              streakDays: Math.max(prev.streakDays, remote.streakDays),
              avatarId: extras.avatarId || 'owl',
              interests: extras.interests,
              onboardingDone: extras.onboardingDone,
              email: remote.email || user.email || extras.localEmail,
            };
            saveLocalProfile(merged);
            return merged;
          });
        } else {
          setCloudProfileExists(false);
          setProfile((prev) => {
            const next: StudentProfile = {
              ...prev,
              userId: user.uid,
              displayName: user.displayName || prev.displayName,
              email: user.email || prev.email,
            };
            saveLocalProfile(next);
            return next;
          });
        }

        const [remoteNotes, remoteQuizzes, remoteConvs] = await Promise.all([
          fetchCloudNotes(user.uid).catch(() => null),
          fetchCloudQuizzes(user.uid).catch(() => null),
          fetchCloudConversations(user.uid).catch(() => null),
        ]);
        if (remoteNotes && remoteNotes.length > 0) {
          setNotes((prev) => {
            const mergedMap = new Map<string, SavedNote>();
            [...prev, ...remoteNotes].forEach((n) => mergedMap.set(n.id, n));
            const list = Array.from(mergedMap.values()).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt)
            );
            saveLocalNotes(list);
            return list;
          });
        }
        if (remoteQuizzes) {
          setQuizzes(remoteQuizzes);
          saveLocalQuizzes(remoteQuizzes);
        }
        if (remoteConvs && remoteConvs.length > 0) {
          const starredSet = new Set(loadStarredConvIds());
          setConversations((prev) => {
            const localMap = new Map(prev.map((p) => [p.id, p]));
            const mergedMap = new Map<string, Conversation>();
            prev.forEach((p) => mergedMap.set(p.id, p));
            remoteConvs.forEach((c) => {
              const localExisting = localMap.get(c.id);
              mergedMap.set(c.id, {
                ...c,
                topic: c.topic || localExisting?.topic,
                messages:
                  c.messages.length > 0 ? c.messages : localExisting?.messages || [],
                starred: Boolean(localExisting?.starred || starredSet.has(c.id)),
              });
            });
            const list = Array.from(mergedMap.values()).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt)
            );
            saveLocalConversations(list);
            return list;
          });
        }
      } catch {
        // Keep local state gracefully if offline
      }
    });
    return () => unsub();
  }, []);

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredInstallPrompt(null);
      }
    } catch {
      // Ignore user cancellation
    }
  };

  const handleDismissSharedAnswer = () => {
    setSharedAnswer(null);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('share');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      } catch {
        // Ignore
      }
    }
  };

  const handleToggleTheme = (next: ThemeMode) => {
    setTheme(next);
    setProfile((prev) => {
      const updated = { ...prev, theme: next, updatedAt: new Date().toISOString() };
      saveLocalProfile(updated);
      return updated;
    });
  };

  const handleGoogleSignIn = async () => {
    const user = await signInWithGoogle();
    if (user) {
      setProfile((prev) => ({
        ...prev,
        userId: user.uid,
        displayName: user.displayName || prev.displayName,
        email: user.email || prev.email,
      }));
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const handleUpdateProfile = async (updates: Partial<StudentProfile>) => {
    const next: StudentProfile = {
      ...profile,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    setProfile(next);
    saveLocalProfile(next);
    saveProfileExtras({
      avatarId: next.avatarId || 'owl',
      interests: next.interests || [],
      onboardingDone: Boolean(next.onboardingDone),
      localEmail: next.email,
    });
    if (authUser) {
      await upsertCloudProfile(authUser.uid, next, cloudProfileExists)
        .then(() => setCloudProfileExists(true))
        .catch(() => {});
    }
  };

  const handleOnboardingComplete = async (updates: {
    displayName: string;
    email?: string;
    grade: string;
    goal: string;
    avatarId: string;
    interests: string[];
  }) => {
    await handleUpdateProfile({
      ...updates,
      onboardingDone: true,
    });
    setShowOnboarding(false);
  };

  const handleSkipOnboarding = () => {
    saveProfileExtras({
      avatarId: profile.avatarId || 'owl',
      interests: profile.interests || ['Mathematics', 'Physics', 'Geometry & Visuals'],
      onboardingDone: true,
      localEmail: profile.email,
    });
    setProfile((prev) => ({ ...prev, onboardingDone: true }));
    setShowOnboarding(false);
  };

  const handleStartNewChat = () => {
    setActiveConvId(null);
    setActiveTab('tutor');
    setMobileMenuOpen(false);
  };

  const handleToggleCanvas = (nextOpen: boolean) => {
    setCanvasOpen(nextOpen);
    if (nextOpen && typeof window !== 'undefined' && window.innerWidth < 1360) {
      setSidebarExpanded(false);
    }
  };

  const handlePersistTurn = async (
    conv: Conversation,
    newMessages: TutorMessage[],
    isNewConv: boolean
  ) => {
    setConversations((prev) => {
      const existing = prev.find((c) => c.id === conv.id);
      const mergedConv: Conversation = {
        ...conv,
        starred: conv.starred ?? existing?.starred ?? false,
      };
      const rest = prev.filter((c) => c.id !== conv.id);
      const next = [mergedConv, ...rest];
      saveLocalConversations(next);
      return next;
    });
    setActiveConvId(conv.id);
    if (authUser) {
      await saveCloudConversationTurn(authUser.uid, conv, newMessages, isNewConv).catch(() => {});
    }
  };

  const handleToggleStarConversation = (convId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setConversations((prev) => {
      const next = prev.map((c) =>
        c.id === convId ? { ...c, starred: !c.starred } : c
      );
      saveLocalConversations(next);
      saveStarredConvIds(next.filter((c) => c.starred).map((c) => c.id));
      return next;
    });
  };

  const handleSelectConversation = async (convId: string) => {
    setActiveConvId(convId);
    setActiveTab('tutor');
    setMobileMenuOpen(false);
    const existing = conversations.find((c) => c.id === convId);
    if (authUser && existing && existing.messages.length === 0) {
      const msgs = await fetchConversationMessages(authUser.uid, convId).catch(() => []);
      if (msgs.length > 0) {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, messages: msgs } : c))
        );
      }
    }
  };

  const handleDeleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== convId);
      saveLocalConversations(next);
      saveStarredConvIds(next.filter((c) => c.starred).map((c) => c.id));
      return next;
    });
    if (activeConvId === convId) {
      setActiveConvId(null);
    }
    if (authUser) {
      await deleteCloudConversation(authUser.uid, convId).catch(() => {});
    }
  };

  const handleSaveNote = async (input: {
    id?: string;
    title: string;
    content: string;
    subject: string;
    topic: string;
    kind: NoteKind;
    offlineSaved: boolean;
    whiteboardScene?: WhiteboardScene;
  }) => {
    const now = new Date().toISOString();
    const id = input.id || safeId('note');
    const wbJson = input.whiteboardScene ? JSON.stringify(input.whiteboardScene) : undefined;
    const note: SavedNote = {
      id,
      userId: profile.userId,
      title: input.title,
      content: input.content,
      subject: input.subject,
      topic: input.topic,
      language: profile.language,
      kind: input.kind,
      offlineSaved: input.offlineSaved,
      whiteboardJson: wbJson,
      createdAt: now,
      updatedAt: now,
    };

    setNotes((prev) => {
      const next = [note, ...prev.filter((n) => n.id !== id)];
      saveLocalNotes(next);
      return next;
    });

    if (wbJson) {
      setWhiteboardMap((prev) => {
        const next = { ...prev, [id]: wbJson };
        saveLocalWhiteboardMap(next);
        return next;
      });
    }

    if (authUser) {
      await saveCloudNote(authUser.uid, note, !input.id).catch(() => {});
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== noteId);
      saveLocalNotes(next);
      return next;
    });
    if (authUser) {
      await deleteCloudNote(authUser.uid, noteId).catch(() => {});
    }
  };

  const handleSaveQuizAttempt = async (attempt: QuizAttempt) => {
    setQuizzes((prev) => {
      const next = [attempt, ...prev];
      saveLocalQuizzes(next);
      return next;
    });
    setProfile((prev) => {
      const next = {
        ...prev,
        questionsSolved: prev.questionsSolved + attempt.totalQuestions,
        streakDays: Math.max(1, prev.streakDays),
      };
      saveLocalProfile(next);
      return next;
    });
    if (authUser) {
      await saveCloudQuizAttempt(authUser.uid, attempt).catch(() => {});
    }
  };

  const handleDeleteAllData = async () => {
    clearLocalState();
    if (authUser) {
      await deleteAllCloudUserData(authUser.uid).catch(() => {});
    }
    const fresh = createDefaultProfile(authUser?.uid || 'guest');
    setProfile(fresh);
    setConversations([]);
    setNotes([]);
    setWhiteboardMap({});
    setQuizzes([]);
    setDoubtStats([]);
    setCustomGems([]);
    setCustomAiNonce((n) => n + 1);
    setActiveConvId(null);
    setShowOnboarding(true);
  };

  const filteredSidebarConversations = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return [...conversations]
      .filter((c) => {
        if (historyStarredOnly && !c.starred) return false;
        if (!q) return true;
        const inMeta =
          c.title.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q) ||
          (c.topic || '').toLowerCase().includes(q) ||
          c.lastMessage.toLowerCase().includes(q);
        if (inMeta) return true;
        return c.messages.some((m) => m.content.toLowerCase().includes(q));
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.starred)) - Number(Boolean(a.starred)) ||
          b.updatedAt.localeCompare(a.updatedAt)
      );
  }, [conversations, historySearch, historyStarredOnly]);

  const activeConversation = conversations.find((c) => c.id === activeConvId) || null;
  const fontScaleClass =
    profile.fontSize === 'sm'
      ? 'font-scale-sm'
      : profile.fontSize === 'lg'
        ? 'font-scale-lg'
        : 'font-scale-md';

  const starredCount = conversations.filter((c) => c.starred).length;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof Sparkles;
    badge?: number;
  }> = [
    { id: 'tutor', label: 'VidyaMitra Chat', icon: Sparkles },
    { id: 'home', label: 'Explore Gems', icon: Compass },
    { id: 'practice', label: 'Practice & STEM Lab', icon: FlaskConical },
    {
      id: 'saved',
      label: 'Saved Vault',
      icon: Bookmark,
      badge: notes.length + starredCount || undefined,
    },
    { id: 'learning', label: 'Weak-Topic Analytics', icon: BarChart3 },
  ];

  const renderSidebarContent = (expanded: boolean, isMobileDrawer = false) => (
    <div className="flex flex-col h-full select-none py-3 px-3">
      {/* Top Hamburger Menu Row (Exact Gemini Top-Left Icon Placement) */}
      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          onClick={() => {
            if (isMobileDrawer) setMobileMenuOpen(false);
            else setSidebarExpanded((v) => !v);
          }}
          className="gemini-icon-btn"
          aria-label={isMobileDrawer ? 'Close navigation menu' : expanded ? 'Collapse menu' : 'Expand menu'}
          title={isMobileDrawer ? 'Close menu' : expanded ? 'Collapse menu' : 'Expand menu'}
        >
          {isMobileDrawer ? (
            <X className="w-5 h-5" strokeWidth={2} />
          ) : (
            <Menu className="w-5 h-5" strokeWidth={2} />
          )}
        </button>

        {expanded && isMobileDrawer && (
          <span
            className="text-sm font-semibold pr-2"
            style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}
          >
            VidyaMitra
          </span>
        )}
      </div>

      {/* "+ New chat" Pill Button (Exact Gemini Placement right below Menu) */}
      <div className="mb-3.5">
        <button
          type="button"
          onClick={handleStartNewChat}
          title="New chat"
          className={`flex items-center rounded-full transition-colors cursor-pointer ${
            expanded ? 'gap-3 px-3.5 h-10 w-fit pr-5' : 'justify-center w-10 h-10'
          }`}
          style={{
            background: 'var(--pill)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border)',
          }}
        >
          <Plus className="w-[18px] h-[18px] shrink-0" strokeWidth={2.2} />
          {expanded && <span className="text-[13.5px] font-medium whitespace-nowrap">New chat</span>}
        </button>
      </div>

      {/* Gems & Study Sections */}
      <nav className="space-y-0.5" aria-label="Workspace sections">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isCurrent = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              title={item.label}
              aria-current={isCurrent ? 'page' : undefined}
              className={`w-full flex items-center rounded-full transition-colors cursor-pointer ${
                expanded ? 'justify-between px-3.5 h-9.5' : 'justify-center w-10 h-10 mx-auto'
              }`}
              style={{
                background: isCurrent ? 'var(--selected)' : 'transparent',
                color: isCurrent ? 'var(--selected-fg)' : 'var(--text-secondary)',
                fontWeight: isCurrent ? 600 : 500,
              }}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
                {expanded && <span className="text-[13px] truncate">{item.label}</span>}
              </span>

              {expanded && item.badge ? (
                <span
                  className="px-2 py-0.5 text-[10.5px] rounded-full tabular-nums font-semibold"
                  style={{
                    background: 'var(--card-hover)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Searchable Doubt History + Starred Bookmarks */}
      {expanded && (
        <div className="mt-4 flex-1 min-h-0 flex flex-col">
          <div className="px-2 mb-1.5 flex items-center justify-between gap-2">
            <span
              className="text-[11.5px] font-semibold tracking-wide"
              style={{ color: 'var(--text-muted)' }}
            >
              Doubt History
            </span>
            <button
              type="button"
              onClick={() => setHistoryStarredOnly((v) => !v)}
              aria-pressed={historyStarredOnly}
              title={historyStarredOnly ? 'Show all doubts' : 'Filter starred doubts'}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                background: historyStarredOnly ? 'var(--selected)' : 'transparent',
                color: historyStarredOnly ? 'var(--gold)' : 'var(--text-muted)',
              }}
            >
              <Star className={`w-3 h-3 ${historyStarredOnly ? 'fill-current' : ''}`} />
              <span>Starred</span>
            </button>
          </div>

          {/* Search Doubts Input */}
          <div className="px-1.5 mb-2 relative">
            <span
              className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center"
              style={{ color: 'var(--text-muted)' }}
            >
              <Search className="w-3.5 h-3.5" />
            </span>
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search past doubts..."
              aria-label="Search past doubts"
              className="w-full h-8 pl-8 pr-7 rounded-full text-[12px] outline-none transition-colors"
              style={{
                background: 'var(--page)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border)',
              }}
            />
            {historySearch && (
              <button
                type="button"
                onClick={() => setHistorySearch('')}
                aria-label="Clear doubt search"
                className="absolute inset-y-0 right-3 my-auto w-5 h-5 rounded-full inline-flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
            {filteredSidebarConversations.length === 0 ? (
              <p className="px-3 py-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {historySearch || historyStarredOnly
                  ? 'No matching doubts found.'
                  : 'Your past doubts will appear here.'}
              </p>
            ) : (
              filteredSidebarConversations.map((conv) => {
                const selected = activeTab === 'tutor' && activeConvId === conv.id;
                return (
                  <div
                    key={conv.id}
                    onClick={() => void handleSelectConversation(conv.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void handleSelectConversation(conv.id);
                      }
                    }}
                    className="group flex items-center justify-between gap-1.5 px-3 h-9 rounded-full cursor-pointer transition-colors"
                    style={{
                      background: selected ? 'var(--selected)' : 'transparent',
                      color: selected ? 'var(--selected-fg)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-80" strokeWidth={1.9} />
                      <span className="text-[12.5px] truncate">{conv.title}</span>
                    </span>
                    <span className="inline-flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleToggleStarConversation(conv.id, e)}
                        aria-label={conv.starred ? `Unstar ${conv.title}` : `Star ${conv.title}`}
                        title={conv.starred ? 'Starred doubt' : 'Star doubt'}
                        className={`${
                          conv.starred
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                        } w-6 h-6 rounded-full inline-flex items-center justify-center transition-opacity hover:bg-black/10 dark:hover:bg-white/10`}
                        style={{ color: conv.starred ? 'var(--gold)' : 'var(--text-muted)' }}
                      >
                        <Star className={`w-3.5 h-3.5 ${conv.starred ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => void handleDeleteConversation(conv.id, e)}
                        aria-label={`Delete chat ${conv.title}`}
                        title="Delete chat"
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-full inline-flex items-center justify-center transition-opacity hover:bg-black/10 dark:hover:bg-white/10"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {!expanded && <div className="flex-1" />}

      {/* Bottom Settings, Daily AI Quota & Theme Section */}
      <div className="pt-2.5 mt-2 space-y-1" style={{ borderTop: '1px solid var(--border)' }}>
        {expanded && quota && (
          <div
            className="mx-1 mb-1.5 px-3 py-2 rounded-2xl space-y-1.5"
            style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
          >
            {quota.tier === 'custom_key' ? (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--success)' }}>
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Own API Key</span>
                </span>
                <span className="font-semibold" style={{ color: 'var(--success)' }}>
                  Unlimited
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Daily AI Credits
                  </span>
                  <span style={{ color: quota.remaining <= 3 ? 'var(--danger)' : 'var(--accent)' }}>
                    {quota.remaining}/{quota.limit} left
                  </span>
                </div>
                <div
                  className="h-1.5 w-full rounded-full overflow-hidden"
                  style={{ background: 'var(--sidebar)' }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((quota.used / Math.max(1, quota.limit)) * 100))}%`,
                      background: quota.remaining <= 3 ? 'var(--danger)' : 'var(--accent)',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-1 pt-0.5 text-[11px] font-medium">
                  {!authUser ? (
                    <button
                      type="button"
                      onClick={() => void handleGoogleSignIn()}
                      className="inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      <LogIn className="w-3 h-3" />
                      <span>Sign in (60/d)</span>
                    </button>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>Signed in</span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('profile');
                      setMobileMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                    title="Add your own Gemini API key anytime"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Use Own Key</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => handleToggleTheme(theme === 'dark' ? 'light' : 'dark')}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className={`w-full flex items-center rounded-full transition-colors cursor-pointer ${
            expanded ? 'gap-3 px-3.5 h-9.5' : 'justify-center w-10 h-10 mx-auto'
          }`}
          style={{ color: 'var(--text-secondary)' }}
        >
          {theme === 'dark' ? (
            <Sun className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
          ) : (
            <Moon className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
          )}
          {expanded && (
            <span className="text-[13px] font-medium truncate">
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('profile');
            setMobileMenuOpen(false);
          }}
          title="Settings & profile"
          className={`w-full flex items-center rounded-full transition-colors cursor-pointer ${
            expanded ? 'gap-3 px-3.5 h-9.5' : 'justify-center w-10 h-10 mx-auto'
          }`}
          style={{
            background: activeTab === 'profile' ? 'var(--selected)' : 'transparent',
            color: activeTab === 'profile' ? 'var(--selected-fg)' : 'var(--text-secondary)',
          }}
        >
          <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
          {expanded && <span className="text-[13px] font-medium truncate">Settings &amp; profile</span>}
        </button>

        {expanded && (
          <div className="px-3.5 pt-1 flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: isOnline ? 'var(--success)' : 'var(--warning)' }}
            />
            <span className="truncate">
              {isOnline ? `${profile.grade} · Live AI` : 'Offline mode · Local tools'}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <ErrorBoundary>
      {showOnboarding && (
        <OnboardingModal
          profile={profile}
          authUser={authUser}
          onGoogleSignIn={handleGoogleSignIn}
          onComplete={handleOnboardingComplete}
          onSkip={handleSkipOnboarding}
        />
      )}

      <div
        className={`h-screen overflow-hidden flex ${fontScaleClass}`}
        style={{ background: 'var(--page)', color: 'var(--text-primary)' }}
      >
        {/* Desktop Collapsible Gemini Rail */}
        <aside
          className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out print:hidden ${
            sidebarExpanded ? 'w-[276px]' : 'w-[68px]'
          }`}
          style={{
            background: 'var(--sidebar)',
            borderRight: '1px solid var(--border)',
          }}
        >
          {renderSidebarContent(sidebarExpanded, false)}
        </aside>

        {/* Mobile Drawer Backdrop + Slide-Over Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
            <div
              className="fixed inset-0"
              style={{ background: 'var(--overlay)' }}
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside
              className="relative z-10 w-[286px] max-w-[85vw] h-full shadow-2xl"
              style={{
                background: 'var(--sidebar)',
                borderRight: '1px solid var(--border)',
              }}
            >
              {renderSidebarContent(true, true)}
            </aside>
          </div>
        )}

        {/* Main Gemini Content Column */}
        <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">
          {/* Top Gemini Header Bar */}
          <header
            className="sticky top-0 z-30 h-14 px-3 sm:px-5 flex items-center justify-between gap-3 print:hidden"
            style={{
              background: 'var(--page)',
            }}
          >
            {/* Left: Mobile Menu Icon + Single Gemini Model Header */}
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="gemini-icon-btn lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" strokeWidth={2} />
              </button>

              <button
                type="button"
                onClick={handleStartNewChat}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                title="VidyaMitra · Gemini 3.8 Flash"
              >
                <VidyaMitraLogoMark px={22} />
                <span
                  className="text-[17px] font-semibold tracking-tight"
                  style={{ fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}
                >
                  VidyaMitra
                </span>
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                  style={{ background: 'var(--pill)', color: 'var(--text-secondary)' }}
                >
                  3.8 Flash
                </span>
              </button>
            </div>

            {/* Right: PWA Install + Canvas Toggle + Mobile New Chat + Theme Toggle + Far-Right User Avatar */}
            <div className="flex items-center gap-1.5 shrink-0">
              {deferredInstallPrompt && !isStandalonePwa && (
                <button
                  type="button"
                  onClick={() => void handleInstallPwa()}
                  className="gemini-chip"
                  title="Install VidyaMitra App for offline access"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={2} />
                  <span className="hidden md:inline">Install App</span>
                </button>
              )}

              {activeTab === 'tutor' && (
                <button
                  type="button"
                  onClick={() => handleToggleCanvas(!canvasOpen)}
                  className={`gemini-chip ${canvasOpen ? 'gemini-chip-active' : ''}`}
                  title={canvasOpen ? 'Hide Whiteboard Canvas' : 'Open Whiteboard & Sim Canvas'}
                >
                  <PanelRight className="w-4 h-4" strokeWidth={2} />
                  <span className="hidden sm:inline">Canvas</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleStartNewChat}
                className="gemini-icon-btn lg:hidden"
                aria-label="New chat"
                title="New chat"
              >
                <SquarePen className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>

              <ThemeToggle theme={theme} onToggle={handleToggleTheme} />

              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="ml-0.5 rounded-full p-0.5 transition-transform hover:scale-105 cursor-pointer"
                aria-label="Account and learner profile"
                title={`${profile.displayName} · Profile & Settings`}
              >
                <PixelAvatar avatarId={profile.avatarId || 'owl'} size={34} animated />
              </button>
            </div>
          </header>

          {/* Main Workspace Body */}
          <main
            id="main-content"
            className={`flex-1 flex flex-col min-h-0 ${
              activeTab === 'tutor' ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            <Suspense
              fallback={
                <div
                  className="flex-1 flex items-center justify-center p-8 text-sm"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Loading workspace...
                </div>
              }
            >
              {activeTab === 'tutor' && (
                <TutorView
                  profile={profile}
                  conversations={conversations}
                  activeConversation={activeConversation}
                  notes={notes}
                  customGems={customGems}
                  isOnline={isOnline}
                  canvasOpen={canvasOpen}
                  onToggleCanvas={handleToggleCanvas}
                  sharedAnswer={sharedAnswer}
                  onDismissSharedAnswer={handleDismissSharedAnswer}
                  initialPrompt={pendingTutorPrompt}
                  onSelectConversation={(id) => void handleSelectConversation(id)}
                  onNewConversation={handleStartNewChat}
                  onPersistTurn={handlePersistTurn}
                  onSaveNote={handleSaveNote}
                  onOpenSavedVault={() => setActiveTab('saved')}
                  onOpenGemsExplorer={() => setActiveTab('home')}
                  onQuotaUpdate={setQuota}
                  onQuestionSolved={(subject, topic) => {
                    setDoubtStats(recordLocalDoubtStat(subject, topic));
                    setProfile((prev) => {
                      const next = {
                        ...prev,
                        questionsSolved: prev.questionsSolved + 1,
                        streakDays: Math.max(1, prev.streakDays),
                      };
                      saveLocalProfile(next);
                      return next;
                    });
                  }}
                />
              )}

              {activeTab === 'home' && (
                <HomeView
                  profile={profile}
                  isOnline={isOnline}
                  savedCount={notes.length}
                  quizCount={quizzes.length}
                  customGems={customGems}
                  onUpsertCustomGem={(gem) => {
                    setCustomGems((prev) => {
                      const next = [gem, ...prev.filter((g) => g.id !== gem.id)];
                      saveCustomGems(next);
                      return next;
                    });
                  }}
                  onDeleteCustomGem={(gemId) => {
                    setCustomGems((prev) => {
                      const next = prev.filter((g) => g.id !== gemId);
                      saveCustomGems(next);
                      return next;
                    });
                  }}
                  onStartTutorPrompt={(text, mode, language, openWhiteboard, customGem) => {
                    if (openWhiteboard) handleToggleCanvas(true);
                    setPendingTutorPrompt({
                      text,
                      mode,
                      language,
                      nonce: Date.now(),
                      openWhiteboard,
                      customGem,
                    });
                    setActiveTab('tutor');
                  }}
                  onNavigate={setActiveTab}
                  onEditProfile={() => setShowOnboarding(true)}
                />
              )}

              {activeTab === 'practice' && (
                <PracticeToolsView
                  profile={profile}
                  isOnline={isOnline}
                  initialTopic={pendingPracticeTopic}
                  onSaveQuizAttempt={handleSaveQuizAttempt}
                  onQuotaUpdate={setQuota}
                  onSaveNote={async (title, content, subject) => {
                    await handleSaveNote({
                      title,
                      content,
                      subject,
                      topic: 'Practice Tool Output',
                      kind: 'note',
                      offlineSaved: true,
                    });
                  }}
                />
              )}

              {activeTab === 'saved' && (
                <SavedContentView
                  notes={notes}
                  conversations={conversations}
                  language={profile.language}
                  whiteboardMap={whiteboardMap}
                  onSaveNote={handleSaveNote}
                  onDeleteNote={handleDeleteNote}
                  onOpenInTutor={(prompt) => {
                    setPendingTutorPrompt({ text: prompt, mode: 'doubt', nonce: Date.now() });
                    setActiveTab('tutor');
                  }}
                  onSelectConversation={(id) => void handleSelectConversation(id)}
                  onToggleStarConversation={(id) => handleToggleStarConversation(id)}
                />
              )}

              {activeTab === 'learning' && (
                <LearningView
                  profile={profile}
                  quizzes={quizzes}
                  conversations={conversations}
                  notes={notes}
                  doubtStats={doubtStats}
                  onPracticeTopic={(subject, topic) => {
                    setPendingPracticeTopic({ subject, topic, nonce: Date.now() });
                    setActiveTab('practice');
                  }}
                  onTeachTopic={(subject, topic) => {
                    setPendingTutorPrompt({
                      text: `Explain ${topic} in ${subject} from zero in very simple step-by-step language with an example.`,
                      mode: 'zero',
                      nonce: Date.now(),
                    });
                    setActiveTab('tutor');
                  }}
                  onResumeConversation={(id) => {
                    void handleSelectConversation(id);
                  }}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileView
                  profile={profile}
                  theme={theme}
                  authUser={authUser}
                  quota={quota}
                  canInstallPwa={Boolean(deferredInstallPrompt)}
                  isStandalonePwa={isStandalonePwa}
                  onInstallPwa={handleInstallPwa}
                  onUpdateProfile={handleUpdateProfile}
                  onCustomAiConfigChange={() => setCustomAiNonce((n) => n + 1)}
                  onToggleTheme={handleToggleTheme}
                  onSignIn={handleGoogleSignIn}
                  onSignOut={handleSignOut}
                  onDeleteAllData={handleDeleteAllData}
                />
              )}
            </Suspense>
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}
