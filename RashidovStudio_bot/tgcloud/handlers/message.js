import { api } from 'sdk';
import { CONFIG } from '../lib/config.js';
import { callStudentBot, extractMediaDraft, sendStudentMediaBytes } from '../lib/student_api.js';
import {
  clearBotState,
  findUsersByQuery,
  getAdminContext,
  getBotState,
  getStudentIdsForBroadcast,
  getUser,
  incrementBalance,
  logTransaction,
  setBotState,
} from '../lib/supabase.js';
import {
  ADMIN_WEBAPP_URL,
  EMOJI,
  escapeHtml,
  renderAccessDeniedRich,
  renderAdminHelpRich,
  renderAdminStartRich,
  renderBroadcastPromptRich,
  renderRefRich,
  renderStudentProfileRich,
  sendRichWithFallback,
} from '../lib/widgets.js';

async function sendStudentProfileCard(chatId, student, ctx) {
  const uid = Number(student.telegram_id);
  let tgChat = null;
  try {
    tgChat = await callStudentBot('getChat', { chat_id: uid });
  } catch {
    tgChat = null;
  }

  const username = (tgChat?.username || (Array.isArray(tgChat?.active_usernames) ? tgChat.active_usernames[0] : '') || '').trim();
  const displayName =
    student.full_name ||
    [tgChat?.first_name, tgChat?.last_name].filter(Boolean).join(' ') ||
    `ID ${uid}`;
  const safeName = escapeHtml(displayName);
  const usernameLine = username ? `🔗 <b>Username:</b> @${escapeHtml(username)}\n` : '';
  const balance = Number(student.balance || 0).toLocaleString('ru-RU');

  const inlineKeyboard = [];
  if (username) {
    inlineKeyboard.push([{ text: `👤 Открыть @${username}`, url: `https://t.me/${username}` }]);
  }
  inlineKeyboard.push([{ text: '✉️ Написать ученику', callback_data: `quick_msg:${uid}` }]);
  if (ctx.isSuperadmin || ctx.canGift) {
    inlineKeyboard.push([
      { text: '🎁 +100 🧠', callback_data: `quick_gift:${uid}:100` },
      { text: '🎁 +500 🧠', callback_data: `quick_gift:${uid}:500` },
    ]);
  }

  await sendRichWithFallback({
    chatId,
    richHtml: renderStudentProfileRich({
      uid,
      displayName,
      username,
      classGroup: student.class_group || 'Abituriyent',
      role: student.role || 'student',
      balanceStr: balance,
      streakDays: student.streak_days || 0,
      lastActive: student.last_active_date || '—',
      canGift: Boolean(ctx.isSuperadmin || ctx.canGift),
    }),
    fallbackText:
      `${EMOJI.SPARKLES} <b>Ученик:</b> ${safeName}\n` +
      usernameLine +
      `🆔 <b>Telegram ID:</b> <code>${uid}</code>\n` +
      (!username ? `🔗 <b>Чат без username:</b> <code>tg://openmessage?user_id=${uid}</code>\n` : '') +
      `🎓 <b>Класс:</b> ${escapeHtml(student.class_group || 'Abituriyent')}\n` +
      `🛡 <b>Роль:</b> <code>${escapeHtml(student.role || 'student')}</code>\n` +
      `${EMOJI.BRAIN} <b>Баланс:</b> ${balance}\n` +
      `🔥 <b>Streak:</b> ${Number(student.streak_days || 0)} дн.\n` +
      `📅 <b>Активность:</b> ${escapeHtml(student.last_active_date || '—')}`,
    fallbackReplyMarkup: { inline_keyboard: inlineKeyboard },
  });
}

