import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd =
  process.env.NODE_ENV === 'production' || import.meta.url.endsWith('server.js');

// Lazy shared server-side Gemini client (never crashes container startup if GEMINI_API_KEY is unset;
// users can also supply their own Gemini API key anytime via X-Gemini-Api-Key header)
const SERVER_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const sharedAi = SERVER_API_KEY ? new GoogleGenAI({ apiKey: SERVER_API_KEY }) : null;

const MODEL_FAST = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const MODEL_TTS = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts';
const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '';

const GUEST_DAILY_LIMIT = Number(process.env.GUEST_DAILY_LIMIT) || 20;
const AUTH_DAILY_LIMIT = Number(process.env.AUTH_DAILY_LIMIT) || 60;

const SAFE_API_KEY_RE = /^[A-Za-z0-9_\-]{20,256}$/;
const SAFE_MODEL_RE = /^[A-Za-z0-9._\-]{3,80}$/;

function extractCustomApiKey(req: Request): string | null {
  const raw = req.headers['x-gemini-api-key'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return SAFE_API_KEY_RE.test(trimmed) ? trimmed : '__INVALID__';
}

function resolveGeminiContext(req: Request): {
  client: GoogleGenAI | null;
  model: string;
  isCustomKey: boolean;
  invalidCustomKey: boolean;
} {
  const customKey = extractCustomApiKey(req);
  const rawModel = req.headers['x-gemini-model'];
  const customModel =
    typeof rawModel === 'string' && SAFE_MODEL_RE.test(rawModel.trim())
      ? rawModel.trim()
      : null;

  if (customKey === '__INVALID__') {
    return {
      client: null,
      model: customModel || MODEL_FAST,
      isCustomKey: true,
      invalidCustomKey: true,
    };
  }
  if (customKey) {
    return {
      client: new GoogleGenAI({ apiKey: customKey }),
      model: customModel || MODEL_FAST,
      isCustomKey: true,
      invalidCustomKey: false,
    };
  }
  return {
    client: sharedAi,
    model: customModel || MODEL_FAST,
    isCustomKey: false,
    invalidCustomKey: false,
  };
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// HTTP Security Headers Middleware
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'geolocation=(), payment=(), usb=()');
  if (isProd) {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://apis.google.com https://*.firebaseapp.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https://i.ytimg.com https://img.youtube.com https://*.googleusercontent.com",
        "media-src 'self' data: blob:",
        "worker-src 'self'",
        "manifest-src 'self'",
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

// ============================================================================
// 1. BURST RATE LIMITER & CRYPTOGRAPHIC FIREBASE TOKEN + DAILY USAGE QUOTA
// ============================================================================

const MAX_BUCKETS = 5_000;
const WINDOW_MS = 60_000;
const MAX_REQ_PER_WINDOW = 35;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

const DAY_MS = 24 * 60 * 60 * 1000;
const dailyQuotas = new Map<string, { count: number; resetAt: number }>();

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets.entries()) {
    if (now > b.resetAt) rateBuckets.delete(k);
  }
  for (const [k, q] of dailyQuotas.entries()) {
    if (now > q.resetAt) dailyQuotas.delete(k);
  }
}, WINDOW_MS).unref();

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);

  if (!bucket || now > bucket.resetAt) {
    if (rateBuckets.size >= MAX_BUCKETS) {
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
      error: 'Too many requests per minute. Please wait a moment before asking again.',
    });
    return;
  }

  bucket.count += 1;
  next();
}

// Cached Google SecureToken X.509 certificates for cryptographic Firebase ID token verification
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
let inflightCertsPromise: Promise<Record<string, string>> | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  if (inflightCertsPromise) return inflightCertsPromise;

  inflightCertsPromise = (async () => {
    try {
      const resp = await fetch(
        'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
        { signal: AbortSignal.timeout(4000) },
      );
      if (!resp.ok) throw new Error('Failed to load Google public certs');
      const certs = (await resp.json()) as Record<string, string>;
      cachedGoogleCerts = { certs, expiresAt: Date.now() + 55 * 60 * 1000 };
      return certs;
    } finally {
      inflightCertsPromise = null;
    }
  })();

  return inflightCertsPromise;
}

