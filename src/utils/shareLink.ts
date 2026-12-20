import type { Language } from '../types/app';

export interface SharedAnswerPayload {
  q: string;
  a: string;
  s: string;
  l: Language;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Encodes a Q&A pair into a compact, URL-safe share link (?share=...).
 */
export function buildShareableAnswerUrl(
  baseOrigin: string,
  payload: SharedAnswerPayload,
): string {
  const safePayload: SharedAnswerPayload = {
    q: payload.q.trim().slice(0, 600),
    a: payload.a.trim().slice(0, 3200),
    s: payload.s.trim().slice(0, 60) || 'General',
    l: payload.l === 'hi' || payload.l === 'mr' ? payload.l : 'en',
  };
  const json = JSON.stringify(safePayload);
  const bytes = new TextEncoder().encode(json);
  const encoded = toBase64Url(bytes);
  return `${baseOrigin.replace(/\/$/, '')}/?share=${encoded}`;
}

/**
 * Safely parses and validates a ?share=... token from window.location.search.
 */
export function parseShareableAnswerParam(rawToken: string | null): SharedAnswerPayload | null {
  if (!rawToken || rawToken.length > 8000 || !/^[A-Za-z0-9_-]+$/.test(rawToken)) {
    return null;
  }
  try {
    const bytes = fromBase64Url(rawToken);
    const json = new TextDecoder().decode(bytes);
    const obj = JSON.parse(json) as Record<string, unknown>;
    if (typeof obj.q !== 'string' || typeof obj.a !== 'string') return null;
    const q = obj.q.trim().slice(0, 800);
    const a = obj.a.trim().slice(0, 5000);
    if (!q || !a) return null;
    const s = typeof obj.s === 'string' ? obj.s.trim().slice(0, 60) : 'General';
    const l: Language = obj.l === 'hi' || obj.l === 'mr' ? obj.l : 'en';
    return { q, a, s, l };
  } catch {
    return null;
  }
}