async function handleUserLookup(message, ctx, argsText) {
  const query = String(argsText || '').trim().replace(/^@/, '');
  if (!query) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: '❗️ Укажите Telegram ID, @username или имя ученика:\n<code>/user 123456789</code>\n<code>/user Алишер</code>',
      parse_mode: 'HTML',
    });
    return;
  }

  let matches = await findUsersByQuery(query);
  if (!matches.length && !/^\d+$/.test(query)) {
    try {
      const tgChat = await callStudentBot('getChat', { chat_id: `@${query}` });
      if (tgChat?.id) {
        const byId = await getUser(tgChat.id);
        if (byId) matches = [byId];
      }
    } catch {}
  }

  if (!matches.length) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: `❗️ Ученик по запросу <code>${escapeHtml(query)}</code> не найден.`,
      parse_mode: 'HTML',
    });
    return;
  }

  if (matches.length === 1) {
    await sendStudentProfileCard(message.chat.id, matches[0], ctx);
    return;
  }

  const lines = matches.slice(0, 8).map((u) => {
    const uname = escapeHtml(u.full_name || `ID ${u.telegram_id}`);
    return `• <b>${uname}</b> — <code>${u.telegram_id}</code> (🧠 ${Number(u.balance || 0)})`;
  });
  await api.sendMessage({
    chat_id: message.chat.id,
    text:
      `🔎 <b>Найдено учеников: ${matches.length}</b>\n\n` +
      lines.join('\n') +
      `\n\nОтправьте <code>/user ID</code> для подробного профиля.`,
    parse_mode: 'HTML',
  });
}

async function handleHelp(message, ctx) {
  const commandsList = [
    '• <code>/start</code> — Профиль и панель управления',
    '• <code>/user &lt;ID или имя&gt;</code> — Профиль ученика и быстрые действия',
  ];
  if (ctx.isSuperadmin || ctx.canGift) {
    commandsList.push('• <code>/gift [ID]</code> — Отправить Telegram-подарок от бота учеников (с комментарием и прем. эмодзи)');
    commandsList.push('• <code>/coins &lt;ID&gt; &lt;сумма&gt;</code> — Начислить Нейроны ученику');
  }
  if (ctx.isSuperadmin || ctx.canSend) {
    commandsList.push('• <code>/send</code> — Рассылка по ученикам');
  }
  commandsList.push('• <code>/ref</code> — Ссылка для приглашения друга');
  commandsList.push('• <code>/help</code> — Список команд');

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderAdminHelpRich(commandsList.join('<br/>')),
    fallbackText: `${EMOJI.NOTE} <b>Команды Rashidov Studio Bot</b>\n\n${commandsList.join('\n')}`,
    fallbackReplyMarkup: {
      inline_keyboard: [
        [
          {
            text: '⚙️ Панель управления',
            web_app: { url: ADMIN_WEBAPP_URL },
          },
        ],
      ],
    },
  });
}