async function verifyFirebaseIdToken(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      exp?: number;
      iat?: number;
      sub?: string;
      aud?: string;
      iss?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.iat || payload.iat > nowSec + 300) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;

    if (FIREBASE_PROJECT_ID) {
      if (payload.aud !== FIREBASE_PROJECT_ID) return null;
      if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    } else if (!payload.iss?.startsWith('https://securetoken.google.com/')) {
      return null;
    }

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    return valid ? payload.sub : null;
  } catch {
    return null;
  }
}

async function inspectQuota(req: Request) {
  const customKey = extractCustomApiKey(req);
  if (customKey && customKey !== '__INVALID__') {
    return {
      key: 'custom_key',
      tier: 'custom_key' as const,
      limit: 9999,
      entry: { count: 0, resetAt: Date.now() + DAY_MS },
      remaining: 9999,
      resetsInMinutes: 1440,
    };
  }

  const uid = await verifyFirebaseIdToken(req);
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const tier: 'authenticated' | 'guest' = uid ? 'authenticated' : 'guest';
  const key = uid ? `user:${uid}` : `guest:${ip}`;
  const limit = uid ? AUTH_DAILY_LIMIT : GUEST_DAILY_LIMIT;
  const now = Date.now();

  let entry = dailyQuotas.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + DAY_MS };
  }
  const remaining = Math.max(0, limit - entry.count);
  const resetsInMinutes = Math.max(1, Math.ceil((entry.resetAt - now) / 60_000));
  return { key, tier, limit, entry, remaining, resetsInMinutes };
}

function attachQuotaHeaders(
  res: Response,
  info: { tier: string; used: number; limit: number; remaining: number },
) {
  res.setHeader('X-Quota-Tier', info.tier);
  res.setHeader('X-Quota-Used', String(info.used));
  res.setHeader('X-Quota-Limit', String(info.limit));
  res.setHeader('X-Quota-Remaining', String(info.remaining));
}

/**
 * Resolves the active Gemini client (user's own key or server's shared key)
 * and enforces daily usage quotas ONLY after request payload validation succeeds,
 * ensuring malformed requests never waste credits and BYOK users get unlimited access.
 */
async function acquireGeminiAndQuota(
  req: Request,
  res: Response,
): Promise<{ client: GoogleGenAI; model: string } | null> {
  const ctx = resolveGeminiContext(req);
  if (ctx.invalidCustomKey) {
    res.status(400).json({
      error: 'Your custom Gemini API key format looks invalid. Please check or clear it in Settings & Profile.',
    });
    return null;
  }
  if (!ctx.client) {
    res.status(503).json({
      error:
        'No server GEMINI_API_KEY is configured yet. Add your own Gemini API key anytime in Settings & Profile (or set GEMINI_API_KEY on the server).',
    });
    return null;
  }

  if (ctx.isCustomKey) {
    attachQuotaHeaders(res, {
      tier: 'custom_key',
      used: 0,
      limit: 9999,
      remaining: 9999,
    });
    return { client: ctx.client, model: ctx.model };
  }

  try {
    const q = await inspectQuota(req);
    if (q.entry.count >= q.limit) {
      attachQuotaHeaders(res, {
        tier: q.tier,
        used: q.entry.count,
        limit: q.limit,
        remaining: 0,
      });
      res.status(429).json({
        error:
          q.tier === 'guest'
            ? `Daily guest AI limit reached (${q.limit}/${q.limit}). Sign in with Google for ${AUTH_DAILY_LIMIT}/day, or add your own Gemini API key in Settings for unlimited use!`
            : `Daily AI usage limit reached (${q.limit}/${q.limit}). Resets in ~${q.resetsInMinutes} min, or add your own Gemini API key in Settings anytime!`,
        quotaExceeded: true,
        tier: q.tier,
      });
      return null;
    }

    if (dailyQuotas.size >= MAX_BUCKETS && !dailyQuotas.has(q.key)) {
      const oldest = dailyQuotas.keys().next().value;
      if (oldest) dailyQuotas.delete(oldest);
    }
    q.entry.count += 1;
    dailyQuotas.set(q.key, q.entry);

    attachQuotaHeaders(res, {
      tier: q.tier,
      used: q.entry.count,
      limit: q.limit,
      remaining: Math.max(0, q.limit - q.entry.count),
    });
  } catch {
    // Allow call if quota inspection fails transiently
  }

  return { client: ctx.client, model: ctx.model };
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
  answerLength: z.enum(['short', 'detailed']).default('detailed'),
  subject: z.string().max(80).default('General'),
  subjectFormatHint: z.string().max(480).optional(),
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
  customGemName: z.string().max(80).optional(),
  customGemInstruction: z.string().max(1500).optional(),
});

