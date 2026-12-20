import { api } from 'sdk';
import { CONFIG } from './config.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderStartRichHtml(name, _balance, lang) {
  const safeName = escapeHtml(name || 'Student');
  const appUrl = escapeHtml(CONFIG.STUDENT_WEBAPP_URL);

  if (lang === 'ru') {
    return (
      `<h2><tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> Привет, ${safeName}!</h2>` +
      `<tg-button-row>` +
      `<tg-button type="web_app" style="primary" url="${appUrl}"><tg-emoji emoji-id="5890925363067886150">✨</tg-emoji> Открыть платформу</tg-button>` +
      `</tg-button-row>`
    );
  }

  return (
    `<h2><tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> Salom, ${safeName}!</h2>` +
    `<tg-button-row>` +
    `<tg-button type="web_app" style="primary" url="${appUrl}"><tg-emoji emoji-id="5890925363067886150">✨</tg-emoji> Platformani ochish</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderSupportRichHtml(lang) {
  const supportUrl = escapeHtml(`https://t.me/${CONFIG.SUPPORT_USERNAME}`);

  if (lang === 'ru') {
    return (
      `<h2><tg-emoji emoji-id="5409194306365829029">✈️</tg-emoji> Поддержка</h2>` +
      `<p>Если вы обнаружили техническую ошибку в работе платформы или у вас есть вопросы, пожалуйста, свяжитесь с нами.</p>` +
      `<tg-button-row>` +
      `<tg-button type="url" style="primary" url="${supportUrl}"><tg-emoji emoji-id="5408955961450705923">❤</tg-emoji> Связаться</tg-button>` +
      `</tg-button-row>`
    );
  }

  return (
    `<h2><tg-emoji emoji-id="5409194306365829029">✈️</tg-emoji> Qo'llab quvvatlash</h2>` +
    `<p>Agar platforma ishlashida texnik xatolik aniqlagan bo'lsangiz yoki savollaringiz mavjud bo'lsa, iltimos, biz bilan bog'laning.</p>` +
    `<tg-button-row>` +
    `<tg-button type="url" style="primary" url="${supportUrl}"><tg-emoji emoji-id="5408955961450705923">❤</tg-emoji> Bog'lanish</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderLangRichHtml(lang) {
  const title =
    lang === 'ru'
      ? '<tg-emoji emoji-id="5409014875517104495">📝</tg-emoji> Выберите язык интерфейса:'
      : '<tg-emoji emoji-id="5409014875517104495">📝</tg-emoji> Interfeys tilini tanlang:';

  return (
    `<h3>${title}</h3>` +
    `<tg-button-row>` +
    `<tg-button type="callback_data" data="lang:uz">🇺🇿 O'zbekcha</tg-button>` +
    `<tg-button type="callback_data" data="lang:ru">🇷🇺 Русский</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderLangConfirmRichHtml(newLang) {
  if (newLang === 'ru') {
    return `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Язык изменён на <b>Русский</b>.</p>`;
  }
  return `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Til <b>O'zbekcha</b>ga o'zgartirildi.</p>`;
}

function formatUserLink(name, username, telegramId) {
  const safeName = escapeHtml(name || 'Student');
  const cleanUser = username ? String(username).replace(/^@/, '').trim() : '';
  if (cleanUser) {
    const safeUser = escapeHtml(cleanUser);
    return `<a href="https://t.me/${safeUser}">${safeName}</a>`;
  }
  if (telegramId) {
    return `<a href="tg://user?id=${encodeURIComponent(String(telegramId))}">${safeName}</a>`;
  }
  return `<b>${safeName}</b>`;
}

export function renderFriendSentRichHtml(targetName, lang, accepted = false, targetUsername = null, targetId = null) {
  const link = formatUserLink(targetName, targetUsername, targetId);
  if (accepted) {
    return lang === 'ru'
      ? `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Вы и ${link} теперь друзья!</p>`
      : `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Siz va ${link} endi do'stsiz!</p>`;
  }
  return lang === 'ru'
    ? `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Запрос в друзья отправлен пользователю ${link}.</p>`
    : `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> ${link}ga do'stlik so'rovi yuborildi.</p>`;
}

