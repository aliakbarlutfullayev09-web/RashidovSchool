import { api } from 'sdk';
import { getUser, respondFriendRequest, updateLanguage } from '../lib/supabase.js';
import { renderFriendDecisionRichHtml, renderLangConfirmRichHtml } from '../lib/widgets.js';

export default async function (query) {
  const data = String(query.data || '');

  if (data.startsWith('friend_accept:') || data.startsWith('friend_decline:')) {
    const [actionRaw, fidRaw] = data.split(':');
    if (!/^\d+$/.test(fidRaw || '')) {
      await api.answerCallbackQuery({ callback_query_id: query.id, text: 'Invalid request', show_alert: true });
      return;
    }

    const accepted = actionRaw === 'friend_accept';
    const action = accepted ? 'accept' : 'decline';
    try {
      const res = await respondFriendRequest(Number(fidRaw), action, query.from.id);
      if (!res?.ok) {
        await api.answerCallbackQuery({
          callback_query_id: query.id,
          text: String(res?.error || 'Error'),
          show_alert: true,
        });
        return;
      }
    } catch (err) {
      console.warn('friend callback failed:', err?.message || err);
      await api.answerCallbackQuery({ callback_query_id: query.id, text: 'Xatolik / Ошибка', show_alert: true });
      return;
    }

    const user = await getUser(query.from.id);
    const lang = user?.language === 'ru' ? 'ru' : 'uz';
    const fallbackText = accepted
      ? lang === 'ru'
        ? '<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> <b>Заявка принята!</b> Теперь вы друзья.'
        : `<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> <b>So'rov qabul qilindi!</b> Endi siz do'stsiz.`
      : lang === 'ru'
        ? '<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> <b>Заявка отклонена.</b>'
        : `<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> <b>So'rov rad etildi.</b>`;

    if (query.message) {
      try {
        await api.editMessageText({
          chat_id: query.message.chat.id,
          message_id: query.message.message_id,
          rich_message: { html: renderFriendDecisionRichHtml(lang, accepted) },
        });
      } catch {
        await api.editMessageText({
          chat_id: query.message.chat.id,
          message_id: query.message.message_id,
          text: fallbackText,
          parse_mode: 'HTML',
        });
      }
    }

    await api.answerCallbackQuery({ callback_query_id: query.id });
    return;
  }

  if (data !== 'lang:uz' && data !== 'lang:ru') {
    await api.answerCallbackQuery({ callback_query_id: query.id });
    return;
  }

  const newLang = data.split(':')[1];
  await updateLanguage(query.from.id, newLang);

  const confirmText =
    newLang === 'ru'
      ? '<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Язык изменён на <b>Русский</b>.'
      : `<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Til <b>O'zbekcha</b>ga o'zgartirildi.`;

  if (query.message) {
    try {
      await api.editMessageText({
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        rich_message: { html: renderLangConfirmRichHtml(newLang) },
      });
    } catch {
      await api.editMessageText({
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        text: confirmText,
        parse_mode: 'HTML',
      });
    }
  }

  await api.answerCallbackQuery({ callback_query_id: query.id });
}