const LANG_INSTRUCTIONS: Record<'en' | 'hi' | 'mr', string> = {
  en: 'Respond in clear, warm, easy-to-read English suitable for Indian students. Use familiar everyday analogies.',
  hi: 'Respond naturally in Hindi (Devanagari script, friendly everyday tone). Do not write stiff literal translations; explain with familiar Indian daily-life analogies (e.g., paani ka pipe, bicycle, kirana shop, train). Keep standard scientific/math symbols clear alongside Hindi.',
  mr: 'Respond naturally in Marathi (Devanagari script, warm respectful teacher tone). Do not write stiff literal translations; use familiar Maharashtra daily-life analogies (e.g., पाण्याचा पाइप, सायकल, शेत, बस प्रवास). Keep mathematical symbols and formulas crisp and clear.',
};

const MODE_INSTRUCTIONS: Record<z.infer<typeof ModeSchema>, string> = {
  doubt: `Follow this structured step-by-step teaching format:
1. **Understand the Question** (Subject, Topic, Given Information)
2. **Core Concept & Formula** (with an everyday analogy)
3. **Step-by-Step Solution** (explain *why* each step is needed)
4. **Common Mistake to Avoid**
5. **Final Verified Answer** (include proper units)`,

  mistake: `You are acting as the **Mistake Detection Engine**. Carefully read the student's attempted solution (text, handwritten image, or PDF):
1. Restate the student's steps clearly.
2. **Pinpoint the Exact First Incorrect Step** (e.g., "Your mistake is in Step 2"). Be gentle and encouraging.
3. Explain **Why** that step is mathematically or logically incorrect.
4. Show the **Correct Step-by-Step Solution**.
5. Share a **Rule to Remember** so this mistake won't happen again.`,

  zero: `Assume the student has **zero prior knowledge** of this topic. Teach gently from absolute fundamentals:
1. Simple Everyday Definition
2. Why It Matters / Real-Life Example
3. Building Blocks (one small idea at a time)
4. Worked Beginner Example
5. Two Gentle Check-Your-Understanding Questions`,

  exam: `Generate an **exam-oriented answer** tailored to the student's board syllabus:
1. Concise Definition (for 1-2 mark questions)
2. Key Points / Bullets (structured for scoring marks)
3. Important Formulas or Diagrams
4. Model Long Answer Outline (3-5 marks)
5. Marking Tips`,

  practice: `Act as a guided **Practice With Me** coach:
- Give 1 carefully calibrated practice problem on the student's topic.
- Offer **Hint 1** (gentle nudge) and **Hint 2** (key formula/setup), and encourage the student to attempt it before asking for the full solution.`,

  quiz: `Provide 3 short interactive conceptual check questions (1 MCQ, 1 True/False, 1 Numerical or Reasoning) with clearly separated answer key explanations at the bottom under **Answer Key**.`,

  homework: `Act as a patient **Handwritten Homework & Notes Checker**:
- Read every problem and handwritten attempt from the uploaded image, PDF, or text.
- Mark each step clearly (Correct / Needs Correction).
- For any incorrect step, explain the exact error gently and show the corrected solution.`,

  conversation: `Act as a warm, natural **Conversational Tutor** (Socratic style):
- Keep responses focused and conversational (short clear paragraphs).
- Acknowledge the student's thinking, explain the next idea clearly with a relatable analogy, and end with ONE gentle guiding question.`,

  revision: `Generate crisp **Exam Revision Material**:
1. Chapter Summary (5-7 key takeaways)
2. Essential Formula / Fact Sheet
3. 5 Quick Flashcards (Q -> A)
4. Likely Exam Pitfalls`,
};

