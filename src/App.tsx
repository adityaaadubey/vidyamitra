import { lazy, Suspense, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  BarChart3,
  Bookmark,
  Compass,
  FlaskConical,
  Menu,
  MessageSquare,
  Moon,
  PanelRight,
  Plus,
  Settings,
  Sparkles,
  SquarePen,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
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
  loadLocalState,
  loadLocalWhiteboardMap,
  loadProfileExtras,
  safeId,
  saveCloudConversationTurn,
  saveCloudNote,
  saveCloudQuizAttempt,
  saveLocalConversations,
  saveLocalNotes,
  saveLocalProfile,
  saveLocalQuizzes,
  saveLocalWhiteboardMap,
  saveProfileExtras,
  upsertCloudProfile,
} from './lib/storage';
import type {
  Conversation,
  Language,
  LearningMode,
  NavTab,
  NoteKind,
  QuizAttempt,
  SavedNote,
  StudentProfile,
  ThemeMode,
  TutorMessage,
} from './types/app';
import type { WhiteboardScene } from './types/whiteboard';
import { applyThemeToDocument, THEME_STORAGE_KEY, ThemeToggle } from './components/ThemeToggle';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingModal } from './components/OnboardingModal';
import { TutorView } from './components/TutorView';
import { VidyaMitraLogoMark } from './components/VidyaMitraLogo';
import { PixelAvatar } from './components/PixelAvatar';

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

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    const extras = loadProfileExtras();
    return !extras.onboardingDone;
  });

  const [conversations, setConversations] = useState<Conversation[]>(
    () => loadLocalState().conversations
  );
  // Start on a clean New Chat welcome screen like Gemini App
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [notes, setNotes] = useState<SavedNote[]>(() => loadLocalState().notes);
  const [whiteboardMap, setWhiteboardMap] = useState<Record<string, string>>(() =>
    loadLocalWhiteboardMap()
  );
  const [quizzes, setQuizzes] = useState<QuizAttempt[]>(() => loadLocalState().quizzes);

  const [pendingTutorPrompt, setPendingTutorPrompt] = useState<{
    text: string;
    mode: LearningMode;
    language?: Language;
    nonce: number;
    openWhiteboard?: boolean;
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
          const merged: StudentProfile = {
            ...remote,
            avatarId: extras.avatarId || 'owl',
            interests: extras.interests,
            onboardingDone: extras.onboardingDone,
            email: remote.email || user.email || extras.localEmail,
          };
          setProfile(merged);
          saveLocalProfile(merged);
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
          setConversations(remoteConvs);
          saveLocalConversations(remoteConvs);
        }
      } catch {
        // Keep local state gracefully if offline
      }
    });
    return () => unsub();
  }, []);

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
      await upsertCloudProfile(authUser.uid, next, cloudProfileExists).catch(() => {});
      setCloudProfileExists(true);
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
      const rest = prev.filter((c) => c.id !== conv.id);
      const next = [conv, ...rest];
      saveLocalConversations(next);
      return next;
    });
    setActiveConvId(conv.id);
    if (authUser) {
      await saveCloudConversationTurn(authUser.uid, conv, newMessages, isNewConv).catch(() => {});
    }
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
    setActiveConvId(null);
    setShowOnboarding(true);
  };

  const activeConversation = conversations.find((c) => c.id === activeConvId) || null;
  const fontScaleClass =
    profile.fontSize === 'sm'
      ? 'font-scale-sm'
      : profile.fontSize === 'lg'
        ? 'font-scale-lg'
        : 'font-scale-md';

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof Sparkles;
    badge?: number;
  }> = [
    { id: 'tutor', label: 'VidyaMitra Chat', icon: Sparkles },
    { id: 'home', label: 'Explore Gems', icon: Compass },
    { id: 'practice', label: 'Practice & STEM Lab', icon: FlaskConical },
    { id: 'saved', label: 'Saved Vault', icon: Bookmark, badge: notes.length || undefined },
    { id: 'learning', label: 'Learning Activity', icon: BarChart3 },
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
      <div className="mb-4">
        <button
          type="button"
          onClick={handleStartNewChat}
          title="New chat"
          className={`flex items-center rounded-full transition-colors cursor-pointer ${
            expanded ? 'gap-3 px-3.5 h-11 w-fit pr-5' : 'justify-center w-10 h-10'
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
      <nav className="space-y-1" aria-label="Workspace sections">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            activeTab === item.id && (item.id !== 'tutor' || activeConvId === null || activeTab === 'tutor');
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
                expanded ? 'justify-between px-3.5 h-10' : 'justify-center w-10 h-10 mx-auto'
              }`}
              style={{
                background: active && isCurrent ? 'var(--selected)' : 'transparent',
                color: isCurrent ? 'var(--selected-fg)' : 'var(--text-secondary)',
                fontWeight: isCurrent ? 600 : 500,
              }}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
                {expanded && <span className="text-[13.5px] truncate">{item.label}</span>}
              </span>

              {expanded && item.badge ? (
                <span
                  className="px-2 py-0.5 text-[11px] rounded-full tabular-nums font-semibold"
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

      {/* Recent Chats History (Visible when sidebar is expanded, just like Gemini) */}
      {expanded && (
        <div className="mt-5 flex-1 min-h-0 flex flex-col">
          <div className="px-3.5 mb-1.5 flex items-center justify-between">
            <span
              className="text-[11.5px] font-semibold tracking-wide"
              style={{ color: 'var(--text-muted)' }}
            >
              Recent
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
            {conversations.length === 0 ? (
              <p className="px-3.5 py-2 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                Your recent chats will appear here.
              </p>
            ) : (
              conversations.map((conv) => {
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
                    className="group flex items-center justify-between gap-2 px-3.5 h-9 rounded-full cursor-pointer transition-colors"
                    style={{
                      background: selected ? 'var(--selected)' : 'transparent',
                      color: selected ? 'var(--selected-fg)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <MessageSquare className="w-4 h-4 shrink-0 opacity-80" strokeWidth={1.9} />
                      <span className="text-[13px] truncate">{conv.title}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteConversation(conv.id, e)}
                      aria-label={`Delete chat ${conv.title}`}
                      title="Delete chat"
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 transition-opacity hover:bg-black/10 dark:hover:bg-white/10"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {!expanded && <div className="flex-1" />}

      {/* Bottom Settings & Theme Section (Exact Gemini Bottom-Left Anchor) */}
      <div className="pt-3 mt-2 space-y-1" style={{ borderTop: '1px solid var(--border)' }}>
        <button
          type="button"
          onClick={() => handleToggleTheme(theme === 'dark' ? 'light' : 'dark')}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className={`w-full flex items-center rounded-full transition-colors cursor-pointer ${
            expanded ? 'gap-3 px-3.5 h-10' : 'justify-center w-10 h-10 mx-auto'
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
            expanded ? 'gap-3 px-3.5 h-10' : 'justify-center w-10 h-10 mx-auto'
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
          <div className="px-3.5 pt-1.5 flex items-center gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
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
            sidebarExpanded ? 'w-[272px]' : 'w-[68px]'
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
              className="relative z-10 w-[284px] max-w-[85vw] h-full shadow-2xl"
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

            {/* Right: Canvas Toggle + Mobile New Chat + Theme Toggle + Far-Right User Avatar */}
            <div className="flex items-center gap-1.5 shrink-0">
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
                isOnline={isOnline}
                canvasOpen={canvasOpen}
                onToggleCanvas={handleToggleCanvas}
                initialPrompt={pendingTutorPrompt}
                onSelectConversation={(id) => void handleSelectConversation(id)}
                onNewConversation={handleStartNewChat}
                onPersistTurn={handlePersistTurn}
                onSaveNote={handleSaveNote}
                onOpenSavedVault={() => setActiveTab('saved')}
                onQuestionSolved={() => {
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
                onStartTutorPrompt={(text, mode, language, openWhiteboard) => {
                  if (openWhiteboard) handleToggleCanvas(true);
                  setPendingTutorPrompt({
                    text,
                    mode,
                    language,
                    nonce: Date.now(),
                    openWhiteboard,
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
                language={profile.language}
                whiteboardMap={whiteboardMap}
                onSaveNote={handleSaveNote}
                onDeleteNote={handleDeleteNote}
                onOpenInTutor={(prompt) => {
                  setPendingTutorPrompt({ text: prompt, mode: 'doubt', nonce: Date.now() });
                  setActiveTab('tutor');
                }}
              />
            )}

            {activeTab === 'learning' && (
              <LearningView
                profile={profile}
                quizzes={quizzes}
                conversations={conversations}
                notes={notes}
                onPracticeTopic={(subject, topic) => {
                  setPendingPracticeTopic({ subject, topic, nonce: Date.now() });
                  setActiveTab('practice');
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
                onUpdateProfile={handleUpdateProfile}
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
