import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  BoardName,
  FontSizeScale,
  Language,
  StudentProfile,
  ThemeMode,
  UsageQuotaStatus,
} from '../types/app';
import { BOARDS, GRADES, INTEREST_TOPICS } from '../data/curriculum';
import {
  clearCustomAiConfig,
  loadCustomAiConfig,
  loadCustomTopics,
  saveCustomAiConfig,
  saveCustomTopics,
} from '../lib/storage';
import { PIXEL_AVATARS, PixelAvatar } from './PixelAvatar';

interface ProfileViewProps {
  profile: StudentProfile;
  theme: ThemeMode;
  authUser: { uid: string; email?: string | null; displayName?: string | null } | null;
  quota?: UsageQuotaStatus | null;
  canInstallPwa?: boolean;
  isStandalonePwa?: boolean;
  onInstallPwa?: () => Promise<void>;
  onUpdateProfile: (updates: Partial<StudentProfile>) => Promise<void>;
  onCustomAiConfigChange?: () => void;
  onToggleTheme: (next: ThemeMode) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAllData: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  theme,
  authUser,
  quota,
  canInstallPwa,
  isStandalonePwa,
  onInstallPwa,
  onUpdateProfile,
  onCustomAiConfigChange,
  onToggleTheme,
  onSignIn,
  onSignOut,
  onDeleteAllData,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [email, setEmail] = useState(authUser?.email || profile.email || '');
  const [grade, setGrade] = useState(profile.grade);
  const [board, setBoard] = useState<BoardName>(profile.board || 'Maharashtra State Board');
  const [language, setLanguage] = useState<Language>(profile.language || 'en');
  const [fontSize, setFontSize] = useState<FontSizeScale>(profile.fontSize || 'md');
  const [goal, setGoal] = useState(profile.goal);
  const [avatarId, setAvatarId] = useState(profile.avatarId || 'owl');
  const [interests, setInterests] = useState<string[]>(profile.interests || []);
  const [customTopics, setCustomTopics] = useState<string[]>(() => loadCustomTopics());
  const [newTopicDraft, setNewTopicDraft] = useState('');
  const [savedOk, setSavedOk] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Bring Your Own Gemini API Key & Model state
  const [customApiKey, setCustomApiKey] = useState(() => loadCustomAiConfig()?.apiKey || '');
  const [customModel, setCustomModel] = useState(() => loadCustomAiConfig()?.model || '');
  const [hasSavedKey, setHasSavedKey] = useState(() => Boolean(loadCustomAiConfig()?.apiKey));
  const [showKey, setShowKey] = useState(false);
  const [keyTesting, setKeyTesting] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{
    kind: 'ok' | 'err' | 'saved';
    text: string;
  } | null>(null);

  // Sync local form fields if cloud profile or auth user loads asynchronously
  useEffect(() => {
    setDisplayName(profile.displayName);
    setEmail(authUser?.email || profile.email || '');
    setGrade(profile.grade);
    setBoard(profile.board || 'Maharashtra State Board');
    setLanguage(profile.language || 'en');
    setFontSize(profile.fontSize || 'md');
    setGoal(profile.goal);
    setAvatarId(profile.avatarId || 'owl');
    setInterests(profile.interests || []);
  }, [profile, authUser?.email]);

