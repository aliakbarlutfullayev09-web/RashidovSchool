import { api } from 'sdk';
import { CONFIG } from './config.js';

export const EMOJI = {
  WAVE: '<tg-emoji emoji-id="5247133031235329609">👋</tg-emoji>',
  SPARKLES: '<tg-emoji emoji-id="5890925363067886150">✨</tg-emoji>',
  CHECK: '<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji>',
  CROSS: '<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji>',
  NOTE: '<tg-emoji emoji-id="5409014875517104495">📝</tg-emoji>',
  PLANE: '<tg-emoji emoji-id="5409194306365829029">✈️</tg-emoji>',
  HEART: '<tg-emoji emoji-id="5408955961450705923">❤</tg-emoji>',
  PARTY: '<tg-emoji emoji-id="5436040291507247633">🎉</tg-emoji>',
  BRAIN: '<tg-emoji emoji-id="5237799019329105246">🧠</tg-emoji>',
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const ADMIN_WEBAPP_URL =
  CONFIG.ADMIN_WEBAPP_URL && !CONFIG.ADMIN_WEBAPP_URL.includes('lms-admin-app.vercel.app')
    ? CONFIG.ADMIN_WEBAPP_URL
    : 'https://rashidov-school-12a2.vercel.app/';

export function renderAdminStartRich(name, role, subjectsStr) {
  const safeName = escapeHtml(name || 'Admin');
  const safeRole = escapeHtml(role || 'admin');
  const safeSubjects = escapeHtml(subjectsStr || 'Не привязан');
  const appUrl = escapeHtml(ADMIN_WEBAPP_URL);

  return (
    `<h2>${EMOJI.WAVE} ${safeName}</h2>` +
    `<p><b>Роль:</b> <code>${safeRole}</code><br/><b>Предмет:</b> ${safeSubjects}</p>` +
    `<tg-button-row>` +
    `<tg-button type="web_app" style="primary" url="${appUrl}">${EMOJI.SPARKLES} Панель управления</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderAdminHelpRich(commandsHtml) {
  const appUrl = escapeHtml(ADMIN_WEBAPP_URL);
  return (
    `<h2>${EMOJI.NOTE} Команды Rashidov Studio</h2>` +
    `<p>${commandsHtml}</p>` +
    `<tg-button-row>` +
    `<tg-button type="web_app" style="primary" url="${appUrl}">${EMOJI.SPARKLES} Панель управления</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderStudentProfileRich({
  uid,
  displayName,
  username,
  classGroup,
  role,
  balanceStr,
  streakDays,
  lastActive,
  canGift,
}) {
  const safeName = escapeHtml(displayName);
  const safeClass = escapeHtml(classGroup || 'Abituriyent');
  const safeRole = escapeHtml(role || 'student');
  const safeActive = escapeHtml(lastActive || '—');
  const safeUser = username ? escapeHtml(username) : '';

  const lines = [];
  if (safeUser) lines.push(`<b>Username:</b> @${safeUser}`);
  lines.push(`<b>Telegram ID:</b> <code>${uid}</code>`);
  if (!safeUser) lines.push(`<b>Чат без username:</b> <code>tg://openmessage?user_id=${uid}</code>`);
  lines.push(`<b>Класс:</b> ${safeClass}`);
  lines.push(`<b>Роль:</b> <code>${safeRole}</code>`);
  lines.push(`<b>Баланс:</b> ${balanceStr} ${EMOJI.BRAIN}`);
  lines.push(`<b>Streak:</b> ${Number(streakDays || 0)} дн.`);
  lines.push(`<b>Активность:</b> ${safeActive}`);

  let buttons = '';
  if (safeUser) {
    buttons +=
      `<tg-button-row>` +
      `<tg-button type="url" style="primary" url="https://t.me/${safeUser}">${EMOJI.SPARKLES} Открыть @${safeUser}</tg-button>` +
      `</tg-button-row>`;
  }
  buttons +=
    `<tg-button-row>` +
    `<tg-button type="callback_data" ${safeUser ? '' : 'style="primary" '}data="quick_msg:${uid}">${EMOJI.PLANE} Написать ученику</tg-button>` +
    `</tg-button-row>`;
  if (canGift) {
    buttons +=
      `<tg-button-row>` +
      `<tg-button type="callback_data" data="quick_gift:${uid}:100">${EMOJI.PARTY} +100 ${EMOJI.BRAIN}</tg-button>` +
      `<tg-button type="callback_data" data="quick_gift:${uid}:500">${EMOJI.PARTY} +500 ${EMOJI.BRAIN}</tg-button>` +
      `</tg-button-row>`;
  }

  return `<h3>${EMOJI.SPARKLES} ${safeName}</h3><p>${lines.join('<br/>')}</p>${buttons}`;
}

export function renderBroadcastPromptRich() {
  return (
    `<h3>${EMOJI.PLANE} Рассылка</h3>` +
    `<p>Пришлите любое сообщение: текст, премиум-эмодзи, фото, GIF, видео, кружочек, голосовое, аудио, стикер или файл.</p>` +
    `<tg-button-row>` +
    `<tg-button type="callback_data" data="broadcast:cancel">${EMOJI.CROSS} Отмена</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderDirectMsgPromptRich(targetId) {
  return (
    `<h3>${EMOJI.PLANE} Сообщение ученику</h3>` +
    `<p>Отправьте текст, премиум-эмодзи, фото, GIF, видео, кружочек, голосовое, аудио, стикер или файл для <code>${Number(targetId)}</code>:</p>` +
    `<tg-button-row>` +
    `<tg-button type="callback_data" data="direct_msg:cancel">${EMOJI.CROSS} Отмена</tg-button>` +
    `</tg-button-row>`
  );
}

export function renderAccessDeniedRich() {
  return `<p>${EMOJI.CROSS} <b>Доступ запрещён.</b></p>`;
}

export function renderRefRich(friendLink, shareUrl) {
  const safeLink = escapeHtml(friendLink);
  const safeShare = escapeHtml(shareUrl);

  return (
    `<h2><tg-emoji emoji-id="6033125983572201397">👥</tg-emoji> Пригласить друга</h2>` +
    `<p><code>${safeLink}</code></p>` +
    `<p>Отправьте эту ссылку другу — он сможет сразу добавить вас в друзья и присоединиться к <b>Rashidov School</b>.</p>` +
    `<tg-button-row>` +
    `<tg-button type="url" style="primary" url="${safeShare}"><tg-emoji emoji-id="6028346797368283073">✈️</tg-emoji> Отправить</tg-button>` +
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

  const payload = {
    chat_id: chatId,
    text: fallbackText,
    parse_mode: 'HTML',
  };
  if (fallbackReplyMarkup) payload.reply_markup = fallbackReplyMarkup;
  return await api.sendMessage(payload);
}