export function renderFriendRequestRichHtml(senderName, senderUsername, friendshipId, lang, senderId = null) {
  const link = formatUserLink(senderName, senderUsername, senderId);
  const body =
    lang === 'ru'
      ? `<h3><tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> Новая заявка в друзья</h3><p>${link} хочет добавить вас в друзья.</p>`
      : `<h3><tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> Yangi do'stlik so'rovi</h3><p>${link} sizni do'stlar ro'yxatiga qo'shmoqchi.</p>`;

  const acceptLabel = lang === 'ru' ? 'Принять' : 'Qabul qilish';
  const declineLabel = lang === 'ru' ? 'Отклонить' : 'Rad etish';
  const fid = escapeHtml(String(friendshipId));

  return (
    body +
    `<tg-button-row>` +
    `<tg-button type="callback_data" style="primary" data="friend_accept:${fid}"><tg-emoji emoji-id="5985596818912712352">✅</tg-emoji> ${acceptLabel}</tg-button>` +
    `<tg-button type="callback_data" data="friend_decline:${fid}"><tg-emoji emoji-id="5985346521103604145">❌</tg-emoji> ${declineLabel}</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderFriendDecisionRichHtml(lang, accepted) {
  if (accepted) {
    return lang === 'ru'
      ? `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> <b>Заявка принята!</b> Теперь вы друзья.</p>`
      : `<p><tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> <b>So'rov qabul qilindi!</b> Endi siz do'stsiz.</p>`;
  }
  return lang === 'ru'
    ? `<p><tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> <b>Заявка отклонена.</b></p>`
    : `<p><tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> <b>So'rov rad etildi.</b></p>`;
}

export function renderRefRichHtml(friendLink, shareUrl, lang) {
  const safeLink = escapeHtml(friendLink);
  const safeShare = escapeHtml(shareUrl);

  if (lang === 'ru') {
    return (
      `<h2><tg-emoji emoji-id="6033125983572201397">👥</tg-emoji> Пригласить друга</h2>` +
      `<p><code>${safeLink}</code></p>` +
      `<p>Отправьте эту ссылку другу — он сможет сразу добавить вас в друзья и присоединиться к <b>Rashidov School</b>.</p>` +
      `<tg-button-row>` +
      `<tg-button type="url" style="primary" url="${safeShare}"><tg-emoji emoji-id="6028346797368283073">✈️</tg-emoji> Отправить</tg-button>` +
      `</tg-button-row>`
    );
  }

  return (
    `<h2><tg-emoji emoji-id="6033125983572201397">👥</tg-emoji> Do'stni taklif qilish</h2>` +
    `<p><code>${safeLink}</code></p>` +
    `<p>Ushbu havolani do'stingizga yuboring — u sizni darhol do'stlar ro'yxatiga qo'shib, <b>Rashidov School</b>ga qo'shiladi.</p>` +
    `<tg-button-row>` +
    `<tg-button type="url" style="primary" url="${safeShare}"><tg-emoji emoji-id="6028346797368283073">✈️</tg-emoji> Yuborish</tg-button>` +
    `</tg-button-row>`
  );
}

export async function sendRichWithFallback({
  chatId,
  richHtml,
  fallbackText,
  fallbackReplyMarkup,
}) {
  try {
    const res = await api.sendRichMessage({
      chat_id: chatId,
      rich_message: { html: richHtml },
    });
    return res ?? null;
  } catch (err) {
    console.warn('sendRichMessage failed, falling back to sendMessage:', err?.message || err);
  }

  return await api.sendMessage({
    chat_id: chatId,
    text: fallbackText,
    parse_mode: 'HTML',
    reply_markup: fallbackReplyMarkup,
  });
}