function buildSystemInstruction(params: {
  mode: z.infer<typeof ModeSchema>;
  language: 'en' | 'hi' | 'mr';
  answerLength: 'short' | 'detailed';
  subject: string;
  subjectFormatHint?: string;
  grade: string;
  board: string;
  explanationStyle: 'simple' | 'detailed' | 'exam';
  askAboutDocumentOnly?: boolean;
  customGemName?: string;
  customGemInstruction?: string;
}): string {
  const safeGrade = sanitizeMeta(params.grade, 40) || 'All Levels';
  const safeBoard = sanitizeMeta(params.board, 80) || 'General Curriculum';
  const safeSubject = sanitizeMeta(params.subject, 80) || 'General';
  const safeFormatHint = params.subjectFormatHint
    ? sanitizeMeta(params.subjectFormatHint, 460)
    : '';
  const safeGemName = params.customGemName ? sanitizeMeta(params.customGemName, 80) : '';
  const safeGemInstruction = params.customGemInstruction
    ? sanitizeMeta(params.customGemInstruction, 1400)
    : '';

  const lengthDirective =
    params.answerLength === 'short'
      ? 'ANSWER LENGTH: SHORT & CRISP. Keep the entire response compact (4 to 7 concise lines/bullets max): state the exact formula/core rule, show the essential calculation steps without fluff, and highlight the Final Verified Answer.'
      : 'ANSWER LENGTH: DETAILED STEP-BY-STEP. Teach thoroughly step by step, explaining WHY each step is taken, including a relatable analogy, common trap to avoid, and quick verification.';

  const docRule = params.askAboutDocumentOnly
    ? 'DOCUMENT / HANDWRITING PRIORITY RULE: The student attached an image of handwritten notes, homework, or a PDF. Read handwriting and symbols carefully. Label insights from the image/document clearly.'
    : '';

  const customGemBlock = safeGemInstruction
    ? `Active Custom Tutor Gem (${safeGemName || 'Custom Tutor'}):\nFollow the learner's custom teaching persona and format instructions carefully (while keeping all academic facts and math strictly accurate):\n${safeGemInstruction}`
    : '';

  return `You are VidyaMitra AI, an exceptionally patient, accurate, multilingual personal visual teacher built for learners of ALL levels.

Student context:
- Grade/Level: ${safeGrade}
- Curriculum Board: ${safeBoard}
- Detected Subject: ${safeSubject}
- Preferred Language: ${params.language.toUpperCase()}

Language directive:
${LANG_INSTRUCTIONS[params.language]}
If the student writes in Hinglish or Marathi-English (such as "samajh nahi aaya, aur simple batao"), understand it completely and reply warmly in ${params.language.toUpperCase()}.

${lengthDirective}

${safeFormatHint ? `Subject-specific formatting (${safeSubject}):\n${safeFormatHint}` : ''}

Mode directive (${params.mode}):
${MODE_INSTRUCTIONS[params.mode]}

${customGemBlock}

${docRule}

Math & Accuracy rules:
1. Never invent mathematical formulas, historical dates, scientific facts, or URLs.
2. Format ALL mathematical equations, fractions, powers, square roots, Greek letters, and chemical equations using clean KaTeX-compatible LaTeX: use single dollar signs $...$ for inline math (e.g., $r = \\frac{d}{2}$) and double dollar signs $$...$$ on their own line for display equations (e.g., $$A = \\pi r^2 = 78.54\\text{ cm}^2$$).
3. Show proper SI units in science and verify arithmetic step-by-step.
4. If handwriting in an image is blurry or ambiguous, point out the uncertain symbol politely.`;
}

