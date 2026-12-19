import React, { useEffect, useState } from 'react';
import { Check, LogIn, LogOut, Moon, Sun, Trash2 } from 'lucide-react';
import type { BoardName, FontSizeScale, StudentProfile, ThemeMode } from '../types/app';
import { BOARDS, GRADES, INTEREST_TOPICS } from '../data/curriculum';
import { PIXEL_AVATARS, PixelAvatar } from './PixelAvatar';

interface ProfileViewProps {
  profile: StudentProfile;
  theme: ThemeMode;
  authUser: { uid: string; email?: string | null; displayName?: string | null } | null;
  onUpdateProfile: (updates: Partial<StudentProfile>) => Promise<void>;
  onToggleTheme: (next: ThemeMode) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAllData: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  theme,
  authUser,
  onUpdateProfile,
  onToggleTheme,
  onSignIn,
  onSignOut,
  onDeleteAllData,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [email, setEmail] = useState(authUser?.email || profile.email || '');
  const [grade, setGrade] = useState(profile.grade);
  const [board, setBoard] = useState<BoardName>(profile.board || 'Maharashtra State Board');
  const [fontSize, setFontSize] = useState<FontSizeScale>(profile.fontSize || 'md');
  const [goal, setGoal] = useState(profile.goal);
  const [avatarId, setAvatarId] = useState(profile.avatarId || 'owl');
  const [interests, setInterests] = useState<string[]>(profile.interests || []);
  const [savedOk, setSavedOk] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Sync local form fields if cloud profile or auth user loads asynchronously
  useEffect(() => {
    setDisplayName(profile.displayName);
    setEmail(authUser?.email || profile.email || '');
    setGrade(profile.grade);
    setBoard(profile.board || 'Maharashtra State Board');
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({
      displayName: displayName.trim() || 'Learner',
      email: email.trim() || undefined,
      grade,
      board,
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
          <div className="sm:col-span-2">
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

        {/* Interests */}
        <div className="space-y-2.5">
          <span className="pt-label">Interest Topics</span>
          <div className="flex flex-wrap gap-2">
            {INTEREST_TOPICS.map((topic) => {
              const active = interests.includes(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleInterest(topic)}
                  className={`gemini-chip ${active ? 'gemini-chip-active' : ''}`}
                >
                  {active && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  <span>{topic}</span>
                </button>
              );
            })}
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
