import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, LogIn, Mail, Plus, Sparkles } from 'lucide-react';
import type { StudentProfile } from '../types/app';
import { GRADES, INTEREST_TOPICS } from '../data/curriculum';
import { loadCustomTopics, saveCustomTopics } from '../lib/storage';
import { PIXEL_AVATARS, PixelAvatar } from './PixelAvatar';
import { VidyaMitraLogo } from './VidyaMitraLogo';

interface OnboardingModalProps {
  profile: StudentProfile;
  authUser: { uid: string; email?: string | null; displayName?: string | null } | null;
  onGoogleSignIn: () => Promise<void>;
  onComplete: (updates: {
    displayName: string;
    email?: string;
    grade: string;
    goal: string;
    avatarId: string;
    interests: string[];
  }) => Promise<void>;
  onSkip?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  profile,
  authUser,
  onGoogleSignIn,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = useState(
    authUser?.displayName || (profile.displayName !== 'Learner' ? profile.displayName : '')
  );
  const [email, setEmail] = useState(authUser?.email || profile.email || '');
  const [grade, setGrade] = useState(profile.grade || 'All Levels');
  const [goal, setGoal] = useState(profile.goal || '');
  const [avatarId, setAvatarId] = useState(profile.avatarId || 'owl');
  const [interests, setInterests] = useState<string[]>(
    profile.interests && profile.interests.length > 0
      ? profile.interests
      : ['Mathematics', 'Physics', 'Geometry & Visuals']
  );
  const [customTopics, setCustomTopics] = useState<string[]>(() => loadCustomTopics());
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggleInterest = (topic: string) => {
    setInterests((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const addCustomTopic = () => {
    const clean = customTopicInput.trim().slice(0, 50);
    if (clean.length < 2) return;
    if (!INTEREST_TOPICS.includes(clean) && !customTopics.includes(clean)) {
      const next = [...customTopics, clean];
      setCustomTopics(next);
      saveCustomTopics(next);
    }
    if (!interests.includes(clean)) {
      setInterests((prev) => [...prev, clean]);
    }
    setCustomTopicInput('');
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFinish = async () => {
    setError('');
    setBusy(true);
    try {
      await onComplete({
        displayName: displayName.trim() || 'Learner',
        email: email.trim() || undefined,
        grade,
        goal: goal.trim() || 'Learn visually and build deep understanding.',
        avatarId,
        interests: interests.length > 0 ? interests : ['Mathematics', 'Physics'],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      style={{ background: 'var(--overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div
        className="w-full max-w-xl pt-card p-6 sm:p-8 my-auto"
        style={{ boxShadow: 'var(--shadow-lg)' }}
      >
        {/* Top bar */}
        <div
          className="flex items-center justify-between gap-3 pb-4 mb-6"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <VidyaMitraLogo size="sm" showWordmark />
          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className="w-7 h-7 rounded-full text-xs font-semibold tabular-nums inline-flex items-center justify-center"
                style={{
                  background:
                    step === n
                      ? 'var(--accent)'
                      : step > n
                        ? 'var(--selected)'
                        : 'var(--pill)',
                  color:
                    step === n
                      ? 'var(--accent-fg)'
                      : step > n
                        ? 'var(--accent)'
                        : 'var(--text-muted)',
                }}
              >
                {n}
              </span>
            ))}
          </div>
        </div>

        {/* Step 1: Google Email & Basic Info */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2
                id="onboarding-title"
                className="text-xl sm:text-2xl font-semibold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                Welcome to <span className="gemini-gradient-text">VidyaMitra</span>
              </h2>
              <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                Personalize your AI tutor, or sign in with Google to sync chats and notes across devices.
              </p>
            </div>

            <div
              className="p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                background: 'var(--page)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0"
                  style={{ background: 'var(--selected)', color: 'var(--accent)' }}
                >
                  <Mail className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {authUser?.email ? 'Google Account Connected' : 'Google Cloud Sync'}
                  </div>
                  <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    {authUser?.email || 'Optional multi-device backup'}
                  </div>
                </div>
              </div>
              {!authUser ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="pt-btn pt-btn-gold shrink-0 text-xs"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{busy ? 'Connecting...' : 'Sign in with Google'}</span>
                </button>
              ) : (
                <span className="pt-badge" style={{ color: 'var(--success)' }}>
                  <Check className="w-3.5 h-3.5" />
                  <span>Connected</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="pt-label block mb-1.5" htmlFor="ob-name">
                  Your Name
                </label>
                <input
                  id="ob-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Aarav, Priya, Alex"
                  className="pt-input"
                />
              </div>
              <div>
                <label className="pt-label block mb-1.5" htmlFor="ob-email">
                  Email (Optional)
                </label>
                <input
                  id="ob-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="pt-input"
                />
              </div>
              <div>
                <label className="pt-label block mb-1.5" htmlFor="ob-grade">
                  Learning Level
                </label>
                <select
                  id="ob-grade"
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
                <label className="pt-label block mb-1.5" htmlFor="ob-goal">
                  Current Goal
                </label>
                <input
                  id="ob-goal"
                  type="text"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Master math, ace physics, learn coding..."
                  className="pt-input"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Companion Avatar */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2
                id="onboarding-title"
                className="text-xl sm:text-2xl font-semibold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                Choose your study companion
              </h2>
              <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                Appears in the top-right account badge and your learning dashboard.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PIXEL_AVATARS.map((av) => {
                const selected = avatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    className="p-4 rounded-2xl flex flex-col items-center text-center cursor-pointer transition-colors"
                    style={{
                      background: selected ? 'var(--selected)' : 'var(--page)',
                      border: selected ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                    }}
                  >
                    <PixelAvatar avatarId={av.id} size={56} animated />
                    <span
                      className="mt-2.5 text-xs font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {av.name}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {av.role}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 3: Interest Topics */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2
                id="onboarding-title"
                className="text-xl sm:text-2xl font-semibold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                What would you like to explore?
              </h2>
              <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                Pick topics to tailor examples, whiteboards, and practice quizzes.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[...INTEREST_TOPICS, ...customTopics.filter((t) => !INTEREST_TOPICS.includes(t))].map(
                (topic) => {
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
                }
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customTopicInput}
                onChange={(e) => setCustomTopicInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomTopic();
                  }
                }}
                placeholder="Or add your own subject/topic..."
                className="pt-input py-2 text-xs"
              />
              <button
                type="button"
                onClick={addCustomTopic}
                disabled={customTopicInput.trim().length < 2}
                className="pt-btn pt-btn-gold px-3.5 py-2 text-xs shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            className="mt-4 p-3 rounded-xl text-xs"
            style={{
              background: 'var(--page)',
              border: '1px solid var(--danger)',
              color: 'var(--danger)',
            }}
          >
            {error}
          </div>
        )}

        {/* Footer controls */}
        <div
          className="flex items-center justify-between gap-3 pt-5 mt-6"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((step - 1) as 1 | 2 | 3)}
                className="pt-btn pt-btn-quiet"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            ) : onSkip ? (
              <button type="button" onClick={onSkip} className="pt-btn pt-btn-quiet">
                Skip for now
              </button>
            ) : null}
          </div>

          <div>
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((step + 1) as 1 | 2 | 3)}
                className="pt-btn pt-btn-primary"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleFinish}
                className="pt-btn pt-btn-primary"
              >
                <Sparkles className="w-4 h-4" />
                <span>{busy ? 'Saving...' : 'Start Learning'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
