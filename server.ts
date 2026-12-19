import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client (API key stays strictly on the server)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL_FAST = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// HTTP Security Headers Middleware
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'geolocation=(), payment=(), usb=(), camera=()');
  if (isProd) {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://apis.google.com https://*.firebaseapp.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https://i.ytimg.com https://*.googleusercontent.com",
        "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; '),
    );
  }
  next();
});

app.use(express.json({ limit: '11mb' }));

// Memory-bounded sliding-window rate limiter (35 requests / minute / IP for AI endpoints)
const MAX_RATE_BUCKETS = 5_000;
const WINDOW_MS = 60_000;
const MAX_REQ_PER_WINDOW = 35;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of rateBuckets.entries()) {
    if (now > bucket.resetAt) {
      rateBuckets.delete(ip);
    }
  }
}, WINDOW_MS).unref();

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);

  if (!bucket || now > bucket.resetAt) {
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey) rateBuckets.delete(oldestKey);
    }
    rateBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    next();
    return;
  }

  if (bucket.count >= MAX_REQ_PER_WINDOW) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: 'Too many requests. Please wait a moment before asking again.',
    });
    return;
  }

  bucket.count += 1;
  next();
}

function sanitizeMeta(value: string, maxLen = 80): string {
  return value.replace(/[\r\n\t`<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_ATTACHMENT_BYTES = 7.5 * 1024 * 1024;
const BASE64_BODY_RE = /^[A-Za-z0-9+/=\s]+$/;

function extractCleanBase64(raw: string): string | null {
  const trimmed = raw.trim();
  const body = trimmed.includes(',') ? trimmed.slice(trimmed.indexOf(',') + 1).trim() : trimmed;
  if (!body || !BASE64_BODY_RE.test(body)) return null;
  const compact = body.replace(/\s+/g, '');
  const estimatedBytes = Math.floor((compact.length * 3) / 4);
  if (estimatedBytes <= 0 || estimatedBytes > MAX_ATTACHMENT_BYTES) return null;
  return compact;
}

const LanguageSchema = z.enum(['en', 'hi', 'mr']);
const ModeSchema = z.enum([
  'doubt',
  'mistake',
  'zero',
  'exam',
  'practice',
  'quiz',
  'homework',
  'conversation',
  'revision',
]);

const AttachmentSchema = z.object({
  name: z.string().min(1).max(160),
  mimeType: z.string().refine((v) => ALLOWED_MIMES.has(v.toLowerCase()), {
    message: 'Only JPG, PNG, WebP images and PDF files are supported.',
  }),
  base64: z.string().min(1).max(10_500_000),
});

const TutorRequestSchema = z.object({
  question: z.string().min(1).max(6000),
  mode: ModeSchema.default('doubt'),
  language: LanguageSchema.default('en'),
  subject: z.string().max(80).default('General'),
  grade: z.string().max(40).default('All Levels'),
  board: z.string().max(80).default('General Curriculum'),
  explanationStyle: z.enum(['simple', 'detailed', 'exam']).default('simple'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(6000),
      }),
    )
    .max(12)
    .default([]),
  attachment: AttachmentSchema.optional(),
  askAboutDocumentOnly: z.boolean().optional(),
});

const LANG_INSTRUCTIONS: Record<'en' | 'hi' | 'mr', string> = {
  en: 'Respond in clear, warm, easy-to-read English suitable for Indian students. Use familiar everyday analogies.',
  hi: 'Respond naturally in Hindi (Devanagari script, friendly everyday tone). Do not write stiff literal translations; explain with familiar Indian daily-life analogies (e.g., paani ka pipe, bicycle, kirana shop, train). Keep standard scientific/math terms or symbols clear alongside Hindi.',
  mr: 'Respond naturally in Marathi (Devanagari script, warm respectful teacher tone). Do not write stiff literal translations; use familiar Maharashtra daily-life analogies (e.g., पाण्याचा पाइप, सायकल, शेत, बस प्रवास). Keep mathematical symbols and formulas crisp and clear.',
};

const MODE_INSTRUCTIONS: Record<z.infer<typeof ModeSchema>, string> = {
  doubt: `Follow this structured step-by-step teaching format:
1. **Understand the Question** (also identify Subject, Topic, Difficulty, Input Language)
2. **Given Information**
3. **Core Concept** (with an everyday analogy)
4. **Step-by-Step Solution** (explain *why* each step is needed)
5. **Common Mistake to Avoid**
6. **Final Answer** (verified, include units where applicable)
7. **Quick Verification**
8. **Try One Similar Question** (without revealing its answer yet)`,

  mistake: `You are acting as the **Mistake Detection Engine**. Carefully read the student's attempted solution (text, handwritten image, or PDF):
1. Restate the student's steps clearly.
2. **Pinpoint the Exact First Incorrect Step** (e.g., "Your mistake is in Step 2"). Be gentle and encouraging — never embarrass the student.
3. Explain **Why** that step is mathematically or logically incorrect and name the underlying misconception.
4. Show the **Correct Step-by-Step Solution**.
5. Share a **Rule to Remember** so this mistake won't happen again.
6. Give **One Similar Practice Problem** to confirm understanding.`,

  zero: `Assume the student has **zero prior knowledge** of this topic. Teach gently from absolute fundamentals:
1. Simple Everyday Definition
2. Why It Matters / Real-Life Example
3. Building Blocks (one small idea at a time)
4. Worked Beginner Example
5. Common Everyday Application
6. Two Gentle Check-Your-Understanding Questions`,

  exam: `Generate an **exam-oriented answer** tailored to the student's board syllabus:
1. Concise Definition (for 1-2 mark questions)
2. Key Points / Bullets (structured for scoring marks)
3. Important Formulas or Diagrams (use clear ASCII/text flowcharts where helpful)
4. Model Long Answer Outline (3-5 marks)
5. Frequently Asked Board Questions & Marking Tips`,

  practice: `Act as a guided **Practice With Me** coach:
- Give 1 carefully calibrated practice problem on the student's topic.
- Offer **Hint 1** (gentle nudge) and **Hint 2** (key formula/setup), and encourage the student to attempt it before asking for the full solution.
- If the student already submitted an answer, check it kindly and offer the next challenge.`,

  quiz: `Provide 3 short interactive conceptual check questions (1 MCQ, 1 True/False, 1 Numerical or Reasoning) with clearly separated answer key explanations at the bottom under **Answer Key**.`,

  homework: `Act as a patient **Homework Checker**:
- Read every problem and attempt from the uploaded image, PDF, or text.
- Mark each step clearly (Correct / Needs Correction).
- For any incorrect step, explain the exact error gently and show the corrected solution.
- End with an encouraging summary and one focus topic to revise.`,

  conversation: `Act as a warm, natural **Conversational Tutor** (Socratic style):
- Keep responses focused and conversational (short clear paragraphs).
- Acknowledge the student's thinking, explain the next idea clearly with a relatable analogy, and end with ONE gentle guiding question to check understanding.`,

  revision: `Generate crisp **Exam Revision Material**:
1. Chapter Summary (5-7 key takeaways)
2. Essential Formula / Fact Sheet
3. 5 Quick Flashcards (Q -> A)
4. Rapid Self-Test (3 quick questions)
5. Likely Exam Pitfalls`,
};

function buildSystemInstruction(params: {
  mode: z.infer<typeof ModeSchema>;
  language: 'en' | 'hi' | 'mr';
  subject: string;
  grade: string;
  board: string;
  explanationStyle: 'simple' | 'detailed' | 'exam';
  askAboutDocumentOnly?: boolean;
}): string {
  const safeGrade = sanitizeMeta(params.grade, 40) || 'All Levels';
  const safeBoard = sanitizeMeta(params.board, 80) || 'General Curriculum';
  const safeSubject = sanitizeMeta(params.subject, 80) || 'General';

  const styleNote =
    params.explanationStyle === 'simple'
      ? 'Keep sentences short, approachable, and free of heavy jargon.'
      : params.explanationStyle === 'exam'
        ? 'Prioritize crisp board-exam clarity, formulas, units, and mark-scoring keywords.'
        : 'Provide thorough conceptual depth and multiple examples.';

  const docRule = params.askAboutDocumentOnly
    ? 'DOCUMENT PRIORITY RULE: The student uploaded a textbook page or PDF. Answer primarily from the uploaded material. Clearly label anything from the uploaded document as "[From your document]" and any extra background clarification as "[Additional explanation]".'
    : '';

  return `You are VidyaMitra AI, an exceptionally patient, intelligent, multilingual personal visual teacher built for learners of ALL ages and levels (school, college, competitive exams, self-learners, and professionals).

Student context:
- Grade/Level: ${safeGrade}
- Curriculum Board: ${safeBoard}
- Subject focus: ${safeSubject}
- Preferred Language: ${params.language.toUpperCase()}

Language directive:
${LANG_INSTRUCTIONS[params.language]}
If the student writes in a mixed language (like Hinglish or Marathi-English), understand it completely and reply warmly in their preferred language (${params.language.toUpperCase()}).

Teaching style:
${styleNote}
Never make a student feel bad for asking a basic question. Do not just dump an answer — teach HOW to reach it.

Mode directive (${params.mode}):
${MODE_INSTRUCTIONS[params.mode]}

${docRule}

Strict accuracy rules:
1. Never invent mathematical formulas, historical dates, scientific facts, or URLs.
2. Never output YouTube links or external links unless explicitly grounded by tools.
3. Show proper SI units in science and verify numerical arithmetic step-by-step.
4. If the question or handwriting is ambiguous/unreadable, state that honestly and ask a clarifying question.
5. Distinguish clearly between verified facts and illustrative analogies.
6. Write math using clean Unicode symbols (×, ÷, π, √, ≈, ², ³, ≤, ≥, →, r = d / 2) rather than raw LaTeX dollar-sign commands like \\frac or \\mathbf.`;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 503,
      message: 'The AI tutor service could not verify its API key. Please check your GEMINI_API_KEY configuration.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI tutor quota is temporarily reached. Please wait a moment and try again.',
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'GEMINI_API_KEY is not configured on the server yet.',
    };
  }
  return {
    status: 500,
    message: 'Unable to reach the AI tutor right now. Please check your connection and try again.',
  };
}

