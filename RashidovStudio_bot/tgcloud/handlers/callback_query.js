import { api } from 'sdk';
import {
  callStudentBot,
  extractReturnedFileId,
  sendStudentMediaByFileId,
  sendStudentMediaBytes,
} from '../lib/student_api.js';
import {
  clearBotState,
  getAdminContext,
  getBotState,
  getUser,
  incrementBalance,
  logTransaction,
  setBotState,
} from '../lib/supabase.js';
import { EMOJI, renderDirectMsgPromptRich, sendRichWithFallback } from '../lib/widgets.js';

export default async function (query) {
  const data = query.data || '';
  const userId = query.from.id;

  if (data === 'tg_gift:cancel') {
    await clearBotState(userId);
    await api.answerCallbackQuery({ callback_query_id: query.id, text: 'Отменено' });
    if (query.message) {
      try {
        await api.editMessageText({
          chat_id: query.message.chat.id,
          message_id: query.message.message_id,
          text: `${EMOJI.CROSS} Отправка подарка отменена.`,
          parse_mode: 'HTML',
        });
      } catch {
        await sendRichWithFallback({
          chatId: query.message.chat.id,
          richHtml: `<p>${EMOJI.CROSS} Отправка подарка отменена.</p>`,
          fallbackText: `${EMOJI.CROSS} Отправка подарка отменена.`,
        });
      }
    }
    return;
  }

  if (data === 'tg_gift:skip_comment') {
    const st = await getBotState(userId);
    const targetId = Number(st?.data?.target_id);
    const giftId = String(st?.data?.gift_id || '');
    if (!st || st.state !== 'waiting_gift_comment' || !targetId || !giftId) {
      await api.answerCallbackQuery({
        callback_query_id: query.id,
        text: 'Сессия подарка не найдена.',
        show_alert: true,
      });
      return;
    }

    await setBotState(userId, 'waiting_gift_confirm', {
      target_id: targetId,
      gift_id: giftId,
      comment: '',
      comment_entities: [],
    });
    await api.answerCallbackQuery({ callback_query_id: query.id, text: 'Без комментария' });
    if (query.message) {
      await api.editMessageText({
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        text:
          `${EMOJI.PARTY} <b>Подтверждение Telegram-подарка</b>\n\n` +
          `👤 <b>Получатель (ID):</b> <code>${targetId}</code>\n` +
          `🎁 <b>ID подарка:</b> <code>${String(giftId).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code>\n` +
          `🤖 <b>От имени:</b> бот учеников\n` +
          `🔒 <i>Без возможности продажи/конвертации.</i>\n` +
          `💬 <b>Комментарий:</b> Без комментария`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '✅ Отправить подарок', callback_data: 'tg_gift:confirm' }],
            [{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }],
          ],
        },
      });
    }
    return;
  }

  if (data === 'tg_gift:confirm') {
    const ctx = await getAdminContext(userId);
    if (!ctx || (!ctx.isSuperadmin && !ctx.canGift)) {
      await api.answerCallbackQuery({
        callback_query_id: query.id,
        text: '⛔ Нет права can_gift',
        show_alert: true,
      });
      return;
    }

    const st = await getBotState(userId);
    if (!st || st.state !== 'waiting_gift_confirm') {
      await api.answerCallbackQuery({
        callback_query_id: query.id,
        text: 'Сессия подарка не найдена.',
        show_alert: true,
      });
      return;
    }

    const payloadData = st.data || {};
    const targetId = Number(payloadData.target_id);
    const giftId = String(payloadData.gift_id || '');
    const comment = String(payloadData.comment || '');
    const commentEntities = Array.isArray(payloadData.comment_entities)
      ? payloadData.comment_entities
      : [];
    await clearBotState(userId);

    await api.answerCallbackQuery({ callback_query_id: query.id, text: 'Отправляем подарок...' });
    try {
      const payload = {
        user_id: targetId,
        gift_id: giftId,
        pay_for_upgrade: false,
      };
      if (comment) {
        payload.text = comment;
        if (commentEntities.length > 0) {
          payload.text_entities = commentEntities;
        }
      }

      // Always send from the student bot only
      await callStudentBot('sendGift', payload);

      if (query.message) {
        await api.editMessageText({
          chat_id: query.message.chat.id,
          message_id: query.message.message_id,
          text:
            `${EMOJI.CHECK} <b>Telegram-подарок отправлен от бота учеников!</b>\n` +
            `👤 Получатель: <code>${targetId}</code>\n` +
            `🎁 ID подарка: <code>${giftId.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code>\n` +
            `🔒 <i>Без возможности продажи/конвертации.</i>`,
          parse_mode: 'HTML',
        });
      }
    } catch (err) {
      const errMsg = err?.message || 'Ошибка Telegram API';
      if (query.message) {
        await api.editMessageText({
          chat_id: query.message.chat.id,
          message_id: query.message.message_id,
          text:
            `${EMOJI.CROSS} <b>Не удалось отправить подарок</b>\n` +
            `<code>${String(errMsg).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code>`,
          parse_mode: 'HTML',
        });
      }
    }
    return;
  }

  if (data === 'direct_msg:cancel') {
    await clearBotState(userId);
    await api.answerCallbackQuery({ callback_query_id: query.id, text: 'Отменено' });
    if (query.message) {
      try {
        await api.editMessageText({
          chat_id: query.message.chat.id,
          message_id: query.message.message_id,
          text: `${EMOJI.CROSS} Отправка сообщения отменена.`,
          parse_mode: 'HTML',
        });
      } catch {
        await sendRichWithFallback({
          chatId: query.message.chat.id,
          richHtml: `<p>${EMOJI.CROSS} Отправка сообщения отменена.</p>`,
          fallbackText: `${EMOJI.CROSS} Отправка сообщения отменена.`,
        });
      }
    }
    return;
  }

  if (data.startsWith('quick_msg:')) {
    const targetId = Number(data.split(':')[1]);
    const ctx = await getAdminContext(userId);
    if (!ctx) {
      await api.answerCallbackQuery({ callback_query_id: query.id, text: '⛔ Доступ запрещён', show_alert: true });
      return;
    }
    if (!Number.isInteger(targetId) || targetId <= 0) {
      await api.answerCallbackQuery({ callback_query_id: query.id, text: 'Неверный ID ученика', show_alert: true });
      return;
    }
    await setBotState(userId, 'waiting_direct_msg', { target_id: targetId });
    await api.answerCallbackQuery({ callback_query_id: query.id });
    if (query.message) {
      await sendRichWithFallback({
        chatId: query.message.chat.id,
        richHtml: renderDirectMsgPromptRich(targetId),
        fallbackText: `${EMOJI.PLANE} Отправьте сообщение для ученика <code>${targetId}</code>:`,
        fallbackReplyMarkup: {
          inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'direct_msg:cancel' }]],
        },
      });
    }
    return;
  }

  if (data.startsWith('quick_gift:')) {
    const [, uidStr, amountStr] = data.split(':');
    const targetId = Number(uidStr);
    const amount = Number(amountStr);
    const ctx = await getAdminContext(userId);
    if (!ctx || (!ctx.isSuperadmin && !ctx.canGift)) {
      await api.answerCallbackQuery({
        callback_query_id: query.id,
        text: '⛔ Нет права can_gift',
        show_alert: true,
      });
      return;
    }
    const targetUser = await getUser(targetId);
    if (!targetUser || !amount || amount <= 0) {
      await api.answerCallbackQuery({
        callback_query_id: query.id,
        text: 'Пользователь не найден',
        show_alert: true,
      });
      return;
    }

    const newBalance = await incrementBalance(targetId, amount);
    await logTransaction({
      userId: targetId,
      amount,
      type: 'manual_gift',
      description: `Quick gift by admin ${userId}`,
    });

    const brainEmoji = EMOJI.BRAIN;
    await api.answerCallbackQuery({
      callback_query_id: query.id,
      text: `✅ +${amount} 🧠 (Баланс: ${newBalance})`,
      show_alert: true,
    });

    const targetLang = targetUser.language === 'ru' ? 'ru' : 'uz';
    const pushText =
      targetLang === 'ru'
        ? `${EMOJI.PARTY} Администратор начислил тебе +${amount} ${brainEmoji}! Текущий баланс: ${newBalance} ${brainEmoji}.`
        : `${EMOJI.PARTY} Administrator sizga +${amount} ${brainEmoji} taqdim etdi! Joriy balans: ${newBalance} ${brainEmoji}.`;

    try {
      await callStudentBot('sendMessage', {
        chat_id: targetId,
        text: pushText,
        parse_mode: 'HTML',
      });
    } catch {}
    return;
  }

  if (data === 'broadcast:cancel') {
    const ctx = await getAdminContext(userId);
    if (!ctx) {
      await api.answerCallbackQuery({ callback_query_id: query.id, text: '⛔ Доступ запрещён', show_alert: true });
      return;
    }
    await clearBotState(userId);
    if (query.message) {
      const hasMedia = Boolean(
        query.message.photo ||
          query.message.animation ||
          query.message.video ||
          query.message.video_note ||
          query.message.voice ||
          query.message.audio ||
          query.message.document ||
          query.message.sticker
      );
      if (hasMedia) {
        try {
          await api.editMessageReplyMarkup({
            chat_id: query.message.chat.id,
            message_id: query.message.message_id,
            reply_markup: { inline_keyboard: [] },
          });
        } catch {}
        await sendRichWithFallback({
          chatId: query.message.chat.id,
          richHtml: `<p>${EMOJI.CROSS} Рассылка отменена.</p>`,
          fallbackText: `${EMOJI.CROSS} Рассылка отменена.`,
        });
      } else {
        try {
          await api.editMessageText({
            chat_id: query.message.chat.id,
            message_id: query.message.message_id,
            text: `${EMOJI.CROSS} Рассылка отменена.`,
            parse_mode: 'HTML',
          });
        } catch {
          await sendRichWithFallback({
            chatId: query.message.chat.id,
            richHtml: `<p>${EMOJI.CROSS} Рассылка отменена.</p>`,
            fallbackText: `${EMOJI.CROSS} Рассылка отменена.`,
          });
        }
      }
    }
    await api.answerCallbackQuery({ callback_query_id: query.id });
    return;
  }

  if (data !== 'broadcast:confirm') {
    await api.answerCallbackQuery({ callback_query_id: query.id });
    return;
  }

  const broadcastCtx = await getAdminContext(userId);
  if (!broadcastCtx || (!broadcastCtx.isSuperadmin && !broadcastCtx.canSend)) {
    await api.answerCallbackQuery({
      callback_query_id: query.id,
      text: '⛔ Нет права can_send',
      show_alert: true,
    });
    return;
  }

  const st = await getBotState(userId);
  if (!st || st.state !== 'waiting_broadcast_confirm') {
    await api.answerCallbackQuery({
      callback_query_id: query.id,
      text: 'Черновик не найден.',
      show_alert: true,
    });
    return;
  }

  const payload = st.data || {};
  await clearBotState(userId);

  if (query.message) {
    await api.editMessageReplyMarkup({
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
    });
  }
  await api.answerCallbackQuery({
    callback_query_id: query.id,
    text: 'Рассылка запущена...',
  });

  const recipientIds = (payload.recipient_ids || []).map(Number);
  const kind = payload.kind || (payload.photo_file_id ? 'photo' : 'text');
  const text = payload.text || '';
  const entities = payload.entities || [];
  const fileId = payload.file_id || payload.photo_file_id || null;
  const filename = payload.filename || 'broadcast.jpg';
  const mime = payload.mime || 'image/jpeg';

  let mediaBytes = null;
  if (kind !== 'text' && fileId) {
    mediaBytes = await api.getFileContent(fileId);
  }

  let sent = 0;
  let failed = 0;
  let cachedStudentFileId = null;

  const deliverOne = async (uid) => {
    try {
      if (mediaBytes) {
        if (cachedStudentFileId) {
          await sendStudentMediaByFileId({
            chatId: uid,
            kind,
            fileId: cachedStudentFileId,
            caption: text,
            captionEntities: entities,
          });
        } else {
          const msg = await sendStudentMediaBytes({
            chatId: uid,
            kind,
            bytes: mediaBytes,
            filename,
            mime,
            caption: text,
            captionEntities: entities,
          });
          const returnedId = extractReturnedFileId(kind, msg);
          if (returnedId) {
            cachedStudentFileId = returnedId;
          }
        }
      } else {
        await callStudentBot('sendMessage', {
          chat_id: uid,
          text,
          entities: entities.length ? entities : undefined,
        });
      }
      sent += 1;
    } catch (err) {
      if (err?.errorCode !== 403) {
        console.warn(`Broadcast error for ${uid}:`, err?.message || err);
      }
      failed += 1;
    }
  };

  let startIndex = 0;
  if (mediaBytes && recipientIds.length > 0) {
    while (startIndex < recipientIds.length && !cachedStudentFileId) {
      await deliverOne(recipientIds[startIndex]);
      startIndex += 1;
    }
  }

  const BATCH_SIZE = 20;
  for (let i = startIndex; i < recipientIds.length; i += BATCH_SIZE) {
    const batch = recipientIds.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(deliverOne));
  }

  if (query.message) {
    await sendRichWithFallback({
      chatId: query.message.chat.id,
      richHtml: `<p>${EMOJI.CHECK} <b>Рассылка завершена</b><br/>Доставлено: <b>${sent}</b> | Заблокировали: <b>${failed}</b></p>`,
      fallbackText: `${EMOJI.CHECK} Доставлено: ${sent} | Заблокировали: ${failed}`,
    });
  }
}
