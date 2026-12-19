export type Language = 'en' | 'hi' | 'mr';

export type BoardName =
  | 'Maharashtra State Board'
  | 'CBSE'
  | 'ICSE'
  | 'Other State Board';

export type ExplanationStyle = 'simple' | 'detailed' | 'exam';
export type FontSizeScale = 'sm' | 'md' | 'lg';
export type ThemeMode = 'light' | 'dark';
export type NoteKind = 'note' | 'explanation' | 'flashcard' | 'bookmark' | 'whiteboard';
export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export type LearningMode =
  | 'doubt'
  | 'mistake'
  | 'zero'
  | 'exam'
  | 'practice'
  | 'quiz'
  | 'homework'
  | 'conversation'
  | 'revision';

export type NavTab =
  | 'home'
  | 'tutor'
  | 'practice'
  | 'saved'
  | 'learning'
  | 'profile';

export interface StudentProfile {
  userId: string;
  displayName: string;
  email?: string;
  language: Language;
  grade: string;
  board: BoardName;
  subjects: string[];
  goal: string;
  explanationStyle: ExplanationStyle;
  fontSize: FontSizeScale;
  theme: ThemeMode;
  voiceRate: number;
  dailyGoalMinutes: number;
  streakDays: number;
  questionsSolved: number;
  studyMinutes: number;
  // Local-only extended personalization fields (kept out of strict Firestore rules)
  avatarId?: string;
  interests?: string[];
  onboardingDone?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VideoRecommendation {
  title: string;
  url: string;
  channel: string;
  language: string;
  videoId?: string;
  thumbnailUrl?: string;
  duration?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: LearningMode;
  language: Language;
  attachmentName?: string;
  videos?: VideoRecommendation[];
  translations?: Record<string, string>;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  mode: LearningMode;
  subject: string;
  language: Language;
  lastMessage: string;
  messageCount: number;
  messages: TutorMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedNote {
  id: string;
  userId: string;
  title: string;
  content: string;
  subject: string;
  topic: string;
  language: Language;
  kind: NoteKind;
  offlineSaved: boolean;
  whiteboardJson?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'fill_blank' | 'numerical' | 'conceptual';
  question: string;
  options?: string[];
  answer: string;
  hint: string;
  explanation: string;
  topic: string;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  subject: string;
  topic: string;
  difficulty: DifficultyLevel;
  language: Language;
  score: number;
  totalQuestions: number;
  weakTopics: string[];
  createdAt: string;
}

export interface AttachmentPayload {
  name: string;
  mimeType: string;
  base64: string;
  sizeBytes: number;
}