function safeExtractYouTubeId(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : undefined;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : undefined;
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: MODEL_FAST,
  });
});

// 1. Streaming AI Tutor Route (SSE)
app.post('/api/tutor/stream', rateLimit, async (req: Request, res: Response) => {
  const parsed = TutorRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request payload.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server yet.' });
    return;
  }

  const data = parsed.data;
  const currentContent: Array<Record<string, unknown>> = [];

  if (data.attachment) {
    const cleanBase64 = extractCleanBase64(data.attachment.base64);
    if (!cleanBase64) {
      res.status(400).json({ error: 'Invalid or oversized attachment payload (max 7.5 MB).' });
      return;
    }
    const lowerMime = data.attachment.mimeType.toLowerCase();
    if (lowerMime === 'application/pdf') {
      currentContent.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: cleanBase64,
      });
    } else {
      currentContent.push({
        type: 'image',
        mime_type: lowerMime === 'image/jpg' ? 'image/jpeg' : lowerMime,
        data: cleanBase64,
      });
    }
  }
  currentContent.push({ type: 'text', text: data.question });

  const systemInstruction = buildSystemInstruction({
    mode: data.mode,
    language: data.language,
    subject: data.subject,
    grade: data.grade,
    board: data.board,
    explanationStyle: data.explanationStyle,
    askAboutDocumentOnly: data.askAboutDocumentOnly,
  });

  const inputPayload =
    data.history.length > 0
      ? [
          ...data.history
            .filter((t) => t.content.trim().length > 0)
            .slice(-8)
            .map((turn) => ({
              type: turn.role === 'user' ? 'user_input' : 'model_output',
              content: [{ type: 'text', text: turn.content }],
            })),
          { type: 'user_input', content: currentContent },
        ]
      : currentContent;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let closed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      closed = true;
    }
  });

  try {
    const stream = await ai.interactions.create({
      model: MODEL_FAST,
      input: inputPayload as unknown as string,
      system_instruction: systemInstruction,
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (closed) break;
      if (
        event.event_type === 'step.delta' &&
        event.delta.type === 'text' &&
        event.delta.text
      ) {
        res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`);
      }
    }
    if (!closed) {
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    }
  } catch (err) {
    console.error('Tutor stream error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err);
    if (!closed) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: mapped.message })}\n\n`);
      res.end();
    }
  }
});

