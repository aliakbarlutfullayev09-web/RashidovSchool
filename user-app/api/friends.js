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
  const data = await resp.json().catch(() => null);
  return { ok: resp.ok && data?.ok !== false, messageId: data?.result?.message_id ?? null };
}

async function editTelegramRequestMessage(fetchImpl, botToken, chatId, messageId, lang, accepted) {
  const richHtml = accepted
    ? lang === 'ru'
      ? `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> <b>Заявка принята!</b> Теперь вы друзья.</p>`
      : `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> <b>So'rov qabul qilindi!</b> Endi siz do'stsiz.</p>`
    : lang === 'ru'
      ? `<p><tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> <b>Заявка отклонена.</b></p>`
      : `<p><tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> <b>So'rov rad etildi.</b></p>`;

  const richResp = await fetchImpl(`https://api.telegram.org/bot${botToken}/editMessageText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      rich_message: { html: richHtml },
    }),
  }).catch(() => null);

  if (richResp?.ok) {
    const richData = await richResp.json().catch(() => null);
    if (richData?.ok) return true;
  }

  const fallbackResp = await fetchImpl(`https://api.telegram.org/bot${botToken}/editMessageText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      text: richHtml.replace(/<\/?p>/g, ''),
      parse_mode: 'HTML',
    }),
  }).catch(() => null);

  return Boolean(fallbackResp?.ok);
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
        { key: `friends:user:${callerId}`, limit: 40, windowSeconds: 60 },
        { key: `friends:ip:${clientIp}`, limit: 80, windowSeconds: 60 },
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
      const resp = await fetch(`${sbUrl}/rest/v1/rpc/get_friends_overview`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_telegram_id: callerId }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to load friends' });
      }
      const data = await resp.json();
      return res.status(200).json(data);
    }

    if (action === 'search') {
      const query = String(body.query || '').slice(0, 64);
      const resp = await fetch(`${sbUrl}/rest/v1/rpc/search_users_for_friend`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_query: query, p_caller_id: callerId }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, users: [], error: errText || 'Search failed' });
      }
      const data = await resp.json();
      return res.status(200).json(data);
    }

    if (action === 'request') {
      const targetId = Number(body.targetId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ ok: false, error: 'Invalid targetId' });
      }

      const resp = await fetch(`${sbUrl}/rest/v1/rpc/send_friend_request`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_target_id: targetId, p_requester_id: callerId }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to send request' });
      }
      const data = await resp.json();

      if (data?.ok && data.status === 'pending_sent' && !data.already_pending && botToken) {
        const notifyAllowed = await enforceRateLimit(req, res, {
          env,
          fetchImpl: fetch,
          buckets: [
            { key: `friend_req_notify:${callerId}:${targetId}`, limit: 1, windowSeconds: 300 },
          ],
        });
        if (!notifyAllowed) {
          return res.status(200).json(data);
        }

        const callerResp = await fetch(
          `${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}&select=full_name,username&limit=1`,
          { headers: sbHeaders }
        );
        const targetResp = await fetch(
          `${sbUrl}/rest/v1/users?telegram_id=eq.${targetId}&select=language&limit=1`,
          { headers: sbHeaders }
        );
        const callerRow = callerResp.ok ? (await callerResp.json())?.[0] : null;
        const targetRow = targetResp.ok ? (await targetResp.json())?.[0] : null;
        const callerName = callerRow?.full_name || 'Student';
        const targetLang = targetRow?.language === 'ru' ? 'ru' : 'uz';

        const callerUser = callerRow?.username ? String(callerRow.username).replace(/^@/, '') : '';
        const callerLink = callerUser
          ? `<a href="https://t.me/${callerUser}">${callerName}</a>`
          : `<a href="tg://user?id=${callerId}">${callerName}</a>`;

        const msg = targetLang === 'ru'
          ? `<tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> <b>Новая заявка в друзья!</b>\n${callerLink} хочет добавить вас в друзья.`
          : `<tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> <b>Yangi do'stlik so'rovi!</b>\n${callerLink} sizni do'stlar ro'yxatiga qo'shmoqchi.`;

        const fid = data.friendship_id;
        if (fid) {
          const sent = await sendTelegramMessage(fetch, botToken, targetId, msg, {
            inline_keyboard: [[
              {
                text: targetLang === 'ru' ? 'Принять' : 'Qabul qilish',
                icon_custom_emoji_id: '5427009714745517609',
                callback_data: `friend_accept:${fid}`,
                style: 'primary',
              },
              {
                text: targetLang === 'ru' ? 'Отклонить' : 'Rad etish',
                icon_custom_emoji_id: '5465665476971471368',
                callback_data: `friend_decline:${fid}`,
              },
            ]],
          }).catch(() => null);

          if (sent?.messageId) {
            await fetch(`${sbUrl}/rest/v1/friendships?id=eq.${fid}`, {
              method: 'PATCH',
              headers: sbHeaders,
              body: JSON.stringify({
                request_chat_id: targetId,
                request_message_id: sent.messageId,
              }),
            }).catch(() => {});
          }
        }
      }

      return res.status(200).json(data);
    }

    if (action === 'respond') {
      const friendshipId = Number(body.friendshipId);
      const decision = String(body.decision || '');
      if (!Number.isInteger(friendshipId) || !['accept', 'decline', 'remove'].includes(decision)) {
        return res.status(400).json({ ok: false, error: 'Invalid parameters' });
      }

      // Fetch stored Telegram message ref before updating/deleting
      let msgRef = null;
      if (botToken && (decision === 'accept' || decision === 'decline')) {
        const refResp = await fetch(
          `${sbUrl}/rest/v1/friendships?id=eq.${friendshipId}&select=request_chat_id,request_message_id&limit=1`,
          { headers: sbHeaders }
        ).catch(() => null);
        if (refResp?.ok) {
          const refRows = await refResp.json().catch(() => []);
          msgRef = refRows?.[0] || null;
        }
      }

      const resp = await fetch(`${sbUrl}/rest/v1/rpc/respond_friend_request`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({
          p_friendship_id: friendshipId,
          p_action: decision,
          p_caller_id: callerId,
        }),
      });
      const data = resp.ok ? await resp.json() : { ok: false };

      if (data?.ok && botToken && msgRef?.request_chat_id && msgRef?.request_message_id) {
        const callerResp = await fetch(
          `${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}&select=language&limit=1`,
          { headers: sbHeaders }
        ).catch(() => null);
        const callerRow = callerResp?.ok ? (await callerResp.json().catch(() => []))?.[0] : null;
        const callerLang = callerRow?.language === 'ru' ? 'ru' : 'uz';
        await editTelegramRequestMessage(
          fetch,
          botToken,
          msgRef.request_chat_id,
          msgRef.request_message_id,
          callerLang,
          decision === 'accept'
        ).catch(() => {});
      }

      return res.status(200).json(data);
    }

    if (action === 'invite_study') {
      const friendId = Number(body.friendId);
      if (!Number.isInteger(friendId) || friendId <= 0 || friendId === callerId) {
        return res.status(400).json({ ok: false, error: 'Invalid friendId' });
      }

      // Per-pair cooldown (1 invite per 5 minutes)
      const inviteAllowed = await enforceRateLimit(req, res, {
        env,
        fetchImpl: fetch,
        buckets: [
          { key: `study_invite:${callerId}:${friendId}`, limit: 1, windowSeconds: 300 },
        ],
      });
      if (!inviteAllowed) return;

      // Verify accepted friendship
      const checkResp = await fetch(
        `${sbUrl}/rest/v1/friendships?status=eq.accepted&or=(and(requester_id.eq.${callerId},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${callerId}))&limit=1`,
        { headers: sbHeaders }
      );
      const rows = checkResp.ok ? await checkResp.json() : [];
      if (!rows || rows.length === 0) {
        return res.status(403).json({ ok: false, error: 'Not friends' });
      }

      if (!botToken) {
        return res.status(500).json({ ok: false, error: 'Bot token missing' });
      }

      const [callerResp, friendResp] = await Promise.all([
        fetch(`${sbUrl}/rest/v1/users?telegram_id=eq.${callerId}&select=full_name,username&limit=1`, { headers: sbHeaders }),
        fetch(`${sbUrl}/rest/v1/users?telegram_id=eq.${friendId}&select=language&limit=1`, { headers: sbHeaders }),
      ]);
      const callerRow = callerResp.ok ? (await callerResp.json())?.[0] : null;
      const friendRow = friendResp.ok ? (await friendResp.json())?.[0] : null;
      const callerName = callerRow?.full_name || 'Student';
      const friendLang = friendRow?.language === 'ru' ? 'ru' : 'uz';
      const subject = body.subject ? String(body.subject).slice(0, 60) : '';
      const webAppUrl = env.USER_APP_URL || env.WEBAPP_URL || 'https://rashidov-school.vercel.app';

      const msg = friendLang === 'ru'
        ? `🍅 <b>${callerName} зовёт тебя учиться вместе!</b>\n${subject ? `📚 Предмет: <b>${subject}</b>\n` : ''}Запускай Помодоро таймер и держите фокус вместе 🔥`
        : `🍅 <b>${callerName} sizni birga o'qishga chaqiryapti!</b>\n${subject ? `📚 Fan: <b>${subject}</b>\n` : ''}Pomodoro taymerni ishga tushiring va birga diqqatni jamlang 🔥`;

      const sent = await sendTelegramMessage(fetch, botToken, friendId, msg, {
        inline_keyboard: [[
          {
            text: friendLang === 'ru' ? '🚀 Начать Помодоро' : '🚀 Pomodoroni boshlash',
            web_app: { url: webAppUrl },
          },
        ]],
      });

      return res.status(200).json({ ok: Boolean(sent?.ok) });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Internal error' });
  }
}
