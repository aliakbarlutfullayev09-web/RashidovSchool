import {
  applyCorsHeaders,
  verifyBearerJwt,
  verifyTelegramInitData,
} from './_lib/telegramAuth.js';
import {
  applySecurityHeaders,
  checkRateLimitVerdict,
  enforceRateLimit,
  extractClientIp,
} from './_lib/rateLimit.js';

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

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MAX_FOCUS_SECONDS = 180 * 60;

async function sendPomodoroMinimizeNotification(fetchImpl, botToken, chatId, { lang, subject, remainingFormatted, pomodoroUrl }) {
  const safeSubject = escapeHtml(subject);
  const safeTime = escapeHtml(remainingFormatted);
  const safeUrl = escapeHtml(pomodoroUrl);

  const isRu = lang === 'ru';
  const richHtml = isRu
    ? (
        `<h2><tg-emoji emoji-id="5881702736843511327">⚠️</tg-emoji> Фокус на паузе</h2>` +
        `<p>` +
        (safeTime ? `Осталось времени: <b>${safeTime}</b><br/>` : '') +
        `Вы вышли из приложения — таймер остановлен. Вернитесь в течение <b>30 секунд</b>, чтобы не потерять сессию.` +
        `</p>` +
        `<tg-button-row>` +
        `<tg-button type="web_app" style="primary" url="${safeUrl}"><tg-emoji emoji-id="4922973728939182487">🧬</tg-emoji> Вернуться в Помодоро</tg-button>` +
        `</tg-button-row>`
      )
    : (
        `<h2><tg-emoji emoji-id="5881702736843511327">⚠️</tg-emoji> Fokus pauzada</h2>` +
        `<p>` +
        (safeTime ? `Qolgan vaqt: <b>${safeTime}</b><br/>` : '') +
        `Ilovadan chiqib ketdingiz — taymer to'xtatilgan. Sessiyani yo'qotmaslik uchun <b>30 soniya</b> ichida qayting.` +
        `</p>` +
        `<tg-button-row>` +
        `<tg-button type="web_app" style="primary" url="${safeUrl}"><tg-emoji emoji-id="4922973728939182487">🧬</tg-emoji> Pomodoroga qaytish</tg-button>` +
        `</tg-button-row>`
      );

  try {
    const richResp = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendRichMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        disable_notification: false,
        rich_message: { html: richHtml },
      }),
    });
    if (richResp.ok) {
      const richJson = await richResp.json().catch(() => null);
      if (richJson?.ok) return true;
    }
  } catch {}

  const fallbackText = isRu
    ? (
        `<tg-emoji emoji-id="5881702736843511327">⚠️</tg-emoji> <b>Фокус на паузе</b>\n\n` +
        (safeTime ? `Осталось времени: <b>${safeTime}</b>\n` : '') +
        `Вы вышли из приложения — таймер остановлен. Вернитесь в течение <b>30 секунд</b>, чтобы не потерять сессию.`
      )
    : (
        `<tg-emoji emoji-id="5881702736843511327">⚠️</tg-emoji> <b>Fokus pauzada</b>\n\n` +
        (safeTime ? `Qolgan vaqt: <b>${safeTime}</b>\n` : '') +
        `Ilovadan chiqib ketdingiz — taymer to'xtatilgan. Sessiyani yo'qotmaslik uchun <b>30 soniya</b> ichida qayting.`
      );

  const payload = {
    chat_id: chatId,
    text: fallbackText,
    parse_mode: 'HTML',
    disable_notification: false,
    reply_markup: {
      inline_keyboard: [[
        {
          text: isRu ? '🍅 Вернуться в Помодоро' : '🍅 Pomodoroga qaytish',
          web_app: { url: pomodoroUrl },
        },
      ]],
    },
  };
  const resp = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return resp.ok;
}