// 2. Grounded YouTube Educational Video Discovery (NEVER fabricates URLs)
const VideoSearchSchema = z.object({
  topic: z.string().min(2).max(200),
  subject: z.string().max(80).default('General'),
  language: LanguageSchema.default('en'),
  grade: z.string().max(40).default('All Levels'),
});

app.post('/api/videos/search', rateLimit, async (req: Request, res: Response) => {
  const parsed = VideoSearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid topic for video discovery.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const topic = sanitizeMeta(parsed.data.topic, 180);
  const subject = sanitizeMeta(parsed.data.subject, 80);
  const grade = sanitizeMeta(parsed.data.grade, 40);
  const { language } = parsed.data;
  const langLabel = language === 'hi' ? 'Hindi' : language === 'mr' ? 'Marathi' : 'English';

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      generation_config: { thinking_level: 'low' },
      input: `Search for real, verified educational YouTube videos explaining "${topic}" (${subject}, ${grade}) in ${langLabel}. Prefer reputable educational channels (such as Khan Academy, NCERT, 3Blue1Brown, Physics Wallah, MIT OCW, CrashCourse, or university channels). List the exact video titles and channels you found from search results. If no verified YouTube video exists for this exact topic, say clearly that none were found.`,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const seen = new Set<string>();
    const videos: Array<{
      title: string;
      url: string;
      channel: string;
      language: string;
      videoId: string;
      thumbnailUrl: string;
    }> = [];

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const videoId = safeExtractYouTubeId(ann.url);
                if (videoId && !seen.has(videoId)) {
                  seen.add(videoId);
                  videos.push({
                    title: (ann.title || `${topic} — Educational Video`)
                      .replace(/\s*-\s*YouTube$/i, '')
                      .trim()
                      .slice(0, 140),
                    url: `https://www.youtube.com/watch?v=${videoId}`,
                    channel: 'YouTube Educational',
                    language: langLabel,
                    videoId,
                    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                  });
                }
              }
            }
          }
        }
      }
    }

    res.json({
      videos: videos.slice(0, 4),
      note:
        videos.length === 0
          ? `No verified YouTube video links were returned for "${topic}" in ${langLabel}.`
          : undefined,
    });
  } catch (err) {
    console.error('Video search error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 3. Quiz Generator (Structured & Validated JSON)
const QuizRequestSchema = z.object({
  subject: z.string().min(1).max(80),
  topic: z.string().min(1).max(160),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  language: LanguageSchema.default('en'),
  board: z.string().max(80).default('General Curriculum'),
  grade: z.string().max(40).default('All Levels'),
  count: z.number().int().min(3).max(8).default(5),
});

const QuizItemOutputSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(['mcq', 'true_false', 'fill_blank', 'numerical', 'conceptual']).catch('mcq'),
  question: z.string().min(1).max(600),
  options: z.array(z.string().max(240)).max(6).optional(),
  answer: z.string().min(1).max(240),
  hint: z.string().max(400).default(''),
  explanation: z.string().max(800).default(''),
  topic: z.string().max(120).default('General'),
});