async function handleRef(message) {
  let botUsername = 'Rashidovschool_bot';
  try {
    const me = await callStudentBot('getMe', {});
    if (me?.username) botUsername = String(me.username).replace(/^@/, '');
  } catch {}

  const friendLink = `https://t.me/${botUsername}?start=friend_${message.from.id}`;
  const shareText = 'Присоединяйся ко мне в Rashidov School! 👇';
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(friendLink)}&text=${encodeURIComponent(shareText)}`;

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderRefRich(friendLink, shareUrl),
    fallbackText:
      `<tg-emoji emoji-id="6033125983572201397">👥</tg-emoji> <b>Пригласить друга</b>\n\n` +
      `<code>${escapeHtml(friendLink)}</code>\n\n` +
      `Отправьте эту ссылку другу — он сможет сразу добавить вас в друзья и присоединиться к <b>Rashidov School</b>.`,
    fallbackReplyMarkup: {
      inline_keyboard: [[{ text: '✈️ Отправить', url: shareUrl }]],
    },
  });
}

async function handleStart(message, ctx, startArg) {
  if (startArg && startArg.startsWith('user_')) {
    const rawId = startArg.slice(5).trim();
    if (/^\d+$/.test(rawId)) {
      const target = await getUser(Number(rawId));
      if (target) {
        await sendStudentProfileCard(message.chat.id, target, ctx);
        return;
      }
    }
  }

  const name = escapeHtml(
    ctx.user.full_name ||
      [message.from.first_name, message.from.last_name].filter(Boolean).join(' ') ||
      'Admin'
  );
  const subjectsStr =
    ctx.subjectNames.map(escapeHtml).join(', ') || 'Не привязан';

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderAdminStartRich(
      ctx.user.full_name ||
        [message.from.first_name, message.from.last_name].filter(Boolean).join(' ') ||
        'Admin',
      ctx.role,
      ctx.subjectNames.join(', ') || 'Не привязан'
    ),
    fallbackText:
      `${EMOJI.WAVE} <b>Имя:</b> ${name}\n` +
      `🛡 <b>Роль:</b> <code>${escapeHtml(ctx.role)}</code>\n` +
      `📚 <b>Предмет:</b> ${subjectsStr}`,
    fallbackReplyMarkup: {
      inline_keyboard: [
        [
          {
            text: '⚙️ Панель управления',
            web_app: { url: ADMIN_WEBAPP_URL },
          },
        ],
      ],
    },
  });
}

async function sendGiftPreview(chatId, adminId, { targetId, giftId, comment, commentEntities }) {
  await setBotState(adminId, 'waiting_gift_confirm', {
    target_id: targetId,
    gift_id: giftId,
    comment: comment || '',
    comment_entities: commentEntities || [],
  });

  const replyMarkup = {
    inline_keyboard: [
      [{ text: '✅ Отправить подарок', callback_data: 'tg_gift:confirm' }],
      [{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }],
    ],
  };

  const commentLine = comment ? comment : 'Без комментария';
  await api.sendMessage({
    chat_id: chatId,
    text:
      `${EMOJI.PARTY} <b>Подтверждение Telegram-подарка</b>\n\n` +
      `👤 <b>Получатель (ID):</b> <code>${targetId}</code>\n` +
      `🎁 <b>ID подарка:</b> <code>${escapeHtml(giftId)}</code>\n` +
      `🤖 <b>От имени:</b> бот учеников\n` +
      `🔒 <i>Без возможности продажи/конвертации.</i>\n` +
      `💬 <b>Комментарий:</b> ${escapeHtml(commentLine)}`,
    parse_mode: 'HTML',
    reply_markup: replyMarkup,
  });

  if (comment && commentEntities?.length) {
    await api.sendMessage({
      chat_id: chatId,
      text: comment,
      entities: commentEntities,
    });
  }
}

async function handleGift(message, ctx, argsText) {
  if (!ctx.isSuperadmin && !ctx.canGift) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: `${EMOJI.CROSS} У вас нет права <code>can_gift</code>.`,
      parse_mode: 'HTML',
    });
    return;
  }

  const rawArg = String(argsText || '').trim().split(/\s+/)[0] || '';
  const cancelMarkup = {
    inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }]],
  };

  if (rawArg && /^\d+$/.test(rawArg)) {
    const targetId = Number(rawArg);
    await setBotState(message.from.id, 'waiting_gift_id', { target_id: targetId });
    await api.sendMessage({
      chat_id: message.chat.id,
      text:
        `${EMOJI.PARTY} <b>Отправка Telegram-подарка (от бота учеников)</b>\n\n` +
        `👤 Получатель: <code>${targetId}</code>\n` +
        `Введите <b>ID Telegram-подарка</b> (например, <code>5378291</code>):`,
      parse_mode: 'HTML',
      reply_markup: cancelMarkup,
    });
    return;
  }

  await setBotState(message.from.id, 'waiting_gift_target', {});
  await api.sendMessage({
    chat_id: message.chat.id,
    text:
      `${EMOJI.PARTY} <b>Отправка Telegram-подарка (от бота учеников)</b>\n\n` +
      `Введите <b>Telegram ID</b> получателя:`,
    parse_mode: 'HTML',
    reply_markup: cancelMarkup,
  });
}

async function handleCoins(message, ctx, argsText) {
  if (!ctx.isSuperadmin && !ctx.canGift) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: `${EMOJI.CROSS} У вас нет права <code>can_gift</code>.`,
      parse_mode: 'HTML',
    });
    return;
  }

  const parts = argsText.split(/\s+/).filter(Boolean);
  if (parts.length !== 2 || !/^-?\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: '❗️ Используйте: <code>/coins 123456789 500</code>',
      parse_mode: 'HTML',
    });
    return;
  }

  const targetUserId = Number(parts[0]);
  const amount = Number(parts[1]);
  if (amount <= 0) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: '❗️ Сумма должна быть больше 0: <code>/coins 123456789 500</code>',
      parse_mode: 'HTML',
    });
    return;
  }

  const targetUser = await getUser(targetUserId);
  if (!targetUser) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: `❗️ Пользователь <code>${targetUserId}</code> не найден.`,
      parse_mode: 'HTML',
    });
    return;
  }

  const newBalance = await incrementBalance(targetUserId, amount);
  await logTransaction({
    userId: targetUserId,
    amount,
    type: 'manual_gift',
    description: `Manual gift by admin ${message.from.id}`,
  });

  const brainEmoji = EMOJI.BRAIN;

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: `<p>${EMOJI.CHECK} Начислено <b>+${amount}</b> ${brainEmoji} пользователю <code>${targetUserId}</code>. Новый баланс: <b>${newBalance}</b> ${brainEmoji}.</p>`,
    fallbackText: `${EMOJI.CHECK} Начислено +${amount} ${brainEmoji} пользователю ${targetUserId}. Новый баланс: ${newBalance} ${brainEmoji}.`,
  });

  const targetLang = targetUser.language === 'ru' ? 'ru' : 'uz';
  const pushText =
    targetLang === 'ru'
      ? `${EMOJI.PARTY} Администратор начислил тебе +${amount} ${brainEmoji}! Текущий баланс: ${newBalance} ${brainEmoji}.`
      : `${EMOJI.PARTY} Administrator sizga +${amount} ${brainEmoji} taqdim etdi! Joriy balans: ${newBalance} ${brainEmoji}.`;

  try {
    await callStudentBot('sendMessage', {
      chat_id: targetUserId,
      text: pushText,
      parse_mode: 'HTML',
    });
  } catch (err) {
    console.warn('Cross-delivery gift push failed:', err?.message || err);
  }
}

async function handleSendInit(message, ctx) {
  if (!ctx.isSuperadmin && !ctx.canSend) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: '⛔ У вас нет права <code>can_send</code>.',
      parse_mode: 'HTML',
    });
    return;
  }

  try {
    await setBotState(message.from.id, 'waiting_broadcast_content', {
      subject_ids: ctx.subjectIds,
    });
  } catch (err) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text:
        `${EMOJI.CROSS} Не удалось запустить рассылку (ошибка сохранения состояния в БД).\n` +
        `<code>${escapeHtml(err?.message || 'Supabase RLS / permission error')}</code>`,
      parse_mode: 'HTML',
    });
    return;
  }

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderBroadcastPromptRich(),
    fallbackText: `${EMOJI.PLANE} Пришлите текст или фото с подписью для рассылки:`,
    fallbackReplyMarkup: {
      inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'broadcast:cancel' }]],
    },
  });
}

async function handleBroadcastDraft(message, botState) {
  const draft = extractMediaDraft(message);
  if (!draft) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: `${EMOJI.CROSS} Поддерживаются: текст, премиум-эмодзи, фото, GIF, видео, кружочек, голосовое, аудио, стикер и файлы.`,
      parse_mode: 'HTML',
    });
    return;
  }

  const subjectIds = botState?.data?.subject_ids ?? null;
  const recipientIds = await getStudentIdsForBroadcast(subjectIds);
  const count = recipientIds.length;

  await setBotState(message.from.id, 'waiting_broadcast_confirm', {
    kind: draft.kind,
    text: draft.text,
    entities: draft.entities,
    file_id: draft.file_id,
    filename: draft.filename,
    mime: draft.mime,
    recipient_ids: recipientIds,
  });

  const replyMarkup = {
    inline_keyboard: [
      [{ text: `✅ Отправить (${count})`, callback_data: 'broadcast:confirm' }],
      [{ text: '❌ Отмена', callback_data: 'broadcast:cancel' }],
    ],
  };

  const ent = draft.entities?.length ? draft.entities : undefined;
  if (draft.kind === 'photo') {
    await api.sendPhoto({
      chat_id: message.chat.id,
      photo: draft.file_id,
      caption: draft.text || undefined,
      caption_entities: ent,
      reply_markup: replyMarkup,
    });
  } else if (draft.kind === 'animation') {
    await api.sendAnimation({
      chat_id: message.chat.id,
      animation: draft.file_id,
      caption: draft.text || undefined,
      caption_entities: ent,
      reply_markup: replyMarkup,
    });
  } else if (draft.kind === 'video') {
    await api.sendVideo({
      chat_id: message.chat.id,
      video: draft.file_id,
      caption: draft.text || undefined,
      caption_entities: ent,
      reply_markup: replyMarkup,
    });
  } else if (draft.kind === 'video_note') {
    await api.sendVideoNote({
      chat_id: message.chat.id,
      video_note: draft.file_id,
      reply_markup: replyMarkup,
    });
  } else if (draft.kind === 'voice') {
    await api.sendVoice({
      chat_id: message.chat.id,
      voice: draft.file_id,
      caption: draft.text || undefined,
      caption_entities: ent,
      reply_markup: replyMarkup,
    });
  } else if (draft.kind === 'audio') {
    await api.sendAudio({
      chat_id: message.chat.id,
      audio: draft.file_id,
      caption: draft.text || undefined,
      caption_entities: ent,
      reply_markup: replyMarkup,
    });
  } else if (draft.kind === 'document') {
    await api.sendDocument({
      chat_id: message.chat.id,
      document: draft.file_id,
      caption: draft.text || undefined,
      caption_entities: ent,
      reply_markup: replyMarkup,
    });
  } else if (draft.kind === 'sticker') {
    await api.sendSticker({
      chat_id: message.chat.id,
      sticker: draft.file_id,
      reply_markup: replyMarkup,
    });
  } else {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: draft.text,
      entities: ent,
      reply_markup: replyMarkup,
    });
  }
}

export default async function (message) {
  const tgUser = message.from;
  if (!tgUser) return;

  const ctx = await getAdminContext(tgUser.id);
  if (!ctx) {
    await sendRichWithFallback({
      chatId: message.chat.id,
      richHtml: renderAccessDeniedRich(),
      fallbackText: `${EMOJI.CROSS} Доступ запрещён.`,
    });
    return;
  }

  const text = (message.text || '').trim();
  if (text.startsWith('/')) {
    const [rawCmd, ...rest] = text.split(/\s+/);
    const cmd = rawCmd.split('@')[0].toLowerCase();
    const arg = rest.join(' ').trim();

    if (cmd === '/start') {
      await handleStart(message, ctx, arg);
    } else if (cmd === '/user' || cmd === '/profile') {
      await handleUserLookup(message, ctx, arg);
    } else if (cmd === '/gift') {
      await handleGift(message, ctx, arg);
    } else if (cmd === '/coins') {
      await handleCoins(message, ctx, arg);
    } else if (cmd === '/send') {
      await handleSendInit(message, ctx);
    } else if (cmd === '/ref') {
      await handleRef(message);
    } else if (cmd === '/help') {
      await handleHelp(message, ctx);
    } else {
      await handleHelp(message, ctx);
    }
    return;
  }

  const botState = await getBotState(tgUser.id);
  if (botState?.state === 'waiting_gift_target') {
    const rawId = (message.text || '').trim();
    if (!/^\d+$/.test(rawId) || Number(rawId) <= 0) {
      await api.sendMessage({
        chat_id: message.chat.id,
        text: `${EMOJI.CROSS} ID должен состоять только из цифр. Введите <b>Telegram ID</b> получателя:`,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }]] },
      });
      return;
    }
    const targetId = Number(rawId);
    await setBotState(tgUser.id, 'waiting_gift_id', { target_id: targetId });
    await api.sendMessage({
      chat_id: message.chat.id,
      text:
        `${EMOJI.CHECK} Получатель: <code>${targetId}</code>\n\n` +
        `Введите <b>ID Telegram-подарка</b> (например, <code>5378291</code>):`,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }]] },
    });
    return;
  }

  if (botState?.state === 'waiting_gift_id') {
    const giftId = (message.text || '').trim();
    const targetId = Number(botState?.data?.target_id);
    if (!giftId || !targetId) {
      await api.sendMessage({
        chat_id: message.chat.id,
        text: `${EMOJI.CROSS} Введите корректный <b>ID Telegram-подарка</b>:`,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }]] },
      });
      return;
    }
    await setBotState(tgUser.id, 'waiting_gift_comment', {
      target_id: targetId,
      gift_id: giftId,
    });
    await api.sendMessage({
      chat_id: message.chat.id,
      text:
        `💬 Введите <b>комментарий</b> к подарку (до 128 символов, поддерживаются <b>премиум-эмодзи</b> и форматирование)\n` +
        `или нажмите «Пропустить» / отправьте <code>-</code>:`,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ text: '⏭ Пропустить комментарий', callback_data: 'tg_gift:skip_comment' }],
          [{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }],
        ],
      },
    });
    return;
  }

  if (botState?.state === 'waiting_gift_comment') {
    const targetId = Number(botState?.data?.target_id);
    const giftId = String(botState?.data?.gift_id || '');
    const rawText = message.text ?? '';
    if (!targetId || !giftId) {
      await clearBotState(tgUser.id);
      await api.sendMessage({
        chat_id: message.chat.id,
        text: `${EMOJI.CROSS} Сессия подарка устарела. Начните заново через <code>/gift</code>.`,
        parse_mode: 'HTML',
      });
      return;
    }
    const isSkip = rawText.trim() === '-';
    const comment = isSkip ? '' : rawText;
    const commentEntities = isSkip ? [] : (message.entities ?? []);
    if (comment.length > 128) {
      await api.sendMessage({
        chat_id: message.chat.id,
        text: `${EMOJI.CROSS} Комментарий слишком длинный (${comment.length}/128 символов). Отправьте короче:`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '⏭ Пропустить комментарий', callback_data: 'tg_gift:skip_comment' }],
            [{ text: '❌ Отмена', callback_data: 'tg_gift:cancel' }],
          ],
        },
      });
      return;
    }
    await sendGiftPreview(message.chat.id, tgUser.id, {
      targetId,
      giftId,
      comment,
      commentEntities,
    });
    return;
  }

  if (botState?.state === 'waiting_broadcast_content') {
    await handleBroadcastDraft(message, botState);
  } else if (botState?.state === 'waiting_direct_msg') {
    const targetId = Number(botState?.data?.target_id);
    const draft = extractMediaDraft(message);
    if (!targetId || !draft) {
      await api.sendMessage({
        chat_id: message.chat.id,
        text: `${EMOJI.CROSS} Отправьте текст, премиум-эмодзи, фото, GIF, видео, кружочек, голосовое, аудио, стикер или файл.`,
        parse_mode: 'HTML',
      });
      return;
    }
    await clearBotState(tgUser.id);
    try {
      if (draft.kind === 'text') {
        await callStudentBot('sendMessage', {
          chat_id: targetId,
          text: draft.text,
          entities: draft.entities?.length ? draft.entities : undefined,
        });
      } else {
        const bytes = await api.getFileContent(draft.file_id);
        await sendStudentMediaBytes({
          chatId: targetId,
          kind: draft.kind,
          bytes,
          filename: draft.filename,
          mime: draft.mime,
          caption: draft.text,
          captionEntities: draft.entities,
        });
      }
      await sendRichWithFallback({
        chatId: message.chat.id,
        richHtml: `<p>${EMOJI.CHECK} Сообщение отправлено ученику <code>${targetId}</code>.</p>`,
        fallbackText: `${EMOJI.CHECK} Сообщение отправлено ученику <code>${targetId}</code>.`,
      });
    } catch (err) {
      await sendRichWithFallback({
        chatId: message.chat.id,
        richHtml: `<p>${EMOJI.CROSS} Не удалось отправить: ${escapeHtml(err?.message || 'Ошибка Telegram')}</p>`,
        fallbackText: `${EMOJI.CROSS} Не удалось отправить: ${escapeHtml(err?.message || 'Ошибка Telegram')}`,
      });
    }
  }
}