export function createPomodoroHandler({
  fetchImpl = fetch,
  env = process.env,
  limiterFn = null,
} = {}) {
  return async function handler(req, res) {
    applyCorsHeaders(req, res);
    applySecurityHeaders(res);
    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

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
        fetchImpl,
        limiterFn,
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
        const dedupeVerdict = await checkRateLimitVerdict(
          { key: `pomodoro:minimize:${callerId}`, limit: 1, windowSeconds: 3 },
          { env, fetchImpl, limiterFn }
        ).catch(() => ({ allowed: true }));
        if (dedupeVerdict && dedupeVerdict.allowed === false) {
          return res.status(200).json({ ok: true, deduplicated: true });
        }

        const subject = String(body.subject || '').slice(0, 80);
        const lang = body.lang === 'ru' ? 'ru' : 'uz';
        const remainingFormatted = body.remainingFormatted ? String(body.remainingFormatted).slice(0, 10) : '';

        // Pause focus status in DB
        await fetchImpl(`${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}`, {
          method: 'PATCH',
          headers: sbHeaders,
          body: JSON.stringify({ is_focusing: false }),
        }).catch(() => {});

        if (botToken) {
          const webAppUrl = (env.USER_APP_URL || env.WEBAPP_URL || 'https://rashidov-school.vercel.app').replace(/\/$/, '');
          const pomodoroUrl = `${webAppUrl}/?tab=pomodoro`;
          await sendPomodoroMinimizeNotification(fetchImpl, botToken, callerId, {
            lang,
            subject,
            remainingFormatted,
            pomodoroUrl,
          }).catch(() => {});
        }

        return res.status(200).json({ ok: true });
      }

      if (action === 'set_focus_status') {
        const isFocusing = Boolean(body.isFocusing);
        const subject = body.subject ? String(body.subject).slice(0, 80) : null;
        const rawDuration = Number(body.remainingSeconds);
        const durationSeconds = Number.isFinite(rawDuration)
          ? Math.min(MAX_FOCUS_SECONDS, Math.max(0, Math.floor(rawDuration)))
          : 0;
        const now = new Date();
        const endsAt = isFocusing && durationSeconds > 0
          ? new Date(now.getTime() + durationSeconds * 1000).toISOString()
          : null;

        await fetchImpl(`${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}`, {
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

        const insertResp = await fetchImpl(`${sbUrl}/rest/v1/pomodoro_sessions`, {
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

        await fetchImpl(`${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}`, {
          method: 'PATCH',
          headers: sbHeaders,
          body: JSON.stringify({
            is_focusing: false,
            focus_subject: null,
            focus_started_at: null,
            focus_ends_at: null,
          }),
        }).catch(() => {});

        const rankResp = await fetchImpl(`${sbUrl}/rest/v1/rpc/get_weekly_focus_rank`, {
          method: 'POST',
          headers: sbHeaders,
          body: JSON.stringify({ p_telegram_id: callerId }),
        });
        const stats = rankResp.ok ? await rankResp.json() : null;

        return res.status(200).json({ ok: true, stats });
      }

      if (action === 'get_stats') {
        const rankResp = await fetchImpl(`${sbUrl}/rest/v1/rpc/get_weekly_focus_rank`, {
          method: 'POST',
          headers: sbHeaders,
          body: JSON.stringify({ p_telegram_id: callerId }),
        });
        const stats = rankResp.ok ? await rankResp.json() : { ok: true, rank: null, weekly_minutes: 0, today_minutes: 0 };

        const historyResp = await fetchImpl(
          `${sbUrl}/rest/v1/pomodoro_sessions?telegram_id=eq.${callerId}&completed=eq.true&session_type=eq.focus&order=completed_at.desc&limit=10`,
          { headers: sbHeaders }
        );
        const recentSessions = historyResp.ok ? await historyResp.json() : [];

        return res.status(200).json({ ok: true, stats, recentSessions });
      }

      return res.status(400).json({ ok: false, error: 'Unknown action' });
    } catch (err) {
      console.error('Pomodoro endpoint error:', err?.message || err);
      return res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', error: 'Internal server error' });
    }
  };
}

export default createPomodoroHandler();
