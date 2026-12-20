import React, { useEffect, useState } from 'react';
import {
  Atom,
  Bookmark,
  BrainCircuit,
  Calculator,
  CheckCircle2,
  Flame,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  DifficultyLevel,
  Language,
  QuizAttempt,
  QuizQuestion,
  StudentProfile,
  UsageQuotaStatus,
} from '../types/app';
import { buildApiHeaders, extractQuotaFromResponse } from '../lib/authToken';
import { safeId } from '../lib/storage';
import { MarkdownView } from './MarkdownView';
import {
  ChemBalancerTool,
  EquationSolverTool,
  GraphPlotterTool,
  PeriodicTableTool,
  PhysicsFormulaExplorerTool,
  ScientificCalculatorTool,
  UnitConverterTool,
} from './OfflineTools';

interface PracticeToolsViewProps {
  profile: StudentProfile;
  isOnline: boolean;
  initialTopic?: { subject: string; topic: string; nonce: number } | null;
  onSaveQuizAttempt: (attempt: QuizAttempt) => Promise<void>;
  onSaveNote: (title: string, content: string, subject: string) => Promise<void>;
  onQuotaUpdate?: (quota: UsageQuotaStatus) => void;
}

type ArenaTab = 'speed' | 'quiz' | 'stem' | 'ai_tools';

interface SpeedQuestion {
  prompt: string;
  answer: number;
  choices: number[];
  tag: string;
}

function generateSpeedQuestion(diff: DifficultyLevel): SpeedQuestion {
  const pick = Math.floor(Math.random() * 4);
  const scale = diff === 'beginner' ? 1 : diff === 'intermediate' ? 2 : 3;

  if (pick === 0) {
    const a = (Math.floor(Math.random() * 10) + 3) * scale;
    const b = (Math.floor(Math.random() * 9) + 2) * scale;
    const ans = a + b;
    return {
      prompt: `${a} + ${b} = ?`,
      answer: ans,
      choices: shuffleChoices(ans, 4),
      tag: 'Arithmetic',
    };
  }
  if (pick === 1) {
    const r = Math.floor(Math.random() * (6 * scale)) + 2;
    const ans = r * 2;
    return {
      prompt: `Radius r = ${r} cm → Diameter d = ?`,
      answer: ans,
      choices: shuffleChoices(ans, 2),
      tag: 'Geometry',
    };
  }
  if (pick === 2) {
    const x = Math.floor(Math.random() * (8 * scale)) + 2;
    const m = diff === 'beginner' ? 2 : 3;
    const c = Math.floor(Math.random() * 10) + 1;
    const rhs = m * x + c;
    return {
      prompt: `Solve: ${m}x + ${c} = ${rhs}`,
      answer: x,
      choices: shuffleChoices(x, 2),
      tag: 'Algebra',
    };
  }
  const i = Math.floor(Math.random() * (5 * scale)) + 1;
  const r = Math.floor(Math.random() * 8) + 2;
  const v = i * r;
  return {
    prompt: `I = ${i}A, R = ${r}Ω → Voltage V = ?`,
    answer: v,
    choices: shuffleChoices(v, 3),
    tag: "Ohm's Law",
  };
}

function shuffleChoices(correct: number, step: number): number[] {
  const set = new Set<number>([correct]);
  while (set.size < 4) {
    const offset = (Math.floor(Math.random() * 5) - 2) * step || step;
    const cand = Math.max(1, correct + offset);
    set.add(cand);
  }
  return Array.from(set).sort(() => Math.random() - 0.5);
}

/**
 * Normalizes student vs AI quiz answers so option-letter prefixes ("B) 10 cm" vs "B")
 * and numeric formatting ("5" vs "5.0") grade accurately.
 */
function isQuizAnswerMatch(userRaw: string, rightRaw: string, options?: string[]): boolean {
  const u = userRaw.trim().toLowerCase();
  const r = rightRaw.trim().toLowerCase();
  if (!u || !r) return false;
  if (u === r) return true;

  const stripPrefix = (s: string) => s.replace(/^[a-d][).:\-\s]+/i, '').trim();
  if (stripPrefix(u) === stripPrefix(r)) return true;

  if (options && options.length > 0 && /^[a-d]$/i.test(r)) {
    const idx = r.charCodeAt(0) - 97;
    if (options[idx] && options[idx].trim().toLowerCase() === u) return true;
  }

  const uNum = Number(u.replace(/[^0-9.-]/g, ''));
  const rNum = Number(r.replace(/[^0-9.-]/g, ''));
  if (
    /^-?\d+(\.\d+)?/.test(u) &&
    /^-?\d+(\.\d+)?/.test(r) &&
    Number.isFinite(uNum) &&
    Number.isFinite(rNum) &&
    Math.abs(uNum - rNum) < 1e-4
  ) {
    return true;
  }
  return false;
}