app.post('/api/quiz/generate', rateLimit, async (req: Request, res: Response) => {
  const parsed = QuizRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quiz request.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const subject = sanitizeMeta(parsed.data.subject, 80);
  const topic = sanitizeMeta(parsed.data.topic, 160);
  const board = sanitizeMeta(parsed.data.board, 80);
  const grade = sanitizeMeta(parsed.data.grade, 40);
  const { difficulty, language, count } = parsed.data;
  const langName =
    language === 'hi' ? 'Hindi (Devanagari)' : language === 'mr' ? 'Marathi (Devanagari)' : 'English';

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      input: `Generate exactly ${count} accurate, curriculum-aligned quiz questions for ${grade} (${board}), Subject: ${subject}, Topic: ${topic}, Difficulty: ${difficulty}. Write all questions, options, hints, and explanations in ${langName}. Mix question types including "mcq" (4 options where "answer" matches one of the exact option strings verbatim), "true_false" (options ["True","False"] or localized equivalent where "answer" matches one option verbatim), and "fill_blank" or "numerical". Verify every answer carefully!`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              type: {
                type: 'string',
                enum: ['mcq', 'true_false', 'fill_blank', 'numerical', 'conceptual'],
              },
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              answer: { type: 'string' },
              hint: { type: 'string' },
              explanation: { type: 'string' },
              topic: { type: 'string' },
            },
            required: ['id', 'type', 'question', 'answer', 'hint', 'explanation', 'topic'],
          },
        },
      },
    });

    const raw = interaction.output_text?.trim() || '[]';
    const parsedJson = JSON.parse(raw);
    const questions = z.array(QuizItemOutputSchema).parse(parsedJson);
    res.json({ questions });
  } catch (err) {
    console.error('Quiz generation error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 4. General AI Learning Tool Endpoint (Formula Finder, Flashcards, Mind Map, Diagram, Summarizer, etc.)
const ToolRequestSchema = z.object({
  tool: z.enum([
    'formula_finder',
    'vocabulary',
    'dictionary',
    'flashcards',
    'mindmap',
    'diagram',
    'notes',
    'essay_explainer',
    'paper_analyzer',
    'exam_questions',
    'concept_compare',
    'chapter_summarizer',
  ]),
  prompt: z.string().min(1).max(8000),
  language: LanguageSchema.default('en'),
  grade: z.string().max(40).default('All Levels'),
  board: z.string().max(80).default('General Curriculum'),
  attachment: AttachmentSchema.optional(),
});

const TOOL_PROMPTS: Record<z.infer<typeof ToolRequestSchema>['tool'], string> = {
  formula_finder:
    'Find the exact verified mathematical or scientific formulas needed. Show each variable with SI units, a worked example, and common mistakes.',
  vocabulary:
    'Build a friendly vocabulary set with word, pronunciation guide, simple meaning, local-language meaning, and 2 everyday Indian example sentences.',
  dictionary:
    'Act as a clear bilingual student dictionary. Provide definition, part of speech, simple example sentence, synonyms/antonyms, and native-language equivalent.',
  flashcards:
    'Generate 6 clean study flashcards formatted strictly as `**Q1:** ...` followed on the next line by `**A1:** ...` for quick exam recall.',
  mindmap:
    'Create a structured text mind map using clean indented branching showing Core Concept -> Main Branches -> Sub-ideas -> Everyday Examples.',
  diagram:
    'Explain the concept with a clean ASCII text diagram or flowchart inside a fenced code block, followed by clear labeled explanations of each part.',
  notes:
    'Create structured, exam-ready revision notes with Headings, Key Definitions, Bullet Takeaways, Important Formulas, and Quick Memory Tricks.',
  essay_explainer:
    'Explain the essay topic clearly: thesis idea, paragraph-by-paragraph outline, strong supporting points, useful vocabulary, and a brief model opening paragraph.',
  paper_analyzer:
    'Analyze the provided previous question paper text/image: identify chapter weightage, recurring question patterns, high-priority topics, and time-management tips.',
  exam_questions:
    'Generate a balanced practice exam set: 3 one-mark questions, 3 two-mark questions, 2 three-mark questions, and 1 five-mark question with marking hints.',
  concept_compare:
    'Compare the two concepts clearly using a clean Markdown table (Basis, Concept A, Concept B), followed by an everyday analogy and when to use each.',
  chapter_summarizer:
    'Summarize the chapter cleanly: Big Idea (2 lines), Core Concepts, Important Terms & Formulas, 3 Likely Exam Questions, and 1-Minute Revision Recap.',
};

app.post('/api/tools/ai', rateLimit, async (req: Request, res: Response) => {
  const parsed = ToolRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid tool request.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const { tool, prompt, language, attachment } = parsed.data;
  const safeGrade = sanitizeMeta(parsed.data.grade, 40) || 'All Levels';
  const safeBoard = sanitizeMeta(parsed.data.board, 80) || 'General Curriculum';

  const content: Array<Record<string, unknown>> = [];
  if (attachment) {
    const cleanBase64 = extractCleanBase64(attachment.base64);
    if (!cleanBase64) {
      res.status(400).json({ error: 'Invalid or oversized attachment payload.' });
      return;
    }
    const lowerMime = attachment.mimeType.toLowerCase();
    content.push(
      lowerMime === 'application/pdf'
        ? { type: 'document', mime_type: 'application/pdf', data: cleanBase64 }
        : {
            type: 'image',
            mime_type: lowerMime === 'image/jpg' ? 'image/jpeg' : lowerMime,
            data: cleanBase64,
          },
    );
  }
  content.push({ type: 'text', text: prompt });

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      input: content as unknown as string,
      system_instruction: `You are VidyaMitra AI. Student level: ${safeGrade}, Board: ${safeBoard}. ${LANG_INSTRUCTIONS[language]} ${TOOL_PROMPTS[tool]} Never invent facts or formulas.`,
      store: false,
    });
    res.json({ text: interaction.output_text || '' });
  } catch (err) {
    console.error('Tool AI error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 5. Animated Whiteboard Scene Generator (Structured JSON for Pencil Drawing)
const WhiteboardRequestSchema = z.object({
  question: z.string().min(2).max(2000),
  explanation: z.string().max(4000).optional(),
  subject: z.string().max(80).default('General'),
  language: LanguageSchema.default('en'),
  grade: z.string().max(40).default('All Levels'),
});

app.post('/api/whiteboard/generate', rateLimit, async (req: Request, res: Response) => {
  const parsed = WhiteboardRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid question for the whiteboard.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const { question, explanation, language } = parsed.data;
  const subject = sanitizeMeta(parsed.data.subject, 80);
  const grade = sanitizeMeta(parsed.data.grade, 40);
  const langName =
    language === 'hi' ? 'Hindi (Devanagari)' : language === 'mr' ? 'Marathi (Devanagari)' : 'English';

  const wbSchema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      summary: { type: 'string' },
      subject: { type: 'string' },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            caption: { type: 'string' },
            formula: { type: 'string' },
            elements: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: {
                    type: 'string',
                    enum: ['circle', 'line', 'arrow', 'arc', 'rect', 'polygon', 'curve', 'point', 'text', 'formula'],
                  },
                  cx: { type: 'number' },
                  cy: { type: 'number' },
                  r: { type: 'number' },
                  startDeg: { type: 'number' },
                  endDeg: { type: 'number' },
                  x: { type: 'number' },
                  y: { type: 'number' },
                  w: { type: 'number' },
                  h: { type: 'number' },
                  x1: { type: 'number' },
                  y1: { type: 'number' },
                  x2: { type: 'number' },
                  y2: { type: 'number' },
                  points: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        x: { type: 'number' },
                        y: { type: 'number' },
                      },
                      required: ['x', 'y'],
                    },
                  },
                  text: { type: 'string' },
                  label: { type: 'string' },
                  color: {
                    type: 'string',
                    enum: ['ink', 'forest', 'terracotta', 'blue', 'amber', 'muted'],
                  },
                  fill: {
                    type: 'string',
                    enum: ['none', 'forest_soft', 'terracotta_soft', 'blue_soft', 'amber_soft'],
                  },
                  strokeWidth: { type: 'number' },
                  dashed: { type: 'boolean' },
                  size: { type: 'number' },
                  align: { type: 'string', enum: ['left', 'center', 'right'] },
                  bold: { type: 'boolean' },
                },
                required: ['type'],
              },
            },
          },
          required: ['title', 'caption', 'elements'],
        },
      },
    },
    required: ['title', 'summary', 'subject', 'steps'],
  };

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      generation_config: { thinking_level: 'low' },
      input: `You are a master visual teacher sketching step-by-step on an 800x480 classroom whiteboard with a pencil!

Student question: "${question}"
Subject: ${subject}, Grade: ${grade}
${explanation ? `Context explanation (summarize visually, do not dump prose): ${explanation.slice(0, 1200)}` : ''}

Design a crystal-clear, beautifully composed visual animation with 4 to 6 sequential drawing steps. Each step ADDS new pencil strokes on top of the previous steps!
Language for title, summary, step titles, captions, and text labels: ${langName}. (Keep math symbols/formulas like r, d, π, F = ma crisp.)

Canvas rules (CRITICAL for clean composition):
- Canvas size is width=800, height=480. Keep ALL shapes safely inside x:[40..760], y:[40..440].
- Put the main geometric/scientific diagram on the LEFT half (x: 60..430, y: 60..420).
- Put clean short callout text/formula steps on the RIGHT half (x: 465..760) stacked vertically with at least 34px gap between text lines so NOTHING overlaps!
- Make shapes large, balanced, and unmistakably recognizable (e.g., circle r=80..120, triangles 150-200px wide, clean circuit loops, labeled arrows, clear boxes).
- Keep every text element short (<= 38 chars) and use color meaningfully:
  - "forest" = main structure / final verified answer
  - "terracotta" = highlighted unknown / key focus (e.g. radius r, force F, mistake)
  - "blue" = given measurement / water / flow
  - "amber" = energy / light / heat / highlight
  - "muted" = subtle dashed guide lines
  - "ink" = standard labels & axes
- Use 2 to 6 elements per step so the pencil visibly draws one idea at a time.
- NEVER output raw LaTeX commands like \\text{}, \\times, \\frac{}, or $ signs! Always write plain readable Unicode formulas like "Total Value = N × Face Value" or "r = d ÷ 2".
- Double check EVERY mathematical calculation and coordinate!`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: wbSchema,
      },
    });

    const rawText = interaction.output_text?.trim() || '{}';
    const scene = JSON.parse(rawText);
    res.json({ scene });
  } catch (err) {
    console.error('Whiteboard generation error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 6. Per-Answer Translation Endpoint (strictly allowlisted language enum against prompt injection)
const TranslateTargetSchema = z.enum(['en', 'hi', 'mr', 'bn', 'ta', 'te', 'gu', 'kn', 'es', 'fr']);

const TranslateRequestSchema = z.object({
  text: z.string().min(1).max(16000),
  targetLanguage: TranslateTargetSchema,
});

const TRANSLATE_LANG_NAMES: Record<z.infer<typeof TranslateTargetSchema>, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script, natural everyday tone)',
  mr: 'Marathi (Devanagari script, natural warm tone)',
  bn: 'Bengali (natural clear script)',
  ta: 'Tamil (natural clear script)',
  te: 'Telugu (natural clear script)',
  gu: 'Gujarati (natural clear script)',
  kn: 'Kannada (natural clear script)',
  es: 'Spanish',
  fr: 'French',
};