  const toggleInterest = (topic: string) => {
    setInterests((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const handleAddCustomTopic = () => {
    const clean = newTopicDraft.trim().slice(0, 50);
    if (clean.length < 2) return;
    if (!INTEREST_TOPICS.includes(clean) && !customTopics.includes(clean)) {
      const updatedCustom = [...customTopics, clean];
      setCustomTopics(updatedCustom);
      saveCustomTopics(updatedCustom);
    }
    if (!interests.includes(clean)) {
      setInterests((prev) => [...prev, clean]);
    }
    setNewTopicDraft('');
  };

  const handleRemoveCustomTopic = (topic: string) => {
    const updatedCustom = customTopics.filter((t) => t !== topic);
    setCustomTopics(updatedCustom);
    saveCustomTopics(updatedCustom);
    setInterests((prev) => prev.filter((t) => t !== topic));
  };

  const handleSaveCustomKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customApiKey.trim();
    if (!trimmed) {
      clearCustomAiConfig();
      setHasSavedKey(false);
      setKeyStatus({ kind: 'saved', text: 'Reverted to shared server API key.' });
      onCustomAiConfigChange?.();
      return;
    }
    if (!/^[A-Za-z0-9_-]{20,256}$/.test(trimmed)) {
      setKeyStatus({
        kind: 'err',
        text: 'API key should be 20+ alphanumeric characters (e.g., AIzaSy...).',
      });
      return;
    }
    saveCustomAiConfig({ apiKey: trimmed, model: customModel.trim() || undefined });
    setHasSavedKey(true);
    setKeyStatus({
      kind: 'saved',
      text: 'Your personal Gemini API key is saved locally and active!',
    });
    onCustomAiConfigChange?.();
  };

  const handleVerifyCustomKey = async () => {
    const trimmed = customApiKey.trim();
    if (!/^[A-Za-z0-9_-]{20,256}$/.test(trimmed)) {
      setKeyStatus({
        kind: 'err',
        text: 'Enter a valid Gemini API key (e.g., AIzaSy...) first.',
      });
      return;
    }
    setKeyTesting(true);
    setKeyStatus(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Gemini-Api-Key': trimmed,
      };
      if (customModel.trim()) {
        headers['X-Gemini-Model'] = customModel.trim();
      }
      const res = await fetch('/api/verify-key', { method: 'POST', headers, body: '{}' });
      const data = (await res.json()) as { ok?: boolean; model?: string; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not verify API key.');
      }
      saveCustomAiConfig({ apiKey: trimmed, model: customModel.trim() || undefined });
      setHasSavedKey(true);
      setKeyStatus({
        kind: 'ok',
        text: `Verified & saved! Live connection confirmed (${data.model || 'Gemini'}).`,
      });
      onCustomAiConfigChange?.();
    } catch (err) {
      setKeyStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not verify API key.',
      });
    } finally {
      setKeyTesting(false);
    }
  };

  const handleClearCustomKey = () => {
    clearCustomAiConfig();
    setCustomApiKey('');
    setCustomModel('');
    setHasSavedKey(false);
    setKeyStatus({ kind: 'saved', text: 'Custom API key removed. Using server default.' });
    onCustomAiConfigChange?.();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({
      displayName: displayName.trim() || 'Learner',
      email: email.trim() || undefined,
      grade,
      board,
      language,
      fontSize,
      goal: goal.trim(),
      avatarId,
      interests,
      onboardingDone: true,
    });
    setSavedOk(true);
    window.setTimeout(() => setSavedOk(false), 2200);
  };

  return (
    <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="pt-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PixelAvatar avatarId={avatarId} size={64} animated />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {displayName || 'Learner'}
            </h1>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {authUser?.email || email || 'Local mode · Sign in with Google for cloud sync'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {authUser ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="pt-btn pt-btn-quiet"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="pt-btn pt-btn-primary"
            >
              <LogIn className="w-4 h-4" />
              <span>Google Sign-In</span>
            </button>
          )}
        </div>
      </div>

      {/* Daily AI Quota & Installable PWA Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="pt-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="pt-label">
              <Zap className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>Daily AI Usage Limit</span>
            </span>
            <span
              className="pt-badge tabular-nums"
              style={{
                color:
                  hasSavedKey || quota?.tier === 'custom_key'
                    ? 'var(--success)'
                    : authUser
                      ? 'var(--success)'
                      : 'var(--accent)',
              }}
            >
              {hasSavedKey || quota?.tier === 'custom_key'
                ? 'Own Key · Unlimited'
                : authUser
                  ? 'Signed-In · 60/day'
                  : 'Guest · 20/day'}
            </span>
          </div>

          {hasSavedKey || quota?.tier === 'custom_key' ? (
            <div className="space-y-1.5">
              <div className="text-xl font-semibold" style={{ color: 'var(--success)' }}>
                Unlimited Personal Access
              </div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Using your own Gemini API key — shared server daily limits are bypassed across Chat, OCR, Quizzes, and Whiteboards.
              </p>
            </div>
          ) : quota ? (
            <>
              <div className="flex items-baseline justify-between tabular-nums">
                <span className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {quota.remaining} <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>left today</span>
                </span>
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {quota.used} / {quota.limit} used
                </span>
              </div>
              <div
                className="h-2 w-full rounded-full overflow-hidden"
                style={{ background: 'var(--page)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((quota.used / Math.max(1, quota.limit)) * 100))}%`,
                    background:
                      quota.remaining <= 3
                        ? 'var(--danger)'
                        : quota.remaining <= 8
                          ? 'var(--warning)'
                          : 'var(--accent)',
                  }}
                />
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {authUser
                  ? 'Verified Google account active — full 60 daily AI solver & OCR credits enabled.'
                  : 'Sign in with Google above to triple your daily AI quota (60/day) and sync across devices.'}
              </p>
            </>
          ) : (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Guest mode includes 20 daily AI doubts; Google Sign-In unlocks 60 daily doubts + cloud sync.
            </p>
          )}
        </div>

        <div className="pt-card p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="pt-label">
                <Smartphone className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
                <span>Mobile &amp; Offline App (PWA)</span>
              </span>
              <span className="pt-badge" style={{ color: 'var(--success)' }}>
                <ShieldCheck className="w-3 h-3" />
                <span>Offline Ready</span>
              </span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {isStandalonePwa
                ? 'VidyaMitra is running as an installed standalone app with offline STEM Lab, Vault, and Whiteboard support.'
                : 'Install VidyaMitra on your phone or desktop for 1-tap home-screen launch and offline access to saved notes & STEM calculators.'}
            </p>
          </div>

          <div>
            {canInstallPwa && onInstallPwa ? (
              <button
                type="button"
                onClick={() => void onInstallPwa()}
                className="pt-btn pt-btn-primary text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install VidyaMitra App</span>
              </button>
            ) : (
              <span className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                {isStandalonePwa
                  ? 'Installed on this device'
                  : 'Tip: Use browser menu → "Add to Home screen" / "Install app" anytime.'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bring Your Own Gemini API Key & Model (Add or Swap Anytime) */}
      <form onSubmit={handleSaveCustomKey} className="pt-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 mb-1">
              <KeyRound className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span className="pt-label">Bring Your Own Gemini API Key (Optional)</span>
            </div>
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Add or Switch Your Own AI Key &amp; Model Anytime
            </h2>
            <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Stored privately in your browser only — never saved to cloud databases. Unlocks unlimited personal usage even if the shared server key is unset or hits quota.
            </p>
          </div>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="gemini-chip h-8 px-3 text-xs shrink-0"
          >
            <span>Get Free Key</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="pt-label block mb-1.5" htmlFor="pf-api-key">
              Gemini API Key
            </label>
            <div className="relative">
              <input
                id="pf-api-key"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={customApiKey}
                onChange={(e) => setCustomApiKey(e.target.value)}
                placeholder="AIzaSy... (leave blank to use server key)"
                className="pt-input pr-10 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute inset-y-0 right-2 my-auto w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="pt-label block mb-1.5" htmlFor="pf-custom-model">
              Model Override (Optional)
            </label>
            <input
              id="pf-custom-model"
              type="text"
              list="vm-gemini-models"
              value={customModel}
              onChange={(e) => setCustomModel(e.target.value)}
              placeholder="Default (gemini-3.8-flash)"
              className="pt-input font-mono text-xs"
            />
            <datalist id="vm-gemini-models">
              <option value="gemini-3.8-flash" />
              <option value="gemini-2.5-flash" />
              <option value="gemini-2.5-pro" />
            </datalist>
          </div>
        </div>

        {keyStatus && (
          <div
            className="px-3.5 py-2.5 rounded-xl text-xs font-medium"
            style={{
              background: 'var(--page)',
              border: `1px solid ${
                keyStatus.kind === 'err' ? 'var(--danger)' : 'var(--success)'
              }`,
              color: keyStatus.kind === 'err' ? 'var(--danger)' : 'var(--success)',
            }}
          >
            {keyStatus.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div>
            {hasSavedKey && (
              <button
                type="button"
                onClick={handleClearCustomKey}
                className="pt-btn pt-btn-quiet text-xs"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Custom Key</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={keyTesting || !customApiKey.trim()}
              onClick={() => void handleVerifyCustomKey()}
              className="pt-btn pt-btn-gold text-xs"
            >
              {keyTesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>{keyTesting ? 'Testing...' : 'Test & Save Key'}</span>
            </button>
            <button type="submit" className="pt-btn pt-btn-primary text-xs">
              <Check className="w-3.5 h-3.5" />
              <span>Save Key</span>
            </button>
          </div>
        </div>
      </form>

      {/* Main Settings Form */}
      <form onSubmit={handleSave} className="pt-card p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="pt-label block mb-1.5" htmlFor="pf-name">
              Display Name
            </label>
            <input
              id="pf-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="pt-input"
            />
          </div>
          <div>
            <label className="pt-label block mb-1.5" htmlFor="pf-email">
              Email
            </label>
            <input
              id="pf-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@gmail.com"
              className="pt-input"
            />
          </div>
          <div>
            <label className="pt-label block mb-1.5" htmlFor="pf-grade">
              Learning Level
            </label>
            <select
              id="pf-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="pt-input"
            >
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="pt-label block mb-1.5" htmlFor="pf-board">
              Curriculum Board
            </label>
            <select
              id="pf-board"
              value={board}
              onChange={(e) => setBoard(e.target.value as BoardName)}
              className="pt-input"
            >
              {BOARDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="pt-label block mb-1.5" htmlFor="pf-lang">
              Default Tutor Language
            </label>
            <select
              id="pf-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="pt-input"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="mr">मराठी (Marathi)</option>
            </select>
          </div>
          <div>
            <label className="pt-label block mb-1.5" htmlFor="pf-goal">
              Current Goal
            </label>
            <input
              id="pf-goal"
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="pt-input"
            />
          </div>
        </div>

        {/* Avatar Picker */}
        <div className="space-y-2.5">
          <span className="pt-label">Companion Avatar</span>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {PIXEL_AVATARS.map((av) => {
              const selected = avatarId === av.id;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setAvatarId(av.id)}
                  className="p-3 rounded-2xl flex flex-col items-center cursor-pointer transition-colors"
                  style={{
                    background: selected ? 'var(--selected)' : 'var(--page)',
                    border: selected ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                  }}
                >
                  <PixelAvatar avatarId={av.id} size={42} animated />
                  <span
                    className="mt-2 text-[11px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {av.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interests + Add Your Own Topic Anytime */}
        <div className="space-y-3">
          <span className="pt-label">Interest Topics &amp; Custom Subjects</span>
          <div className="flex flex-wrap gap-2">
            {[...INTEREST_TOPICS, ...customTopics.filter((t) => !INTEREST_TOPICS.includes(t))].map(
              (topic) => {
                const active = interests.includes(topic);
                const isCustom = !INTEREST_TOPICS.includes(topic);
                return (
                  <span key={topic} className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleInterest(topic)}
                      className={`gemini-chip ${active ? 'gemini-chip-active' : ''}`}
                    >
                      {active && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                      <span>{topic}</span>
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomTopic(topic)}
                        aria-label={`Remove custom topic ${topic}`}
                        title="Remove custom topic"
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                );
              }
            )}
          </div>

          <div className="flex items-center gap-2 max-w-md pt-1">
            <input
              type="text"
              value={newTopicDraft}
              onChange={(e) => setNewTopicDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomTopic();
                }
              }}
              placeholder="Add your own subject or topic (e.g., Robotics, Organic Chem)..."
              className="pt-input py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleAddCustomTopic}
              disabled={newTopicDraft.trim().length < 2}
              className="pt-btn pt-btn-gold px-3.5 py-2 text-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Topic</span>
            </button>
          </div>
        </div>

        {/* Appearance & Text Scale */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className="p-4 rounded-2xl flex items-center justify-between gap-3"
            style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
          >
            <div>
              <span className="pt-label">Theme</span>
              <p className="text-[13px] font-medium mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {theme === 'dark' ? 'Dark' : 'Light'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleTheme('dark')}
                className={`gemini-chip h-8 px-3 text-xs ${
                  theme === 'dark' ? 'gemini-chip-active' : ''
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleTheme('light')}
                className={`gemini-chip h-8 px-3 text-xs ${
                  theme === 'light' ? 'gemini-chip-active' : ''
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
            </div>
          </div>

          <div
            className="p-4 rounded-2xl flex items-center justify-between gap-3"
            style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
          >
            <div>
              <span className="pt-label">Text Size</span>
              <p className="text-[13px] font-medium mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {fontSize === 'sm' ? 'Compact' : fontSize === 'lg' ? 'Large' : 'Default'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(['sm', 'md', 'lg'] as FontSizeScale[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontSize(sz)}
                  className={`gemini-chip h-8 px-3 text-xs uppercase ${
                    fontSize === sz ? 'gemini-chip-active' : ''
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 pt-4"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="pt-btn pt-btn-quiet text-xs"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All Data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  void onDeleteAllData();
                }}
                className="pt-btn text-xs"
                style={{
                  background: 'var(--danger)',
                  color: '#ffffff',
                  borderColor: 'transparent',
                }}
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="pt-btn pt-btn-quiet text-xs"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="flex items-center gap-3">
            {savedOk && (
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold"
                style={{ color: 'var(--success)' }}
              >
                <Check className="w-4 h-4" />
                <span>Saved</span>
              </span>
            )}
            <button type="submit" className="pt-btn pt-btn-primary">
              Save Preferences
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