const AI_TOOL_DEFS = [
  { id: 'formula_finder', label: 'Formula Finder', placeholder: 'e.g., Circular motion & centripetal force' },
  { id: 'flashcards', label: 'Flashcards', placeholder: 'e.g., Cell organelles and functions' },
  { id: 'mindmap', label: 'Mind Map', placeholder: 'e.g., Photosynthesis process' },
  { id: 'concept_compare', label: 'Concept Compare', placeholder: 'e.g., Speed vs Velocity' },
  { id: 'chapter_summarizer', label: 'Summarizer', placeholder: 'Paste text or name a topic...' },
  { id: 'diagram', label: 'ASCII Diagram', placeholder: 'e.g., Water cycle or TCP handshake' },
  { id: 'exam_questions', label: 'Exam Set', placeholder: 'e.g., Quadratic equations & roots' },
  { id: 'vocabulary', label: 'Vocab Builder', placeholder: 'e.g., 5 words on ecosystems' },
] as const;

export const PracticeToolsView: React.FC<PracticeToolsViewProps> = ({
  profile,
  isOnline,
  initialTopic,
  onSaveQuizAttempt,
  onSaveNote,
  onQuotaUpdate,
}) => {
  const [tab, setTab] = useState<ArenaTab>('speed');

  // === SPEED DRILL ARCADE ===
  const [drillDiff, setDrillDiff] = useState<DifficultyLevel>('beginner');
  const [drillRunning, setDrillRunning] = useState(false);
  const [drillDone, setDrillDone] = useState(false);
  const [timeLeft, setTimeLeft] = useState(45);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [drillQ, setDrillQ] = useState<SpeedQuestion>(() => generateSpeedQuestion('beginner'));
  const [lastFlash, setLastFlash] = useState<'hit' | 'miss' | null>(null);

  useEffect(() => {
    if (!drillRunning) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setDrillRunning(false);
          setDrillDone(true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [drillRunning]);

  const startDrill = () => {
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setTotalAnswered(0);
    setTimeLeft(45);
    setDrillDone(false);
    setDrillQ(generateSpeedQuestion(drillDiff));
    setDrillRunning(true);
    setLastFlash(null);
  };

  const answerDrill = (choice: number) => {
    if (!drillRunning) return;
    setTotalAnswered((n) => n + 1);
    if (choice === drillQ.answer) {
      const nextStreak = streak + 1;
      const bonus = nextStreak >= 5 ? 20 : nextStreak >= 3 ? 15 : 10;
      setScore((s) => s + bonus);
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      setLastFlash('hit');
    } else {
      setStreak(0);
      setLastFlash('miss');
    }
    window.setTimeout(() => setLastFlash(null), 220);
    setDrillQ(generateSpeedQuestion(drillDiff));
  };

  // === LIVE AI QUIZ ===
  const [quizSubject, setQuizSubject] = useState(
    initialTopic?.subject || profile.interests?.[0] || 'Mathematics'
  );
  const [quizTopic, setQuizTopic] = useState(initialTopic?.topic || 'Circles & Geometry');
  const [quizDiff, setQuizDiff] = useState<DifficultyLevel>('beginner');
  const [quizLang, setQuizLang] = useState<Language>(profile.language || 'en');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  // Add Your Own Quiz Question state (works online & offline)
  const [addingCustomQ, setAddingCustomQ] = useState(false);
  const [customQPrompt, setCustomQPrompt] = useState('');
  const [customQOptions, setCustomQOptions] = useState('');
  const [customQAnswer, setCustomQAnswer] = useState('');
  const [customQExplain, setCustomQExplain] = useState('');

  const handleAddOwnQuizQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQPrompt.trim() || !customQAnswer.trim()) return;
    const opts = customQOptions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const newQ: QuizQuestion = {
      id: safeId('cq'),
      type: opts.length >= 2 ? 'mcq' : 'conceptual',
      question: customQPrompt.trim().slice(0, 500),
      options: opts.length >= 2 ? opts : undefined,
      answer: customQAnswer.trim().slice(0, 200),
      hint: '',
      explanation: customQExplain.trim().slice(0, 500) || `Verified answer: ${customQAnswer.trim()}`,
      topic: quizTopic.trim() || 'Custom Practice',
    };
    setQuestions((prev) => [...prev, newQ]);
    setSubmitted(false);
    setCustomQPrompt('');
    setCustomQOptions('');
    setCustomQAnswer('');
    setCustomQExplain('');
    setAddingCustomQ(false);
  };

  useEffect(() => {
    if (initialTopic) {
      setQuizSubject(initialTopic.subject);
      setQuizTopic(initialTopic.topic);
      setTab('quiz');
    }
  }, [initialTopic?.nonce]);

  const handleGenerateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setQuizError('Offline mode: use Speed Drill or STEM Lab without internet.');
      return;
    }
    setQuizLoading(true);
    setQuizError('');
    setSubmitted(false);
    setAnswers({});
    try {
      const headers = await buildApiHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subject: quizSubject,
          topic: quizTopic,
          difficulty: quizDiff,
          language: quizLang,
          board: profile.board,
          grade: profile.grade,
          count: 5,
        }),
      });
      const quota = extractQuotaFromResponse(res);
      if (quota) onQuotaUpdate?.(quota);
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.questions)) {
        throw new Error(data?.error || 'Could not generate quiz.');
      }
      setQuestions(data.questions);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Quiz error.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    setSubmitted(true);
    let correctCount = 0;
    const weakTopics: string[] = [];
    questions.forEach((q) => {
      if (isQuizAnswerMatch(answers[q.id] || '', q.answer, q.options)) {
        correctCount += 1;
      } else if (q.topic) {
        weakTopics.push(q.topic);
      }
    });
    await onSaveQuizAttempt({
      id: safeId('quiz'),
      userId: profile.userId,
      subject: quizSubject,
      topic: quizTopic,
      difficulty: quizDiff,
      language: quizLang,
      score: correctCount,
      totalQuestions: Math.max(1, questions.length),
      weakTopics: Array.from(new Set(weakTopics)),
      createdAt: new Date().toISOString(),
    });
  };

  // === OFFLINE STEM LAB ===
  const [stemTool, setStemTool] = useState<
    'calc' | 'eq' | 'graph' | 'chem' | 'periodic' | 'physics' | 'unit'
  >('eq');

  // === AI STUDY TOOLS ===
  const [aiToolId, setAiToolId] = useState<string>('formula_finder');
  const [aiToolPrompt, setAiToolPrompt] = useState('');
  const [aiToolLang, setAiToolLang] = useState<Language>(profile.language || 'en');
  const [aiToolResult, setAiToolResult] = useState('');
  const [aiToolLoading, setAiToolLoading] = useState(false);
  const [aiToolErr, setAiToolErr] = useState('');
  const [toolSaved, setToolSaved] = useState(false);

  const runAiTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiToolPrompt.trim()) return;
    if (!isOnline) {
      setAiToolErr('You are offline. Switch to Speed Drill or STEM Lab for offline tools.');
      return;
    }
    setAiToolLoading(true);
    setAiToolErr('');
    setAiToolResult('');
    setToolSaved(false);
    try {
      const headers = await buildApiHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/tools/ai', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          tool: aiToolId,
          prompt: aiToolPrompt.trim(),
          language: aiToolLang,
          grade: profile.grade,
          board: profile.board,
        }),
      });
      const quota = extractQuotaFromResponse(res);
      if (quota) onQuotaUpdate?.(quota);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Tool request failed.');
      setAiToolResult(data.text || '');
    } catch (err) {
      setAiToolErr(err instanceof Error ? err.message : 'Unable to run tool.');
    } finally {
      setAiToolLoading(false);
    }
  };

  return (
    <div className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      {/* Arena Header */}
      <div className="pt-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Practice Arena &amp; STEM Lab
          </h1>
          <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
            Offline STEM calculators, 45-second speed sprints, AI quizzes, and smart study generators.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'speed', label: 'Speed Sprint', icon: Zap },
              { id: 'quiz', label: 'AI Quiz', icon: Trophy },
              { id: 'stem', label: 'STEM Lab', icon: Calculator },
              { id: 'ai_tools', label: 'Study Tools', icon: Wrench },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`gemini-chip ${active ? 'gemini-chip-active' : ''}`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= TAB 1: SPEED DRILL ARCADE ================= */}
      {tab === 'speed' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 pt-card p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-3 gap-3 tabular-nums">
              <div
                className="p-3.5 rounded-2xl text-center"
                style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
              >
                <div className="pt-label justify-center">
                  <Timer className="w-3.5 h-3.5" />
                  <span>Time</span>
                </div>
                <div
                  className="text-2xl font-semibold mt-1"
                  style={{ color: timeLeft <= 10 ? 'var(--danger)' : 'var(--accent)' }}
                >
                  {timeLeft}s
                </div>
              </div>
              <div
                className="p-3.5 rounded-2xl text-center"
                style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
              >
                <div className="pt-label justify-center">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Score</span>
                </div>
                <div className="text-2xl font-semibold mt-1" style={{ color: 'var(--gold)' }}>
                  {score}
                </div>
              </div>
              <div
                className="p-3.5 rounded-2xl text-center"
                style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
              >
                <div className="pt-label justify-center">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Streak</span>
                </div>
                <div
                  className="text-2xl font-semibold mt-1"
                  style={{ color: streak >= 3 ? 'var(--success)' : 'var(--text-primary)' }}
                >
                  {streak}×
                </div>
              </div>
            </div>

            {!drillRunning && !drillDone && (
              <div className="py-8 text-center space-y-5">
                <span
                  className="w-14 h-14 rounded-full inline-flex items-center justify-center mx-auto"
                  style={{ background: 'var(--selected)', color: 'var(--accent)' }}
                >
                  <Zap className="w-7 h-7" />
                </span>
                <div>
                  <h2 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                    45-Second STEM Sprint
                  </h2>
                  <p
                    className="text-[13.5px] mt-1 max-w-md mx-auto"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Solve quick arithmetic, geometry radius, algebra, and Ohm&apos;s Law prompts.
                    Works 100% offline.
                  </p>
                </div>

                <div className="flex justify-center gap-2">
                  {(['beginner', 'intermediate', 'advanced'] as DifficultyLevel[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDrillDiff(d)}
                      className={`gemini-chip capitalize ${
                        drillDiff === d ? 'gemini-chip-active' : ''
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <button type="button" onClick={startDrill} className="pt-btn pt-btn-primary px-6 py-3">
                  <Play className="w-4 h-4" />
                  <span>Start Sprint</span>
                </button>
              </div>
            )}

            {drillRunning && (
              <div
                className="p-6 rounded-2xl text-center space-y-6"
                style={{
                  background: 'var(--page)',
                  border: `2px solid ${
                    lastFlash === 'hit'
                      ? 'var(--success)'
                      : lastFlash === 'miss'
                        ? 'var(--danger)'
                        : 'var(--border-strong)'
                  }`,
                }}
              >
                <span className="pt-badge" style={{ color: 'var(--accent)' }}>
                  {drillQ.tag}
                </span>
                <div
                  className="text-2xl sm:text-3xl font-semibold tabular-nums"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {drillQ.prompt}
                </div>
                <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
                  {drillQ.choices.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => answerDrill(c)}
                      className="py-3.5 rounded-2xl text-lg font-semibold tabular-nums cursor-pointer transition-colors"
                      style={{
                        background: 'var(--panel)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {drillDone && (
              <div className="py-8 text-center space-y-5">
                <span
                  className="w-14 h-14 rounded-full inline-flex items-center justify-center mx-auto"
                  style={{ background: 'var(--selected)', color: 'var(--gold)' }}
                >
                  <Trophy className="w-7 h-7" />
                </span>
                <h2 className="text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Sprint Complete · {score} pts
                </h2>
                <p className="text-sm tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  Answered {totalAnswered} prompts · Best streak: {bestStreak}×
                </p>
                <button type="button" onClick={startDrill} className="pt-btn pt-btn-primary">
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 pt-card p-6 space-y-4">
            <span className="pt-label">Scoring Rules</span>
            <ul className="space-y-2.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              <li
                className="p-3 rounded-xl"
                style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
              >
                <strong style={{ color: 'var(--accent)' }}>+10 pts</strong> — Correct answer
              </li>
              <li
                className="p-3 rounded-xl"
                style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
              >
                <strong style={{ color: 'var(--success)' }}>+15 pts</strong> — 3+ streak combo
              </li>
              <li
                className="p-3 rounded-xl"
                style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
              >
                <strong style={{ color: 'var(--gold)' }}>+20 pts</strong> — 5+ unstoppable streak
              </li>
            </ul>
            <div className="pt-dither-divider" />
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Switch to AI Quiz for custom multi-format questions with step-by-step explanations.
            </p>
          </div>
        </div>
      )}

      {/* ================= TAB 2: AI QUIZ ================= */}
      {tab === 'quiz' && (
        <div className="space-y-5">
          <form
            onSubmit={handleGenerateQuiz}
            className="pt-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="pt-label block mb-1.5">Subject</label>
              <input
                value={quizSubject}
                onChange={(e) => setQuizSubject(e.target.value)}
                className="pt-input"
                required
              />
            </div>
            <div className="lg:col-span-2">
              <label className="pt-label block mb-1.5">Topic</label>
              <input
                value={quizTopic}
                onChange={(e) => setQuizTopic(e.target.value)}
                className="pt-input"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="pt-label block mb-1.5">Level</label>
                <select
                  value={quizDiff}
                  onChange={(e) => setQuizDiff(e.target.value as DifficultyLevel)}
                  className="pt-input"
                >
                  <option value="beginner">Easy</option>
                  <option value="intermediate">Medium</option>
                  <option value="advanced">Hard</option>
                </select>
              </div>
              <div>
                <label className="pt-label block mb-1.5">Language</label>
                <select
                  value={quizLang}
                  onChange={(e) => setQuizLang(e.target.value as Language)}
                  className="pt-input"
                >
                  <option value="en">EN</option>
                  <option value="hi">HI</option>
                  <option value="mr">MR</option>
                </select>
              </div>
            </div>
            <button type="submit" disabled={quizLoading} className="pt-btn pt-btn-primary h-[42px]">
              {quizLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{quizLoading ? 'Building...' : 'Generate Quiz'}</span>
            </button>
          </form>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Generate with AI or add your own custom questions anytime (even offline).
            </span>
            <button
              type="button"
              onClick={() => setAddingCustomQ((v) => !v)}
              className="pt-btn pt-btn-gold text-xs shrink-0"
            >
              {addingCustomQ ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{addingCustomQ ? 'Cancel' : 'Add Own Question'}</span>
            </button>
          </div>

          {addingCustomQ && (
            <form onSubmit={handleAddOwnQuizQuestion} className="pt-card p-5 space-y-3">
              <span className="pt-label" style={{ color: 'var(--accent)' }}>
                Add Your Own Practice Question
              </span>
              <input
                type="text"
                value={customQPrompt}
                onChange={(e) => setCustomQPrompt(e.target.value)}
                placeholder="Question prompt (e.g., What is the SI unit of electric current?)"
                className="pt-input text-xs"
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={customQOptions}
                  onChange={(e) => setCustomQOptions(e.target.value)}
                  placeholder="Optional MCQ choices separated by commas (e.g., Volt, Ampere, Ohm, Watt)"
                  className="pt-input text-xs"
                />
                <input
                  type="text"
                  value={customQAnswer}
                  onChange={(e) => setCustomQAnswer(e.target.value)}
                  placeholder="Correct answer (e.g., Ampere)"
                  className="pt-input text-xs"
                  required
                />
              </div>
              <input
                type="text"
                value={customQExplain}
                onChange={(e) => setCustomQExplain(e.target.value)}
                placeholder="Step-by-step explanation (optional)"
                className="pt-input text-xs"
              />
              <div className="flex justify-end">
                <button type="submit" className="pt-btn pt-btn-primary text-xs">
                  Add to Quiz
                </button>
              </div>
            </form>
          )}

          {quizError && (
            <div
              className="p-3.5 rounded-2xl text-xs font-medium"
              style={{
                background: 'var(--panel)',
                border: '1px solid var(--danger)',
                color: 'var(--danger)',
              }}
            >
              {quizError}
            </div>
          )}

          {questions.length > 0 && (
            <div className="space-y-4">
              {questions.map((q, idx) => {
                const userVal = answers[q.id] || '';
                const isCorrect =
                  submitted && isQuizAnswerMatch(userVal, q.answer, q.options);
                return (
                  <div key={q.id} className="pt-card p-5 space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3
                        className="text-[15px] font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <span style={{ color: 'var(--accent)' }}>{idx + 1}.</span> {q.question}
                      </h3>
                      <span className="pt-badge shrink-0">{q.type.replace('_', ' ')}</span>
                    </div>

                    {q.options && q.options.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {q.options.map((opt) => {
                          const picked = userVal === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={submitted}
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                              className="p-3.5 rounded-xl text-left text-[13.5px] cursor-pointer transition-colors"
                              style={{
                                background: picked ? 'var(--selected)' : 'var(--page)',
                                border: picked
                                  ? '1.5px solid var(--accent)'
                                  : '1px solid var(--border)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <input
                        disabled={submitted}
                        value={userVal}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder="Type your answer..."
                        className="pt-input max-w-md"
                      />
                    )}

                    {submitted && (
                      <div
                        className="p-4 rounded-xl space-y-1.5 text-[13px]"
                        style={{
                          background: 'var(--page)',
                          border: `1px solid ${isCorrect ? 'var(--success)' : 'var(--danger)'}`,
                        }}
                      >
                        <div
                          className="inline-flex items-center gap-1.5 font-semibold"
                          style={{ color: isCorrect ? 'var(--success)' : 'var(--danger)' }}
                        >
                          {isCorrect ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          <span>{isCorrect ? 'Correct!' : `Answer: ${q.answer}`}</span>
                        </div>
                        <p style={{ color: 'var(--text-secondary)' }}>{q.explanation}</p>
                      </div>
                    )}
                  </div>
                );
              })}

              {!submitted && (
                <button
                  type="button"
                  onClick={() => void handleSubmitQuiz()}
                  className="pt-btn pt-btn-primary px-6 py-3"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Submit &amp; Grade Quiz</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: OFFLINE STEM LAB ================= */}
      {tab === 'stem' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'eq', label: 'Equation & Mistake Check' },
                { id: 'calc', label: 'Scientific Calculator' },
                { id: 'graph', label: 'Graph Plotter' },
                { id: 'chem', label: 'Chem Balancer' },
                { id: 'periodic', label: 'Periodic Table' },
                { id: 'physics', label: 'Physics Formulas' },
                { id: 'unit', label: 'Unit Converter' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStemTool(st.id)}
                className={`gemini-chip ${stemTool === st.id ? 'gemini-chip-active' : ''}`}
              >
                <Atom className="w-3.5 h-3.5" />
                <span>{st.label}</span>
              </button>
            ))}
          </div>

          <div className="pt-card p-5 sm:p-6">
            {stemTool === 'eq' && <EquationSolverTool />}
            {stemTool === 'calc' && <ScientificCalculatorTool />}
            {stemTool === 'graph' && <GraphPlotterTool />}
            {stemTool === 'chem' && <ChemBalancerTool />}
            {stemTool === 'periodic' && <PeriodicTableTool />}
            {stemTool === 'physics' && (
              <PhysicsFormulaExplorerTool language={profile.language || 'en'} />
            )}
            {stemTool === 'unit' && <UnitConverterTool />}
          </div>
        </div>
      )}

      {/* ================= TAB 4: AI STUDY TOOLS ================= */}
      {tab === 'ai_tools' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {AI_TOOL_DEFS.map((td) => (
              <button
                key={td.id}
                type="button"
                onClick={() => setAiToolId(td.id)}
                className={`gemini-chip ${aiToolId === td.id ? 'gemini-chip-active' : ''}`}
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>{td.label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={runAiTool} className="pt-card p-5 sm:p-6 space-y-4">
            <textarea
              value={aiToolPrompt}
              onChange={(e) => setAiToolPrompt(e.target.value)}
              rows={3}
              placeholder={AI_TOOL_DEFS.find((d) => d.id === aiToolId)?.placeholder}
              className="pt-input resize-y"
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2">
                <span className="pt-label">Language:</span>
                <select
                  value={aiToolLang}
                  onChange={(e) => setAiToolLang(e.target.value as Language)}
                  className="pt-input w-auto py-1.5"
                >
                  <option value="en">English (EN)</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                  <option value="mr">Marathi (मराठी)</option>
                </select>
              </div>
              <button type="submit" disabled={aiToolLoading} className="pt-btn pt-btn-primary">
                {aiToolLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{aiToolLoading ? 'Generating...' : 'Generate'}</span>
              </button>
            </div>
          </form>

          {aiToolErr && (
            <div
              className="p-3.5 rounded-2xl text-xs font-medium"
              style={{
                background: 'var(--panel)',
                border: '1px solid var(--danger)',
                color: 'var(--danger)',
              }}
            >
              {aiToolErr}
            </div>
          )}

          {aiToolResult && (
            <div className="pt-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="pt-label" style={{ color: 'var(--accent)' }}>
                  Generated Study Material
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveNote(aiToolPrompt.slice(0, 60), aiToolResult, 'Study Tool');
                    setToolSaved(true);
                  }}
                  className="pt-btn pt-btn-gold text-xs"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{toolSaved ? 'Saved to Vault' : 'Save to Vault'}</span>
                </button>
              </div>
              <MarkdownView content={aiToolResult} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
