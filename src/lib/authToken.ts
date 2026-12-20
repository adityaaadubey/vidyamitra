import { auth } from './firebase';
import { loadCustomAiConfig } from './storage';
import type { UsageQuotaStatus } from '../types/app';

/**
 * Returns standard JSON headers plus:
 * - Firebase Bearer ID token (if signed in)
 * - Optional user-supplied Gemini API key & model override (BYOK stored locally)
 */
export async function buildApiHeaders(
  extra?: Record<string, string>
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extra || {}),
  };

  try {
    const customAi = loadCustomAiConfig();
    if (customAi?.apiKey) {
      headers['X-Gemini-Api-Key'] = customAi.apiKey;
    }
    if (customAi?.model) {
      headers['X-Gemini-Model'] = customAi.model;
    }
  } catch {
    // Ignore local storage read errors
  }

  try {
    const user = auth?.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Proceed as guest if token refresh fails offline
  }
  return headers;
}

export function extractQuotaFromResponse(res: Response): UsageQuotaStatus | null {
  const limitStr = res.headers.get('X-Quota-Limit');
  const usedStr = res.headers.get('X-Quota-Used');
  const remStr = res.headers.get('X-Quota-Remaining');
  const tierRaw = res.headers.get('X-Quota-Tier');
  if (!limitStr || !usedStr || !remStr) return null;

  const tier: UsageQuotaStatus['tier'] =
    tierRaw === 'custom_key'
      ? 'custom_key'
      : tierRaw === 'authenticated'
        ? 'authenticated'
        : 'guest';

  return {
    tier,
    used: Number(usedStr) || 0,
    limit: Number(limitStr) || 20,
    remaining: Number(remStr) || 0,
    hasCustomKey: tier === 'custom_key',
  };
}
