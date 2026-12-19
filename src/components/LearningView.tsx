import React from 'react';
import { Award, Flame, MessageSquare, Target, Trophy } from 'lucide-react';
import type { Conversation, QuizAttempt, SavedNote, StudentProfile } from '../types/app';
import { PixelAvatar } from './PixelAvatar';

interface LearningViewProps {
  profile: StudentProfile;
  quizzes: QuizAttempt[];
  conversations: Conversation[];
  notes: SavedNote[];
  onPracticeTopic: (subject: string, topic: string) => void;
  onResumeConversation: (convId: string) => void;
}

export const LearningView: React.FC<LearningViewProps> = ({
  profile,
  quizzes,
  conversations,
  notes,
  onPracticeTopic,
  onResumeConversation,
}) => {
  const avgPct =
    quizzes.length > 0
      ? Math.round(
          (quizzes.reduce((acc, q) => acc + q.score / Math.max(1, q.totalQuestions), 0) /
            quizzes.length) *
            100
        )
      : 0;

  const subjectMap = new Map<string, { score: number; total: number }>();
  quizzes.forEach((q) => {
    const cur = subjectMap.get(q.subject) || { score: 0, total: 0 };
    subjectMap.set(q.subject, {
      score: cur.score + q.score,
      total: cur.total + q.totalQuestions,
    });
  });

  const subjectStats = Array.from(subjectMap.entries()).map(([subject, s]) => ({
    subject,
    pct: Math.round((s.score / Math.max(1, s.total)) * 100),
    attempts: s.total,
  }));

  const weakTopics = Array.from(
    new Set(quizzes.flatMap((q) => q.weakTopics || []).filter(Boolean))
  ).slice(0, 6);

  return (
    <div className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="pt-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PixelAvatar avatarId={profile.avatarId} size={54} animated />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {profile.displayName}&apos;s Learning Activity
            </h1>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {profile.grade} · {profile.goal}
            </p>
          </div>
        </div>
        <span className="pt-badge" style={{ color: 'var(--gold)' }}>
          <Flame className="w-3.5 h-3.5" />
          <span>{profile.streakDays} day streak</span>
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        {[
          { label: 'Questions Solved', value: profile.questionsSolved, icon: MessageSquare, color: 'var(--accent)' },
          { label: 'Avg Quiz Accuracy', value: `${avgPct}%`, icon: Target, color: 'var(--success)' },
          { label: 'Quizzes Completed', value: quizzes.length, icon: Trophy, color: 'var(--gold)' },
          { label: 'Saved Items', value: notes.length, icon: Award, color: 'var(--cyan)' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="pt-card p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  {k.label}
                </span>
                <span
                  className="w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0"
                  style={{ background: 'var(--page)', color: k.color }}
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                {k.value}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Subject Mastery Bars */}
        <div className="lg:col-span-7 pt-card p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              Subject Mastery
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Accuracy across completed AI quizzes
            </p>
          </div>

          {subjectStats.length === 0 ? (
            <div
              className="p-6 rounded-2xl text-center space-y-3"
              style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
            >
              <p className="text-[13.5px]" style={{ color: 'var(--text-secondary)' }}>
                Complete an AI Quiz in the Practice Arena to track your subject mastery here.
              </p>
              <button
                type="button"
                onClick={() =>
                  onPracticeTopic(profile.interests?.[0] || 'Mathematics', 'Fundamentals')
                }
                className="pt-btn pt-btn-primary text-xs"
              >
                <span>Start Practice Quiz</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {subjectStats.map((s) => (
                <div key={s.subject} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px] font-medium">
                    <span style={{ color: 'var(--text-primary)' }}>{s.subject}</span>
                    <span
                      className="tabular-nums font-semibold"
                      style={{
                        color:
                          s.pct >= 75
                            ? 'var(--success)'
                            : s.pct >= 50
                              ? 'var(--gold)'
                              : 'var(--danger)',
                      }}
                    >
                      {s.pct}%
                    </span>
                  </div>
                  <div
                    className="h-2.5 w-full rounded-full overflow-hidden"
                    style={{ background: 'var(--page)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(4, s.pct)}%`,
                        background:
                          s.pct >= 75
                            ? 'var(--success)'
                            : s.pct >= 50
                              ? 'var(--gold)'
                              : 'var(--danger)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {weakTopics.length > 0 && (
            <div className="pt-4 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
              <span className="pt-label">Focus Areas to Reinforce</span>
              <div className="flex flex-wrap gap-2">
                {weakTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => onPracticeTopic('General', topic)}
                    className="gemini-chip h-8 px-3 text-xs"
                  >
                    <span>Practice: {topic}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Recent Tutor Sessions */}
        <div className="lg:col-span-5 pt-card p-6 space-y-3.5">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              Recent Chats
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Jump back into any tutor conversation
            </p>
          </div>

          {conversations.length === 0 ? (
            <p
              className="text-[13px] p-4 rounded-2xl"
              style={{
                background: 'var(--page)',
                border: '1px solid var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              No tutor chats saved yet. Ask a question in Chat to begin tracking history.
            </p>
          ) : (
            <div className="space-y-2.5">
              {conversations.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onResumeConversation(c.id)}
                  className="pt-card-interactive w-full text-left p-3.5 block cursor-pointer"
                >
                  <div
                    className="text-[13.5px] font-semibold truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {c.title}
                  </div>
                  <div
                    className="flex items-center justify-between text-[11px] mt-1 tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>
                      {c.subject} · {c.language.toUpperCase()}
                    </span>
                    <span>{c.messageCount} messages</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
