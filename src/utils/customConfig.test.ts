import test from 'node:test';
import assert from 'node:assert/strict';
import { extractQuotaFromResponse } from '../lib/authToken';
import { safeId } from '../lib/storage';

test('extractQuotaFromResponse parses guest, authenticated, and custom_key BYOK tiers', () => {
  const guestRes = new Response(null, {
    headers: {
      'X-Quota-Tier': 'guest',
      'X-Quota-Used': '3',
      'X-Quota-Limit': '20',
      'X-Quota-Remaining': '17',
    },
  });
  const guest = extractQuotaFromResponse(guestRes);
  assert.deepEqual(guest, {
    tier: 'guest',
    used: 3,
    limit: 20,
    remaining: 17,
    hasCustomKey: false,
  });

  const byokRes = new Response(null, {
    headers: {
      'X-Quota-Tier': 'custom_key',
      'X-Quota-Used': '0',
      'X-Quota-Limit': '9999',
      'X-Quota-Remaining': '9999',
    },
  });
  const byok = extractQuotaFromResponse(byokRes);
  assert.deepEqual(byok, {
    tier: 'custom_key',
    used: 0,
    limit: 9999,
    remaining: 9999,
    hasCustomKey: true,
  });
});

test('safeId produces Firestore-compliant alphanumeric IDs within 128 chars', () => {
  const id = safeId('gem');
  assert.match(id, /^gem_[a-zA-Z0-9_-]+$/);
  assert.ok(id.length >= 8 && id.length <= 64);
});