app.post('/api/translate', rateLimit, async (req: Request, res: Response) => {
  const parsed = TranslateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid text and supported target language.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const { text, targetLanguage } = parsed.data;
  const targetLabel = TRANSLATE_LANG_NAMES[targetLanguage];

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      generation_config: { thinking_level: 'low' },
      system_instruction: `You are an accurate educational translator. Translate the given tutor explanation into ${targetLabel}. Preserve ALL Markdown structure (headings, bold, numbered steps, bullets, tables, code blocks), ALL mathematical formulas, SI units, numbers, and variables exactly intact. Output ONLY the translated text with no extra commentary.`,
      input: text,
      store: false,
    });

    res.json({
      translatedText: interaction.output_text?.trim() || text,
      targetLanguage,
    });
  } catch (err) {
    console.error('Translation error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Unknown API route 404 handler
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Safe JSON / Payload Error Handler (prevents Express stack-trace HTML leaks)
app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err.type === 'entity.too.large' || err.status === 413) {
    res.status(413).json({ error: 'Attachment is too large. Maximum size is 7.5 MB.' });
    return;
  }
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }
  console.error('Unhandled server error:', err.message);
  res.status(500).json({ error: 'Internal server error.' });
});

// Vite dev middleware or static production serving
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1d', index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VidyaMitra AI server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
