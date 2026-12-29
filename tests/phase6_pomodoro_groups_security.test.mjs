import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { signSupabaseJwt } from '../user-app/api/_lib/telegramAuth.js';
import { createPomodoroHandler } from '../user-app/api/pomodoro.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    },
  };
}

test('migration 013 locks down Pomodoro, Friends, and Study Groups RPCs and removes recursive RLS', () => {
  const sql = fs.readFileSync(
    path.join(ROOT, 'database/migrations/013_fix_pomodoro_friends_groups_security.sql'),
    'utf8'
  );

  // Recursive RLS replaced by SECURITY DEFINER helper
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.is_group_member\(p_group_id BIGINT\)/);
  assert.match(sql, /USING \(public\.is_group_member\(group_id\)\)/);
  assert.match(sql, /USING \(public\.is_group_member\(id\)\)/);

  const lockedRpcs = [
    'public.get_weekly_focus_rank(BIGINT)',
    'public.get_friends_overview(BIGINT)',
    'public.send_friend_request(BIGINT, BIGINT)',
    'public.respond_friend_request(BIGINT, TEXT, BIGINT)',
    'public.get_my_group_overview(BIGINT)',
    'public.join_group_by_code(TEXT, BIGINT, BOOLEAN)',
    'public.leave_my_group(BIGINT)',
    'public.admin_list_study_groups()',
  ];

  for (const sig of lockedRpcs) {
    assert.ok(sql.includes(`ALTER FUNCTION ${sig} SET search_path = public, pg_temp;`), `Missing search_path pin for ${sig}`);
    assert.ok(sql.includes(`REVOKE ALL ON FUNCTION ${sig} FROM PUBLIC, anon, authenticated;`), `Missing REVOKE for ${sig}`);
    assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION ${sig} TO service_role;`), `Missing GRANT for ${sig}`);
  }
});

test('pomodoro notify_minimize uses distributed deduplication instead of in-memory Map', async () => {
  const jwtSecret = 'test-pomodoro-jwt-secret';
  const jwt = signSupabaseJwt({ telegramId: 777888, appRole: 'student', jwtSecret, ttlSeconds: 600 });

  const calls = [];
  const dedupeLimiter = async (key) => {
    calls.push(key);
    if (key.startsWith('pomodoro:minimize:')) {
      return { allowed: false, retry_after: 3 };
    }
    return { allowed: true, retry_after: 0 };
  };

  const fetchedUrls = [];
  const handler = createPomodoroHandler({
    env: {
      STUDENT_BOT_TOKEN: '123:BOT',
      SUPABASE_URL: 'https://proj.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'srv-key',
      SUPABASE_JWT_SECRET: jwtSecret,
    },
    limiterFn: dedupeLimiter,
    fetchImpl: async (url) => {
      fetchedUrls.push(String(url));
      return { ok: true, json: async () => ({ ok: true }) };
    },
  });

  const res = mockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: `Bearer ${jwt}` },
      body: { action: 'notify_minimize', subject: 'Biologiya', lang: 'uz' },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.deduplicated, true);
  assert.ok(calls.includes('pomodoro:minimize:777888'));
  assert.equal(fetchedUrls.length, 0);

  const src = fs.readFileSync(path.join(ROOT, 'user-app/api/pomodoro.js'), 'utf8');
  assert.equal(src.includes('lastMinimizeNotifyByUser'), false);
});

test('pomodoro set_focus_status clamps huge or non-finite remainingSeconds safely', async () => {
  const jwtSecret = 'test-pomodoro-jwt-secret';
  const jwt = signSupabaseJwt({ telegramId: 777888, appRole: 'student', jwtSecret, ttlSeconds: 600 });

  let patchedBody = null;
  const handler = createPomodoroHandler({
    env: {
      SUPABASE_URL: 'https://proj.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'srv-key',
      SUPABASE_JWT_SECRET: jwtSecret,
    },
    limiterFn: async () => ({ allowed: true, retry_after: 0 }),
    fetchImpl: async (_url, init) => {
      patchedBody = JSON.parse(init.body);
      return { ok: true, json: async () => ({}) };
    },
  });

  const rInf = mockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: `Bearer ${jwt}` },
      body: { action: 'set_focus_status', isFocusing: true, remainingSeconds: 1e20 },
    },
    rInf
  );
  assert.equal(rInf.statusCode, 200);
  assert.equal(patchedBody.is_focusing, true);
  assert.ok(typeof patchedBody.focus_ends_at === 'string');
  const deltaSec = (Date.parse(patchedBody.focus_ends_at) - Date.parse(patchedBody.focus_started_at)) / 1000;
  assert.equal(deltaSec, 180 * 60);

  const rNaN = mockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: `Bearer ${jwt}` },
      body: { action: 'set_focus_status', isFocusing: true, remainingSeconds: 'invalid' },
    },
    rNaN
  );
  assert.equal(rNaN.statusCode, 200);
  assert.equal(patchedBody.focus_ends_at, null);
});
