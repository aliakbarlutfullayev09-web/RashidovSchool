import {
  applyCorsHeaders,
  verifyBearerJwt,
  verifyTelegramInitData,
} from './_lib/telegramAuth.js';
import { applySecurityHeaders, enforceRateLimit, extractClientIp } from './_lib/rateLimit.js';

function resolveCallerTelegramId(req, env) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const initDataHeader = req.headers?.['x-telegram-init-data'] || '';
  const jwtSecret = env.SUPABASE_JWT_SECRET || '';
  const botTokens = [
    env.STUDENT_BOT_TOKEN,
    env.BOT_TOKEN,
    env.TELEGRAM_BOT_TOKEN,
  ].filter(Boolean);
  const maxAge = Number(env.INIT_DATA_MAX_AGE_SECONDS || 3600);

  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ') && jwtSecret) {
    const claims = verifyBearerJwt(authHeader.slice(7).trim(), jwtSecret);
    return Number(claims.telegram_id || claims.sub);
  }
  if (initDataHeader && botTokens.length > 0) {
    const verified = verifyTelegramInitData(initDataHeader, botTokens, maxAge);
    return Number(verified.telegramId);
  }
  throw Object.assign(new Error('Unauthorized'), { status: 401 });
}

export default async function handler(req, res) {
  applyCorsHeaders(req, res);
  applySecurityHeaders(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const env = process.env;
  const sbUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const sbServiceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_KEY || '';
  if (!sbUrl || !sbServiceKey) {
    return res.status(500).json({ ok: false, error: 'Server configuration error' });
  }

  let callerId;
  try {
    callerId = resolveCallerTelegramId(req, env);
    if (!callerId || !Number.isInteger(callerId)) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }
  } catch {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  try {
    const clientIp = extractClientIp(req);
    const allowedRate = await enforceRateLimit(req, res, {
      env,
      fetchImpl: fetch,
      buckets: [
        { key: `groups:user:${callerId}`, limit: 40, windowSeconds: 60 },
        { key: `groups:ip:${clientIp}`, limit: 80, windowSeconds: 60 },
      ],
    });
    if (!allowedRate) return;

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const action = body.action;
    const sbHeaders = {
      apikey: sbServiceKey,
      Authorization: `Bearer ${sbServiceKey}`,
      'Content-Type': 'application/json',
    };

    if (action === 'overview') {
      const resp = await fetch(`${sbUrl}/rest/v1/rpc/get_my_group_overview`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_telegram_id: callerId }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to load group' });
      }
      const data = await resp.json();
      return res.status(200).json(data);
    }

    if (action === 'join') {
      const code = String(body.inviteCode || '').trim().slice(0, 64);
      const confirmSwitch = Boolean(body.confirmSwitch);
      if (!code) {
        return res.status(400).json({ ok: false, code: 'INVALID_CODE', error: 'Invalid invite code' });
      }

      const resp = await fetch(`${sbUrl}/rest/v1/rpc/join_group_by_code`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({
          p_invite_code: code,
          p_telegram_id: callerId,
          p_confirm_switch: confirmSwitch,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to join group' });
      }
      const data = await resp.json();
      return res.status(200).json(data);
    }

    if (action === 'leave') {
      const resp = await fetch(`${sbUrl}/rest/v1/rpc/leave_my_group`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_telegram_id: callerId }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to leave group' });
      }
      const data = await resp.json();
      return res.status(200).json(data);
    }

    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Internal error' });
  }
}