function mapGeminiError(err: unknown, isCustomKey = false): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('400')) {
    if (msg.includes('API_KEY') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      return {
        status: isCustomKey ? 401 : 503,
        message: isCustomKey
          ? 'Your custom Gemini API key was rejected by Google AI Studio. Please double-check or update your key in Settings & Profile.'
          : 'The AI tutor service could not verify its API key. Please check GEMINI_API_KEY or add your own key in Settings.',
      };
    }
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return {
      status: 400,
      message: 'Selected Gemini model was not found. Reset the custom model override in Settings & Profile to default.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate/quota limit temporarily reached. Please wait a moment or switch API keys in Settings.',
    };
  }
  if (!SERVER_API_KEY && !isCustomKey) {
    return {
      status: 503,
      message: 'No server GEMINI_API_KEY configured yet. Add your own Gemini API key anytime in Settings & Profile!',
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

// Health, Key Verification & Daily Quota Status Endpoints
app.get('/api/health', (req: Request, res: Response) => {
  const ctx = resolveGeminiContext(req);
  res.json({
    ok: true,
    configured: Boolean(SERVER_API_KEY || (ctx.isCustomKey && !ctx.invalidCustomKey)),
    serverKeyConfigured: Boolean(SERVER_API_KEY),
    byokSupported: true,
    model: ctx.model,
  });
});

app.post('/api/verify-key', rateLimit, async (req: Request, res: Response) => {
  const ctx = resolveGeminiContext(req);
  if (!ctx.isCustomKey || ctx.invalidCustomKey || !ctx.client) {
    res.status(400).json({
      ok: false,
      error: 'Please enter a valid Gemini API key (starts with AIza...) to test.',
    });
    return;
  }
  try {
    const interaction = await ctx.client.interactions.create({
      model: ctx.model,
      generation_config: { thinking_level: 'low' },
      input: 'Reply with OK',
      store: false,
    });
    res.json({
      ok: true,
      model: ctx.model,
      reply: (interaction.output_text || 'OK').trim().slice(0, 40),
    });
  } catch (err) {
    const mapped = mapGeminiError(err, true);
    res.status(mapped.status).json({ ok: false, error: mapped.message });
  }
});

app.get('/api/usage', rateLimit, async (req: Request, res: Response) => {
  try {
    const q = await inspectQuota(req);
    res.json({
      tier: q.tier,
      used: q.entry.count,
      limit: q.limit,
      remaining: q.remaining,
      resetsInMinutes: q.resetsInMinutes,
      hasCustomKey: q.tier === 'custom_key',
    });
  } catch {
    res.json({
      tier: 'guest',
      used: 0,
      limit: GUEST_DAILY_LIMIT,
      remaining: GUEST_DAILY_LIMIT,
      resetsInMinutes: 1440,
      hasCustomKey: false,
    });
  }
});

// ============================================================================
// 2. HANDWRITTEN & PRINTED OCR EXTRACTION + CONFIDENCE CHECK (/api/ocr/extract)
// ============================================================================

const OcrRequestSchema = z.object({
  attachment: AttachmentSchema,
  language: LanguageSchema.default('en'),
});

const OcrOutputSchema = z.object({
  extractedText: z.string().max(6000).default(''),
  confidence: z.enum(['high', 'medium', 'low']).catch('medium'),
  confidencePercent: z.number().min(0).max(100).catch(80),
  uncertainParts: z.array(z.string().max(200)).max(6).catch([]),
  detectedSubject: z.string().max(80).catch('General'),
  isHandwritten: z.boolean().catch(false),
});

app.post('/api/ocr/extract', rateLimit, async (req: Request, res: Response) => {
  const parsed = OcrRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid image or PDF attachment for OCR.' });
    return;
  }

  const { attachment } = parsed.data;
  const cleanBase64 = extractCleanBase64(attachment.base64);
  if (!cleanBase64) {
    res.status(400).json({ error: 'Invalid or oversized attachment payload (max 7.5 MB).' });
    return;
  }

  const gemini = await acquireGeminiAndQuota(req, res);
  if (!gemini) return;

  const lowerMime = attachment.mimeType.toLowerCase();
  const mediaPart =
    lowerMime === 'application/pdf'
      ? { type: 'document', mime_type: 'application/pdf', data: cleanBase64 }
      : {
          type: 'image',
          mime_type: lowerMime === 'image/jpg' ? 'image/jpeg' : lowerMime,
          data: cleanBase64,
        };

  try {
    const interaction = await gemini.client.interactions.create({
      model: gemini.model,
      generation_config: { thinking_level: 'low' },
      input: [
        mediaPart,
        {
          type: 'text',
          text: `Carefully transcribe ALL text, handwritten steps, mathematical equations, and symbols from this uploaded student image or PDF.
- Preserve equations accurately (e.g., 2x + 5 = 15, x^2, fractions).
- Estimate OCR reading confidence ("high" >= 85%, "medium" 60-84%, "low" < 60%) based on handwriting clarity, lighting, or blur.
- List any smudged, crossed-out, or uncertain characters in "uncertainParts" so the student can verify and edit before submitting!
- Identify "detectedSubject" (Mathematics, Physics, Chemistry, Biology, Computer Science, History & Civics, Geography & Economics, English & Grammar, or General) and whether it contains handwriting ("isHandwritten").`,
        },
      ] as unknown as string,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            extractedText: { type: 'string' },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
            confidencePercent: { type: 'integer' },
            uncertainParts: { type: 'array', items: { type: 'string' } },
            detectedSubject: { type: 'string' },
            isHandwritten: { type: 'boolean' },
          },
          required: [
            'extractedText',
            'confidence',
            'confidencePercent',
            'uncertainParts',
            'detectedSubject',
            'isHandwritten',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const ocr = OcrOutputSchema.parse(JSON.parse(raw));
    res.json({ ocr });
  } catch (err) {
    console.error('OCR extract error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err, Boolean(req.headers['x-gemini-api-key']));
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ============================================================================
// 3. STREAMING AI TUTOR ROUTE (SSE)
// ============================================================================

app.post('/api/tutor/stream', rateLimit, async (req: Request, res: Response) => {
  const parsed = TutorRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request payload.' });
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

  const gemini = await acquireGeminiAndQuota(req, res);
  if (!gemini) return;

  const systemInstruction = buildSystemInstruction({
    mode: data.mode,
    language: data.language,
    answerLength: data.answerLength,
    subject: data.subject,
    subjectFormatHint: data.subjectFormatHint,
    grade: data.grade,
    board: data.board,
    explanationStyle: data.explanationStyle,
    askAboutDocumentOnly: data.askAboutDocumentOnly,
    customGemName: data.customGemName,
    customGemInstruction: data.customGemInstruction,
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
    const stream = await gemini.client.interactions.create({
      model: gemini.model,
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
    const mapped = mapGeminiError(err, Boolean(req.headers['x-gemini-api-key']));
    if (!closed) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: mapped.message })}\n\n`);
      res.end();
    }
  }
});

// ============================================================================
// 4. SIMILAR PRACTICE QUESTIONS GENERATOR (/api/tutor/similar)
// ============================================================================

const SimilarQuestionsRequestSchema = z.object({
  question: z.string().min(2).max(2500),
  answer: z.string().max(4000).optional(),
  subject: z.string().max(80).default('General'),
  grade: z.string().max(40).default('All Levels'),
  language: LanguageSchema.default('en'),
});

const SimilarQuestionOutputSchema = z.object({
  id: z.string().min(1).max(64),
  question: z.string().min(1).max(600),
  hint: z.string().min(1).max(400),
  answer: z.string().min(1).max(800),
});

app.post('/api/tutor/similar', rateLimit, async (req: Request, res: Response) => {
  const parsed = SimilarQuestionsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request for similar practice questions.' });
    return;
  }

  const gemini = await acquireGeminiAndQuota(req, res);
  if (!gemini) return;

  const { question, answer, language } = parsed.data;
  const subject = sanitizeMeta(parsed.data.subject, 80);
  const grade = sanitizeMeta(parsed.data.grade, 40);
  const langName =
    language === 'hi' ? 'Hindi (Devanagari)' : language === 'mr' ? 'Marathi (Devanagari)' : 'English';

  try {
    const interaction = await gemini.client.interactions.create({
      model: gemini.model,
      generation_config: { thinking_level: 'low' },
      input: `Generate 3 calibrated "Similar Practice Questions" for a student (${grade}, Subject: ${subject}) who just studied this doubt:
Original Question: "${question}"
${answer ? `Reference Solution Context: ${answer.slice(0, 900)}` : ''}

Language: ${langName}. Use clean LaTeX ($...$) for any math formulas.
- Question 1: Slightly easier warm-up with different numbers/context.
- Question 2: Same exam level & concept.
- Question 3: Slightly trickier conceptual twist.
Include a helpful 1-line "hint" and verified step-by-step "answer" for each.`,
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
              question: { type: 'string' },
              hint: { type: 'string' },
              answer: { type: 'string' },
            },
            required: ['id', 'question', 'hint', 'answer'],
          },
        },
      },
    });

    const raw = interaction.output_text?.trim() || '[]';
    const questions = z.array(SimilarQuestionOutputSchema).max(5).parse(JSON.parse(raw));
    res.json({ questions });
  } catch (err) {
    console.error('Similar practice error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err, Boolean(req.headers['x-gemini-api-key']));
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ============================================================================
// 5. EXPRESSIVE HINDI / MARATHI / ENGLISH GEMINI TTS (/api/tts)
// ============================================================================

const TtsRequestSchema = z.object({
  text: z.string().min(1).max(2400),
  language: z.string().min(2).max(16).default('en'),
});

app.post('/api/tts', rateLimit, async (req: Request, res: Response) => {
  const parsed = TtsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid TTS text payload.' });
    return;
  }
  const ctx = resolveGeminiContext(req);
  if (!ctx.client || ctx.invalidCustomKey) {
    res.status(503).json({ error: 'Gemini TTS is not configured; falling back to browser speech.' });
    return;
  }
  if (!ctx.isCustomKey) {
    try {
      const q = await inspectQuota(req);
      if (q.entry.count >= q.limit) {
        res.status(429).json({ error: 'Daily AI limit reached; falling back to local speech.' });
        return;
      }
    } catch {
      // Non-fatal
    }
  }

  // Strip Markdown & LaTeX markup so spoken audio sounds like a warm human teacher
  const cleanTranscript = parsed.data.text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$\n]+)\$/g, ' $1 ')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1 divided by $2')
    .replace(/\\times\b/g, ' times ')
    .replace(/\\div\b/g, ' divided by ')
    .replace(/\\sqrt\{([^}]*)\}/g, ' square root of $1 ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[*_#`>|{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1600);

  if (!cleanTranscript) {
    res.status(400).json({ error: 'Empty speakable text.' });
    return;
  }

  const styleTone =
    parsed.data.language === 'hi'
      ? 'Warm, clear, encouraging Indian Hindi teacher pace'
      : parsed.data.language === 'mr'
        ? 'Warm, clear, respectful Marathi teacher pace'
        : 'Warm, clear, approachable Indian teacher pace';

  try {
    const interaction = await ctx.client.interactions.create({
      model: MODEL_TTS,
      input: [
        {
          type: 'text',
          text: cleanTranscript,
          annotations: [
            {
              type: 'speech_metadata',
              speaker: 'VidyaMitra',
              style: styleTone,
            },
          ],
        },
      ] as unknown as string,
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio || !audio.data) {
      res.status(502).json({ error: 'TTS audio unavailable; use browser voice fallback.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err) {
    console.warn('Gemini TTS fallback to browser speech:', err instanceof Error ? err.message : '');
    res.status(502).json({ error: 'Neural TTS unavailable; falling back to local speech.' });
  }
});

// ============================================================================
// 6. GROUNDED YOUTUBE EDUCATIONAL VIDEO DISCOVERY
// ============================================================================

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

  const gemini = await acquireGeminiAndQuota(req, res);
  if (!gemini) return;

  const topic = sanitizeMeta(parsed.data.topic, 180);
  const subject = sanitizeMeta(parsed.data.subject, 80);
  const grade = sanitizeMeta(parsed.data.grade, 40);
  const { language } = parsed.data;
  const langLabel = language === 'hi' ? 'Hindi' : language === 'mr' ? 'Marathi' : 'English';

  try {
    const interaction = await gemini.client.interactions.create({
      model: gemini.model,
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
    const mapped = mapGeminiError(err, Boolean(req.headers['x-gemini-api-key']));
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ============================================================================
// 7. QUIZ GENERATOR, AI STUDY TOOLS, WHITEBOARD & TRANSLATION
// ============================================================================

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

  const gemini = await acquireGeminiAndQuota(req, res);
  if (!gemini) return;

  const subject = sanitizeMeta(parsed.data.subject, 80);
  const topic = sanitizeMeta(parsed.data.topic, 160);
  const board = sanitizeMeta(parsed.data.board, 80);
  const grade = sanitizeMeta(parsed.data.grade, 40);
  const { difficulty, language, count } = parsed.data;
  const langName =
    language === 'hi' ? 'Hindi (Devanagari)' : language === 'mr' ? 'Marathi (Devanagari)' : 'English';

  try {
    const interaction = await gemini.client.interactions.create({
      model: gemini.model,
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
    const mapped = mapGeminiError(err, Boolean(req.headers['x-gemini-api-key']));
    res.status(mapped.status).json({ error: mapped.message });
  }
});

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
    'Find the exact verified mathematical or scientific formulas needed in clean LaTeX ($...$ / $$...$$). Show each variable with SI units, a worked example, and common mistakes.',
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
    'Create structured, exam-ready revision notes with Headings, Key Definitions, Bullet Takeaways, Important Formulas (in LaTeX), and Quick Memory Tricks.',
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

  const gemini = await acquireGeminiAndQuota(req, res);
  if (!gemini) return;

  try {
    const interaction = await gemini.client.interactions.create({
      model: gemini.model,
      input: content as unknown as string,
      system_instruction: `You are VidyaMitra AI. Student level: ${safeGrade}, Board: ${safeBoard}. ${LANG_INSTRUCTIONS[language]} ${TOOL_PROMPTS[tool]} Never invent facts or formulas.`,
      store: false,
    });
    res.json({ text: interaction.output_text || '' });
  } catch (err) {
    console.error('Tool AI error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err, Boolean(req.headers['x-gemini-api-key']));
    res.status(mapped.status).json({ error: mapped.message });
  }
});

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

  const gemini = await acquireGeminiAndQuota(req, res);
  if (!gemini) return;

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
    const interaction = await gemini.client.interactions.create({
      model: gemini.model,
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
- Make shapes large, balanced, and unmistakably recognizable.
- Keep every text element short (<= 38 chars) and use color meaningfully ("forest", "terracotta", "blue", "amber", "muted", "ink").
- Use 2 to 6 elements per step so the pencil visibly draws one idea at a time.
- NEVER output raw LaTeX commands like \\text{}, \\times, \\frac{}, or $ signs on SVG canvas! Always write plain readable Unicode formulas like "Total Value = N × Face Value" or "r = d ÷ 2".`,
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
    const mapped = mapGeminiError(err, Boolean(req.headers['x-gemini-api-key']));
    res.status(mapped.status).json({ error: mapped.message });
  }
});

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
  const ctx = resolveGeminiContext(req);
  if (ctx.invalidCustomKey) {
    res.status(400).json({ error: 'Invalid custom Gemini API key format in Settings.' });
    return;
  }
  if (!ctx.client) {
    res.status(503).json({
      error: 'No server GEMINI_API_KEY configured. Add your own Gemini API key in Settings & Profile.',
    });
    return;
  }
  if (!ctx.isCustomKey) {
    try {
      const q = await inspectQuota(req);
      if (q.entry.count >= q.limit) {
        res.status(429).json({
          error: `Daily AI limit reached (${q.limit}/${q.limit}). Sign in with Google for ${AUTH_DAILY_LIMIT}/day!`,
        });
        return;
      }
    } catch {
      // Non-fatal
    }
  }

  const { text, targetLanguage } = parsed.data;
  const targetLabel = TRANSLATE_LANG_NAMES[targetLanguage];

  try {
    const interaction = await ctx.client.interactions.create({
      model: ctx.model,
      generation_config: { thinking_level: 'low' },
      system_instruction: `You are an accurate educational translator. Translate the given tutor explanation into ${targetLabel}. Preserve ALL Markdown structure (headings, bold, numbered steps, bullets, tables, code blocks) and ALL LaTeX math ($...$ and $$...$$), SI units, numbers, and variables exactly intact. Output ONLY the translated text with no extra commentary.`,
      input: text,
      store: false,
    });

    res.json({
      translatedText: interaction.output_text?.trim() || text,
      targetLanguage,
    });
  } catch (err) {
    console.error('Translation error:', err instanceof Error ? err.message : 'Unknown error');
    const mapped = mapGeminiError(err, ctx.isCustomKey);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Unknown API route 404 handler
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Safe JSON / Payload Error Handler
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
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`VidyaMitra AI server running at http://0.0.0.0:${PORT}`);
  });

  // Clean shutdown for Google Cloud Run SIGTERM scale-down / rollout (max 8s drain)
  process.on('SIGTERM', () => {
    setTimeout(() => process.exit(0), 8000).unref();
    httpServer.closeIdleConnections?.();
    httpServer.close(() => {
      process.exit(0);
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
