import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  MessageSquare,
  Pencil,
  PenTool,
  Plus,
  RefreshCw,
  SearchCheck,
  Sparkles,
  Trash2,
  Trophy,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type { CustomGem, Language, LearningMode, NavTab, StudentProfile } from '../types/app';
import { LEARNING_MODES } from '../data/curriculum';
import { safeId } from '../lib/storage';
import { PixelAvatar } from './PixelAvatar';

interface HomeViewProps {
  profile: StudentProfile;
  isOnline: boolean;
  savedCount: number;
  quizCount: number;
  customGems: CustomGem[];
  onUpsertCustomGem: (gem: CustomGem) => void;
  onDeleteCustomGem: (gemId: string) => void;
  onStartTutorPrompt: (
    text: string,
    mode: LearningMode,
    language: Language,
    openWhiteboard?: boolean,
    customGem?: CustomGem
  ) => void;
  onNavigate: (tab: NavTab) => void;
  onEditProfile: () => void;
}

const GEM_ICONS: Record<LearningMode, React.FC<{ className?: string; strokeWidth?: number }>> = {
  doubt: Sparkles,
  mistake: SearchCheck,
  zero: BookOpen,
  exam: GraduationCap,
  practice: Trophy,
  quiz: HelpCircle,
  homework: ClipboardCheck,
  conversation: MessageSquare,
  revision: RefreshCw,
};

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isOnline,
  savedCount,
  quizCount,
  customGems,
  onUpsertCustomGem,
  onDeleteCustomGem,
  onStartTutorPrompt,
  onNavigate,
  onEditProfile,
}) => {
  const lang = profile.language || 'en';
  const featuredTopics =
    profile.interests && profile.interests.length > 0
      ? profile.interests.slice(0, 6)
      : ['Mathematics', 'Physics', 'Geometry & Visuals', 'Computer Science'];

  // Custom Gem Creator / Editor state
  const [gemModalOpen, setGemModalOpen] = useState(false);
  const [editingGemId, setEditingGemId] = useState<string | null>(null);
  const [gemName, setGemName] = useState('');
  const [gemDesc, setGemDesc] = useState('');
  const [gemInstructions, setGemInstructions] = useState('');
  const [gemSample, setGemSample] = useState('');
  const [gemWhiteboard, setGemWhiteboard] = useState(false);

  const openCreateGem = () => {
    setEditingGemId(null);
    setGemName('');
    setGemDesc('');
    setGemInstructions('');
    setGemSample('');
    setGemWhiteboard(false);
    setGemModalOpen(true);
  };

  const openEditGem = (g: CustomGem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingGemId(g.id);
    setGemName(g.name);
    setGemDesc(g.description);
    setGemInstructions(g.instructions);
    setGemSample(g.samplePrompt);
    setGemWhiteboard(Boolean(g.openWhiteboard));
    setGemModalOpen(true);
  };

  const handleSaveGem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gemName.trim() || !gemInstructions.trim()) return;
    const saved: CustomGem = {
      id: editingGemId || safeId('gem'),
      name: gemName.trim().slice(0, 60),
      description: gemDesc.trim().slice(0, 160) || 'Custom personalized AI tutor Gem',
      instructions: gemInstructions.trim().slice(0, 1400),
      samplePrompt:
        gemSample.trim().slice(0, 300) ||
        `Hi ${gemName.trim()}, let's start a guided learning session!`,
      openWhiteboard: gemWhiteboard,
      createdAt: new Date().toISOString(),
    };
    onUpsertCustomGem(saved);
    setGemModalOpen(false);
  };

  return (
    <div className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Top Gemini "Explore Gems" Header Banner */}
      <section className="pt-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-xl">
          <div className="inline-flex items-center gap-2">
            <span className="pt-badge" style={{ color: 'var(--accent)' }}>
              <Compass className="w-3.5 h-3.5" />
              <span>Explore Learning Gems</span>
            </span>
            <span
              className="pt-badge"
              style={{ color: isOnline ? 'var(--success)' : 'var(--warning)' }}
            >
              {isOnline ? 'Live Gemini AI' : 'Offline Ready'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            <span className="gemini-gradient-text">Specialized Tutors &amp; Visual Studios</span>
          </h1>
          <p className="text-[14.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Pick a specialized VidyaMitra Gem for step-by-step solving, mistake detection, board
            exam prep, or live whiteboard sketching in English, Hindi, or Marathi.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {featuredTopics.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() =>
                  onStartTutorPrompt(
                    `Teach me a core visual concept in ${topic} step by step.`,
                    'zero',
                    lang,
                    true
                  )
                }
                className="gemini-chip h-8 px-3 text-xs"
              >
                <span>{topic}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Learner Snapshot Card */}
        <div
          className="p-4 sm:p-5 rounded-2xl shrink-0 md:w-[320px] space-y-4"
          style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <PixelAvatar avatarId={profile.avatarId} size={46} animated />
              <div className="min-w-0">
                <div
                  className="text-sm font-semibold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {profile.displayName}
                </div>
                <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                  {profile.grade}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onEditProfile}
              className="pt-btn pt-btn-quiet px-3 py-1.5 text-xs"
            >
              Customize
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
            {[
              { label: 'Solved', val: profile.questionsSolved },
              { label: 'Saved', val: savedCount },
              { label: 'Quizzes', val: quizCount },
            ].map((stat) => (
              <div
                key={stat.label}
                className="py-2 px-2 rounded-xl"
                style={{ background: 'var(--panel)', border: '1px solid var(--border)' }}
              >
                <div className="text-base font-semibold" style={{ color: 'var(--accent)' }}>
                  {stat.val}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Canvas Studios */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            Interactive Canvas Studios
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="gemini-chip h-8 px-3 text-xs"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Open STEM Lab</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('saved')}
              className="gemini-chip h-8 px-3 text-xs"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Saved Vault</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              tag: 'Geometry Canvas',
              title: 'Circle & Radius Sketch',
              desc: 'Watch a live pencil construct center O, diameter d, radius r, and step-by-step proof.',
              prompt: 'How to find the radius of a circle if diameter is 10 cm?',
              mode: 'doubt' as LearningMode,
              icon: PenTool,
              openBoard: true,
            },
            {
              tag: 'Mistake Engine',
              title: 'Find the Exact Error',
              desc: 'Paste your steps or attach notebook photos to pinpoint the exact line where reasoning drifted.',
              prompt: 'Check my solution:\n2x + 5 = 15\n2x = 15 + 5\n2x = 20\nx = 10',
              mode: 'mistake' as LearningMode,
              icon: CheckCircle2,
              openBoard: false,
            },
            {
              tag: 'Physics Lab',
              title: "Ohm's Law Circuit",
              desc: 'Animated circuit loop showing V = I × R with interactive voltage and resistance controls.',
              prompt: 'Explain Ohm’s Law with voltage 12V and resistance 6Ω',
              mode: 'zero' as LearningMode,
              icon: Zap,
              openBoard: true,
            },
          ].map((studio) => {
            const StudioIcon = studio.icon;
            return (
              <button
                key={studio.title}
                type="button"
                onClick={() =>
                  onStartTutorPrompt(studio.prompt, studio.mode, lang, studio.openBoard)
                }
                className="pt-card-interactive p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0"
                      style={{
                        background: 'var(--selected)',
                        color: 'var(--accent)',
                      }}
                    >
                      <StudioIcon className="w-5 h-5" strokeWidth={2} />
                    </span>
                    <span className="pt-badge">{studio.tag}</span>
                  </div>
                  <div>
                    <h3
                      className="text-[15px] font-semibold mb-1"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {studio.title}
                    </h3>
                    <p
                      className="text-[13px] leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {studio.desc}
                    </p>
                  </div>
                </div>

                <div
                  className="inline-flex items-center gap-1.5 text-xs font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>Try in Chat</span>
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* My Custom Tutor Gems — Add Your Own Anytime */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              Your Custom Gems
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Create your own AI tutor personas, custom teaching styles, or exam coaches anytime
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateGem}
            className="pt-btn pt-btn-primary text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create Custom Gem</span>
          </button>
        </div>

        {gemModalOpen && (
          <form onSubmit={handleSaveGem} className="pt-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="pt-label" style={{ color: 'var(--accent)' }}>
                <Wand2 className="w-3.5 h-3.5" />
                <span>{editingGemId ? 'Edit Custom Gem' : 'Create Your Own Tutor Gem'}</span>
              </span>
              <button
                type="button"
                onClick={() => setGemModalOpen(false)}
                className="gemini-icon-btn gemini-icon-btn-sm"
                aria-label="Close Gem builder"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="pt-label block mb-1.5" htmlFor="gem-name">
                  Gem Name
                </label>
                <input
                  id="gem-name"
                  type="text"
                  value={gemName}
                  onChange={(e) => setGemName(e.target.value)}
                  placeholder="e.g., JEE Physics Coach, DSA Interviewer, Marathi Story Tutor"
                  className="pt-input"
                  required
                />
              </div>
              <div>
                <label className="pt-label block mb-1.5" htmlFor="gem-desc">
                  Short Tagline
                </label>
                <input
                  id="gem-desc"
                  type="text"
                  value={gemDesc}
                  onChange={(e) => setGemDesc(e.target.value)}
                  placeholder="e.g., Gives 30-second exam shortcuts + 1 challenge problem"
                  className="pt-input"
                />
              </div>
            </div>

            <div>
              <label className="pt-label block mb-1.5" htmlFor="gem-inst">
                Custom Teaching Instructions (How this Gem should respond)
              </label>
              <textarea
                id="gem-inst"
                rows={4}
                value={gemInstructions}
                onChange={(e) => setGemInstructions(e.target.value)}
                placeholder="e.g., Teach me using real-world engineering analogies, highlight key formulas in LaTeX, show a fast shortcut trick after the standard method, and quiz me with 1 question at the end."
                className="pt-input resize-y"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="pt-label block mb-1.5" htmlFor="gem-sample">
                  Starter Prompt (Optional)
                </label>
                <input
                  id="gem-sample"
                  type="text"
                  value={gemSample}
                  onChange={(e) => setGemSample(e.target.value)}
                  placeholder="e.g., Teach me projectile motion with a shortcut trick"
                  className="pt-input"
                />
              </div>
              <label className="flex items-center gap-2.5 p-3 rounded-xl cursor-pointer text-xs font-medium" style={{ background: 'var(--page)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={gemWhiteboard}
                  onChange={(e) => setGemWhiteboard(e.target.checked)}
                  className="w-4 h-4 accent-blue-500"
                />
                <span>Open Whiteboard Canvas automatically when launched</span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGemModalOpen(false)}
                className="pt-btn pt-btn-quiet text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="pt-btn pt-btn-primary text-xs">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{editingGemId ? 'Update Gem' : 'Save Custom Gem'}</span>
              </button>
            </div>
          </form>
        )}

        {customGems.length === 0 && !gemModalOpen ? (
          <div
            className="p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            style={{ background: 'var(--card)', border: '1px dashed var(--border-strong)' }}
          >
            <div className="flex items-center gap-3.5">
              <span
                className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0"
                style={{ background: 'var(--selected)', color: 'var(--accent)' }}
              >
                <Wand2 className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Build your own custom AI Tutor Gem
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Design custom instructions for NEET/JEE prep, coding interviews, UPSC notes, or your own syllabus anytime.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openCreateGem}
              className="pt-btn pt-btn-gold text-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add My First Gem</span>
            </button>
          </div>
        ) : customGems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {customGems.map((cg) => (
              <div
                key={cg.id}
                onClick={() =>
                  onStartTutorPrompt(
                    cg.samplePrompt,
                    'doubt',
                    lang,
                    Boolean(cg.openWhiteboard),
                    cg
                  )
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onStartTutorPrompt(
                      cg.samplePrompt,
                      'doubt',
                      lang,
                      Boolean(cg.openWhiteboard),
                      cg
                    );
                  }
                }}
                className="pt-card-interactive p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0"
                      style={{
                        background: 'var(--selected)',
                        color: 'var(--accent)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      <Wand2 className="w-[18px] h-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <h3
                        className="text-[14px] font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {cg.name}
                      </h3>
                      <p
                        className="text-[12.5px] leading-relaxed line-clamp-2 mt-0.5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {cg.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => openEditGem(cg, e)}
                      aria-label={`Edit ${cg.name}`}
                      title="Edit Gem"
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomGem(cg.id);
                      }}
                      aria-label={`Delete ${cg.name}`}
                      title="Delete Gem"
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11.5px] pt-1">
                  <span className="pt-badge">Custom Gem</span>
                  <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent)' }}>
                    <span>Launch</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* All 9 Gemini Tutor Gems Grid */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            All Tutor Gems
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Select any Gem to start a guided conversation tailored to your learning goal
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {LEARNING_MODES.map((m) => {
            const GemIcon = GEM_ICONS[m.id] || Sparkles;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onStartTutorPrompt(m.sample, m.id, lang, false)}
                className="pt-card-interactive p-4 text-left flex items-start gap-3.5 cursor-pointer"
              >
                <span
                  className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    background: 'var(--pill)',
                    color: 'var(--accent)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <GemIcon className="w-[18px] h-[18px]" strokeWidth={2} />
                </span>

                <div className="min-w-0 space-y-1">
                  <h3
                    className="text-[14px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {m.label[lang] || m.label.en}
                  </h3>
                  <p
                    className="text-[12.5px] leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {m.desc[lang] || m.desc.en}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
