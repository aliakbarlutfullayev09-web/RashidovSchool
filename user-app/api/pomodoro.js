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

async function sendTelegramMessage(fetchImpl, botToken, chatId, text, replyMarkup = null) {
  const payload = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }
  const resp = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return resp.ok;
}

export default async function handler(req, res) {
  applyCorsHeaders(req, res);
  applySecurityHeaders(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const env = process.env;
  const botToken = env.STUDENT_BOT_TOKEN || env.BOT_TOKEN || env.TELEGRAM_BOT_TOKEN;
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
        { key: `pomodoro:user:${callerId}`, limit: 40, windowSeconds: 60 },
        { key: `pomodoro:ip:${clientIp}`, limit: 80, windowSeconds: 60 },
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

    if (action === 'notify_minimize') {
      const minNotifyAllowed = await enforceRateLimit(req, res, {
        env,
        fetchImpl: fetch,
        buckets: [
          { key: `pomodoro_min_notify:${callerId}`, limit: 1, windowSeconds: 15 },
        ],
      });
      if (!minNotifyAllowed) {
        return res.status(200).json({ ok: true, deduplicated: true });
      }

      const subject = String(body.subject || '').slice(0, 80);
      const lang = body.lang === 'ru' ? 'ru' : 'uz';
      const remainingText = body.remainingFormatted ? ` (${String(body.remainingFormatted).slice(0, 10)})` : '';

      // Pause focus status in DB
      await fetch(`${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}`, {
        method: 'PATCH',
        headers: sbHeaders,
        body: JSON.stringify({ is_focusing: false }),
      }).catch(() => {});

      if (botToken) {
        const msg = lang === 'ru'
          ? `⏸ <b>Вы свернули Помодоро таймер${remainingText}!</b>\n${subject ? `📚 Предмет: <b>${subject}</b>\n` : ''}⏳ Таймер поставлен на паузу. У вас есть <b>30 секунд</b>, чтобы вернуться в приложение и продолжить сессию!`
          : `⏸ <b>Pomodoro taymerni yig'ib qo'ydingiz${remainingText}!</b>\n${subject ? `📚 Fan: <b>${subject}</b>\n` : ''}⏳ Taymer to'xtatildi. Sessiyani davom ettirish uchun <b>30 soniya</b> ichida ilovaga qayting!`;

        const webAppUrl = env.USER_APP_URL || env.WEBAPP_URL || 'https://rashidov-school.vercel.app';
        const replyMarkup = {
          inline_keyboard: [[
            {
              text: lang === 'ru' ? '🍅 Вернуться к таймеру' : '🍅 Taymerga qaytish',
              web_app: { url: webAppUrl },
            },
          ]],
        };
        await sendTelegramMessage(fetch, botToken, callerId, msg, replyMarkup).catch(() => {});
      }

      return res.status(200).json({ ok: true });
    }

    if (action === 'set_focus_status') {
      const isFocusing = Boolean(body.isFocusing);
      const subject = body.subject ? String(body.subject).slice(0, 80) : null;
      const durationSeconds = Number(body.remainingSeconds || 0);
      const now = new Date();
      const endsAt = isFocusing && durationSeconds > 0
        ? new Date(now.getTime() + durationSeconds * 1000).toISOString()
        : null;

      await fetch(`${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}`, {
        method: 'PATCH',
        headers: sbHeaders,
        body: JSON.stringify({
          is_focusing: isFocusing,
          focus_subject: isFocusing ? subject : null,
          focus_started_at: isFocusing ? now.toISOString() : null,
          focus_ends_at: endsAt,
        }),
      });

      return res.status(200).json({ ok: true });
    }

    if (action === 'complete_session') {
      const durationMinutes = Math.min(180, Math.max(1, Math.round(Number(body.durationMinutes) || 25)));
      const sessionType = ['focus', 'short_break', 'long_break'].includes(body.sessionType)
        ? body.sessionType
        : 'focus';
      const subjectName = body.subjectName ? String(body.subjectName).slice(0, 80) : null;
      const taskTitle = body.taskTitle ? String(body.taskTitle).slice(0, 120) : null;

      const insertResp = await fetch(`${sbUrl}/rest/v1/pomodoro_sessions`, {
        method: 'POST',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          telegram_id: callerId,
          subject_name: subjectName,
          task_title: taskTitle,
          duration_minutes: durationMinutes,
          session_type: sessionType,
          completed: true,
          completed_at: new Date().toISOString(),
        }),
      });

      if (!insertResp.ok) {
        return res.status(502).json({ ok: false, error: 'Failed to save session' });
      }

      await fetch(`${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}`, {
        method: 'PATCH',
        headers: sbHeaders,
        body: JSON.stringify({
          is_focusing: false,
          focus_subject: null,
          focus_started_at: null,
          focus_ends_at: null,
        }),
      }).catch(() => {});

      const rankResp = await fetch(`${sbUrl}/rest/v1/rpc/get_weekly_focus_rank`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_telegram_id: callerId }),
      });
      const stats = rankResp.ok ? await rankResp.json() : null;

      return res.status(200).json({ ok: true, stats });
    }

    if (action === 'get_stats') {
      const rankResp = await fetch(`${sbUrl}/rest/v1/rpc/get_weekly_focus_rank`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_telegram_id: callerId }),
      });
      const stats = rankResp.ok ? await rankResp.json() : { ok: true, rank: null, weekly_minutes: 0, today_minutes: 0 };

      const historyResp = await fetch(
        `${sbUrl}/rest/v1/pomodoro_sessions?telegram_id=eq.${callerId}&completed=eq.true&session_type=eq.focus&order=completed_at.desc&limit=10`,
        { headers: sbHeaders }
      );
      const recentSessions = historyResp.ok ? await historyResp.json() : [];

      return res.status(200).json({ ok: true, stats, recentSessions });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Internal error' });
  }
}
