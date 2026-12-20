import React, { useMemo } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  Flame,
  MessageSquare,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type {
  Conversation,
  DoubtTopicStat,
  QuizAttempt,
  SavedNote,
  StudentProfile,
} from '../types/app';
import { detectSubjectAndTopic } from '../utils/subjectDetector';
import { PixelAvatar } from './PixelAvatar';

interface LearningViewProps {
  profile: StudentProfile;
  quizzes: QuizAttempt[];
  conversations: Conversation[];
  notes: SavedNote[];
  doubtStats: DoubtTopicStat[];
  onPracticeTopic: (subject: string, topic: string) => void;
  onTeachTopic: (subject: string, topic: string) => void;
  onResumeConversation: (convId: string) => void;
}

export const LearningView: React.FC<LearningViewProps> = ({
  profile,
  quizzes,
  conversations,
  notes,
  doubtStats,
  onPracticeTopic,
  onTeachTopic,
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

  // Build Weak-Topic Analytics ("kaunse topics se sabse zyada doubts aaye"):
  // Combines explicit doubtStats recorded on every question with fallback detection from past conversations
  const rankedDoubtTopics = useMemo<DoubtTopicStat[]>(() => {
    if (doubtStats.length > 0) {
      return [...doubtStats].sort(
        (a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt)
      );
    }
    const map = new Map<string, DoubtTopicStat>();
    conversations.forEach((c) => {
      const detected = detectSubjectAndTopic(`${c.title} ${c.lastMessage}`);
      const subj = c.subject && c.subject !== 'General' ? c.subject : detected.subject;
      const top = c.topic || detected.topic || c.title.slice(0, 42);
      const key = `${subj.toLowerCase()}::${top.toLowerCase()}`;
      const existing = map.get(key);
      const increment = Math.max(1, Math.ceil((c.messageCount || 2) / 2));
      if (existing) {
        existing.count += increment;
        if (c.updatedAt > existing.lastAskedAt) existing.lastAskedAt = c.updatedAt;
      } else {
        map.set(key, {
          subject: subj,
          topic: top,
          count: increment,
          lastAskedAt: c.updatedAt,
        });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt)
    );
  }, [doubtStats, conversations]);

  const maxDoubtCount = Math.max(
    1,
    ...rankedDoubtTopics.map((d) => d.count)
  );

  // Subject-level doubt distribution
  const subjectDoubtDistribution = useMemo(() => {
    const map = new Map<string, number>();
    rankedDoubtTopics.forEach((item) => {
      map.set(item.subject, (map.get(item.subject) || 0) + item.count);
    });
    const total = Math.max(
      1,
      Array.from(map.values()).reduce((acc, v) => acc + v, 0)
    );
    return Array.from(map.entries())
      .map(([subject, count]) => ({
        subject,
        count,
        sharePct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  }, [rankedDoubtTopics]);

  // Combined Priority Weak Topics (missed quiz questions + top recurring doubt topics)
  const priorityWeakTopics = useMemo(() => {
    const items: Array<{ subject: string; topic: string; reason: string }> = [];
    const seen = new Set<string>();

    rankedDoubtTopics
      .filter((d) => d.count >= 2)
      .slice(0, 4)
      .forEach((d) => {
        const k = d.topic.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          items.push({
            subject: d.subject,
            topic: d.topic,
            reason: `${d.count} doubts asked`,
          });
        }
      });

    quizzes.forEach((q) => {
      (q.weakTopics || []).filter(Boolean).forEach((wt) => {
        const k = wt.toLowerCase();
        if (!seen.has(k) && items.length < 8) {
          seen.add(k);
          items.push({
            subject: q.subject || 'General',
            topic: wt,
            reason: 'Missed in quiz',
          });
        }
      });
    });

    if (items.length === 0 && rankedDoubtTopics.length > 0) {
      rankedDoubtTopics.slice(0, 3).forEach((d) => {
        items.push({
          subject: d.subject,
          topic: d.topic,
          reason: `${d.count} doubt${d.count > 1 ? 's' : ''}`,
        });
      });
    }

    return items;
  }, [rankedDoubtTopics, quizzes]);

  return (
    <div className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="pt-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PixelAvatar avatarId={profile.avatarId} size={54} animated />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {profile.displayName}&apos;s Learning &amp; Weak-Topic Analytics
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
          { label: 'Doubts Solved', value: profile.questionsSolved, icon: MessageSquare, color: 'var(--accent)' },
          { label: 'Topics Tracked', value: rankedDoubtTopics.length, icon: BarChart3, color: 'var(--cyan)' },
          { label: 'Avg Quiz Accuracy', value: `${avgPct}%`, icon: Target, color: 'var(--success)' },
          { label: 'Saved & Bookmarked', value: notes.length + conversations.filter((c) => c.starred).length, icon: Award, color: 'var(--gold)' },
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

      {/* Weak-Topic Analytics: Most Asked Doubt Topics */}
      <div className="pt-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 mb-1">
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span className="pt-label">Weak-Topic Analytics</span>
            </div>
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              Topics Where You Ask the Most Doubts
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Automatically detects subject &amp; concept from every question so you know exactly which topics need revision first.
            </p>
          </div>

          {subjectDoubtDistribution.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {subjectDoubtDistribution.slice(0, 4).map((sd) => (
                <span key={sd.subject} className="pt-badge tabular-nums">
                  <strong style={{ color: 'var(--accent)' }}>{sd.subject}</strong>
                  <span>· {sd.count} ({sd.sharePct}%)</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {rankedDoubtTopics.length === 0 ? (
          <div
            className="p-6 rounded-2xl text-center space-y-3"
            style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
          >
            <p className="text-[13.5px]" style={{ color: 'var(--text-secondary)' }}>
              Ask any doubt in VidyaMitra Chat — your recurring subjects and weak topics will be analyzed and ranked here automatically!
            </p>
            <button
              type="button"
              onClick={() => onTeachTopic('Physics', "Ohm's Law & Circuits")}
              className="pt-btn pt-btn-primary text-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Try Asking a Sample Doubt</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {rankedDoubtTopics.slice(0, 8).map((item, index) => {
              const barPct = Math.max(12, Math.round((item.count / maxDoubtCount) * 100));
              const isHighDoubt = index === 0 || item.count >= 2;
              return (
                <div
                  key={`${item.subject}-${item.topic}`}
                  className="p-4 rounded-2xl space-y-3"
                  style={{
                    background: 'var(--page)',
                    border: isHighDoubt ? '1px solid var(--border-strong)' : '1px solid var(--border)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="pt-badge text-[10.5px]" style={{ color: 'var(--accent)' }}>
                          {item.subject}
                        </span>
                        {isHighDoubt && (
                          <span
                            className="inline-flex items-center gap-1 text-[10.5px] font-semibold"
                            style={{ color: 'var(--warning)' }}
                          >
                            <AlertCircle className="w-3 h-3" />
                            Needs Focus
                          </span>
                        )}
                      </div>
                      <h3
                        className="text-[14px] font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.topic}
                      </h3>
                    </div>

                    <span
                      className="px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums shrink-0"
                      style={{
                        background: isHighDoubt ? 'var(--selected)' : 'var(--panel)',
                        color: isHighDoubt ? 'var(--selected-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {item.count} {item.count === 1 ? 'doubt' : 'doubts'}
                    </span>
                  </div>

                  <div
                    className="h-2 w-full rounded-full overflow-hidden"
                    style={{ background: 'var(--panel)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${barPct}%`,
                        background: isHighDoubt ? 'var(--warning)' : 'var(--accent)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      Last asked: {item.lastAskedAt.slice(0, 10)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onTeachTopic(item.subject, item.topic)}
                        className="gemini-chip h-7 px-2.5 text-[11.5px]"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Learn Simpler</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPracticeTopic(item.subject, item.topic)}
                        className="gemini-chip h-7 px-2.5 text-[11.5px]"
                      >
                        <Trophy className="w-3 h-3" />
                        <span>Practice Quiz</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {priorityWeakTopics.length > 0 && (
          <div className="pt-4 space-y-2.5" style={{ borderTop: '1px solid var(--border)' }}>
            <span className="pt-label">Priority Revision Radar (Doubts + Quiz Mistakes)</span>
            <div className="flex flex-wrap gap-2">
              {priorityWeakTopics.map((wt) => (
                <button
                  key={`${wt.subject}-${wt.topic}`}
                  type="button"
                  onClick={() => onPracticeTopic(wt.subject, wt.topic)}
                  className="gemini-chip h-8 px-3 text-xs"
                  title={`${wt.subject} · ${wt.reason}`}
                >
                  <span>{wt.topic}</span>
                  <span className="opacity-70 text-[11px]">({wt.reason})</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Subject Mastery Bars */}
        <div className="lg:col-span-7 pt-card p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              Quiz Subject Mastery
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
                  onPracticeTopic(
                    rankedDoubtTopics[0]?.subject || profile.interests?.[0] || 'Mathematics',
                    rankedDoubtTopics[0]?.topic || 'Fundamentals'
                  )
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
        </div>

        {/* Recent & Bookmarked Tutor Sessions */}
        <div className="lg:col-span-5 pt-card p-6 space-y-3.5">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              Recent &amp; Starred Doubts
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
              {[...conversations]
                .sort((a, b) => Number(Boolean(b.starred)) - Number(Boolean(a.starred)))
                .slice(0, 6)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onResumeConversation(c.id)}
                    className="pt-card-interactive w-full text-left p-3.5 block cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[13.5px] font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {c.title}
                      </span>
                      {c.starred && (
                        <Star
                          className="w-3.5 h-3.5 shrink-0 fill-current"
                          style={{ color: 'var(--gold)' }}
                        />
                      )}
                    </div>
                    <div
                      className="flex items-center justify-between text-[11px] mt-1 tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>
                        {c.subject}
                        {c.topic ? ` · ${c.topic}` : ''} · {c.language.toUpperCase()}
                      </span>
                      <span>{c.messageCount} msgs</span>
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
