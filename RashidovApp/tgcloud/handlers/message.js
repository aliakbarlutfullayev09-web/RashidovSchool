import { api } from 'sdk';
import { CONFIG } from '../lib/config.js';
import {
  completeStarsPayment,
  createPendingReferral,
  createUser,
  getLesson,
  getUser,
  refundStarsPayment,
  saveFriendshipMessageRef,
  sendFriendRequest,
} from '../lib/supabase.js';
import {
  escapeHtml,
  renderFriendRequestRichHtml,
  renderFriendSentRichHtml,
  renderLangRichHtml,
  renderRefRichHtml,
  renderStartRichHtml,
  renderSupportRichHtml,
  sendRichWithFallback,
} from '../lib/widgets.js';

function normLang(lang) {
  return lang === 'ru' ? 'ru' : 'uz';
}

function parseRefId(arg, selfId) {
  if (!arg || !arg.startsWith('ref_')) return null;
  const raw = arg.slice(4).trim();
  if (!/^\d+$/.test(raw)) return null;
  const refId = Number(raw);
  return refId !== selfId ? refId : null;
}

function parseFriendId(arg, selfId) {
  if (!arg || !arg.startsWith('friend_')) return null;
  const raw = arg.slice(7).trim();
  if (!/^\d+$/.test(raw)) return null;
  const friendId = Number(raw);
  return friendId !== selfId ? friendId : null;
}

async function handleStart(message, startArg) {
  const tgUser = message.from;
  if (!tgUser) return;

  const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || 'Student';
  let user = await getUser(tgUser.id);

  if (!user) {
    const refId = parseRefId(startArg, tgUser.id);
    const refUser = refId ? await getUser(refId) : null;
    const actualRef = refUser ? refId : null;

    user = await createUser({
      telegramId: tgUser.id,
      fullName,
      referredBy: actualRef,
      language: 'uz',
    });

    if (refUser && actualRef) {
      // Реферал фиксируется как pending; бонус начисляется при первой оплате Stars в complete_stars_payment.
      await createPendingReferral(actualRef, tgUser.id);
    }
  }

  if (startArg && startArg.startsWith('video_')) {
    const lessonId = Number(startArg.slice(6).trim());
    if (lessonId) {
      const lesson = await getLesson(lessonId);
      if (lesson && lesson.video_url) {
        try {
          await api.sendVideo({
            chat_id: message.chat.id,
            video: lesson.video_url,
            caption: lesson.title || 'Video dars',
            supports_streaming: true,
            protect_content: true,
          });
        } catch (err) {
          console.warn('Protected sendVideo failed:', err?.message || err);
        }
        return;
      }
    }
  }

  if (startArg && startArg.startsWith('friend_')) {
    const lang = normLang(user.language);
    const name = user.full_name || fullName;
    const rawFriendId = startArg.slice(7).trim();
    if (!/^\d+$/.test(rawFriendId)) {
      await api.sendMessage({
        chat_id: message.chat.id,
        text: lang === 'ru'
          ? '<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> Неверная ссылка приглашения.'
          : '<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> Taklif havolasi noto\'g\'ri.',
        parse_mode: 'HTML',
      });
      return;
    }

    const friendId = Number(rawFriendId);
    if (friendId === tgUser.id) {
      await api.sendMessage({
        chat_id: message.chat.id,
        text: lang === 'ru'
          ? '<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> Нельзя добавить себя в друзья.'
          : '<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> O\'zingizni do\'st sifatida qo\'sha olmaysiz.',
        parse_mode: 'HTML',
      });
      return;
    }

    try {
      const res = await sendFriendRequest(tgUser.id, friendId);
      if (!res?.ok) {
        await api.sendMessage({
          chat_id: message.chat.id,
          text: `<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> ${escapeHtml(String(res?.error || 'Error'))}`,
          parse_mode: 'HTML',
        });
        return;
      }

      const targetUser = await getUser(friendId);
      const targetName = targetUser?.full_name || String(friendId);
      const targetUsername = targetUser?.username || null;
      const targetLink = targetUsername
        ? `<a href="https://t.me/${escapeHtml(String(targetUsername).replace(/^@/, ''))}">${escapeHtml(targetName)}</a>`
        : `<a href="tg://user?id=${encodeURIComponent(String(friendId))}">${escapeHtml(targetName)}</a>`;
      const isAccepted = res.status === 'accepted';
      const sentFallback = isAccepted
        ? lang === 'ru'
          ? `<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Вы и ${targetLink} теперь друзья!`
          : `<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Siz va ${targetLink} endi do'stsiz!`
        : lang === 'ru'
          ? `<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> Запрос в друзья отправлен пользователю ${targetLink}.`
          : `<tg-emoji emoji-id="5427009714745517609">✅</tg-emoji> ${targetLink}ga do'stlik so'rovi yuborildi.`;

      await sendRichWithFallback({
        chatId: message.chat.id,
        richHtml: renderFriendSentRichHtml(targetName, lang, isAccepted, targetUsername, friendId),
        fallbackText: sentFallback,
      });

      if (res.status === 'pending_sent' && !res.already_pending && targetUser && res.friendship_id) {
        const tLang = normLang(targetUser.language);
        const fid = res.friendship_id;
        const cleanSenderUser = tgUser.username ? String(tgUser.username).replace(/^@/, '') : '';
        const senderLink = cleanSenderUser
          ? `<a href="https://t.me/${escapeHtml(cleanSenderUser)}">${escapeHtml(name)}</a>`
          : `<a href="tg://user?id=${encodeURIComponent(String(tgUser.id))}">${escapeHtml(name)}</a>`;
        const reqFallback =
          tLang === 'ru'
            ? `<tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> <b>Новая заявка в друзья!</b>\n${senderLink} хочет добавить вас в друзья.`
            : `<tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> <b>Yangi do'stlik so'rovi!</b>\n${senderLink} sizni do'stlar ro'yxatiga qo'shmoqchi.`;
        const reqMarkup = {
          inline_keyboard: [[
            {
              text: tLang === 'ru' ? 'Принять' : 'Qabul qilish',
              icon_custom_emoji_id: '5427009714745517609',
              callback_data: `friend_accept:${fid}`,
              style: 'primary',
            },
            {
              text: tLang === 'ru' ? 'Отклонить' : 'Rad etish',
              icon_custom_emoji_id: '5465665476971471368',
              callback_data: `friend_decline:${fid}`,
            },
          ]],
        };

        try {
          const sentMsg = await sendRichWithFallback({
            chatId: friendId,
            richHtml: renderFriendRequestRichHtml(name, tgUser.username, fid, tLang, tgUser.id),
            fallbackText: reqFallback,
            fallbackReplyMarkup: reqMarkup,
          });
          const msgId = sentMsg?.message_id ?? sentMsg?.result?.message_id;
          if (msgId) {
            await saveFriendshipMessageRef(fid, friendId, msgId);
          }
        } catch (notifyErr) {
          console.warn('Friend request notify failed:', notifyErr?.message || notifyErr);
        }
      }
      return;
    } catch (err) {
      console.warn('Friend invite on /start failed:', err?.message || err);
      await api.sendMessage({
        chat_id: message.chat.id,
        text: `<tg-emoji emoji-id="5465665476971471368">❌</tg-emoji> ${escapeHtml(String(err?.message || 'Error'))}`,
        parse_mode: 'HTML',
      });
      return;
    }
  }

  const lang = normLang(user.language);
  const name = user.full_name || fullName;
  const balance = Number(user.balance || 0);
  const btnText = lang === 'ru' ? 'Открыть платформу' : 'Platformani ochish';

  const fallbackReplyMarkup = {
    inline_keyboard: [
      [
        {
          text: btnText,
          icon_custom_emoji_id: '5890925363067886150',
          web_app: { url: CONFIG.STUDENT_WEBAPP_URL },
          style: 'primary',
        },
      ],
    ],
  };

  const safeName = escapeHtml(name);
  const fallbackText =
    lang === 'ru'
      ? `<tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> <b>Привет, ${safeName}!</b>`
      : `<tg-emoji emoji-id="5247133031235329609">👋</tg-emoji> <b>Salom, ${safeName}!</b>`;

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderStartRichHtml(name, balance, lang),
    fallbackText,
    fallbackReplyMarkup,
  });
}

async function handleLang(message) {
  const tgUser = message.from;
  if (!tgUser) return;
  const user = await getUser(tgUser.id);
  const lang = normLang(user?.language);

  const fallbackText =
    lang === 'ru'
      ? '<tg-emoji emoji-id="5409014875517104495">📝</tg-emoji> Выберите язык интерфейса:'
      : '<tg-emoji emoji-id="5409014875517104495">📝</tg-emoji> Interfeys tilini tanlang:';

  const fallbackReplyMarkup = {
    inline_keyboard: [
      [
        { text: "🇺🇿 O'zbekcha", callback_data: 'lang:uz' },
        { text: '🇷🇺 Русский', callback_data: 'lang:ru' },
      ],
    ],
  };

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderLangRichHtml(lang),
    fallbackText,
    fallbackReplyMarkup,
  });
}

async function handleSupport(message) {
  const tgUser = message.from;
  if (!tgUser) return;
  const user = await getUser(tgUser.id);
  const lang = normLang(user?.language);
  const supportUrl = `https://t.me/${CONFIG.SUPPORT_USERNAME}`;

  const fallbackText =
    lang === 'ru'
      ? `<tg-emoji emoji-id="5409194306365829029">✈️</tg-emoji> <b>Поддержка</b>\n\nЕсли вы обнаружили техническую ошибку в работе платформы или у вас есть вопросы, пожалуйста, свяжитесь с нами.`
      : `<tg-emoji emoji-id="5409194306365829029">✈️</tg-emoji> <b>Qo'llab quvvatlash</b>\n\nAgar platforma ishlashida texnik xatolik aniqlagan bo'lsangiz yoki savollaringiz mavjud bo'lsa, iltimos, biz bilan bog'laning.`;

  const btnText = lang === 'ru' ? 'Связаться' : "Bog'lanish";

  const fallbackReplyMarkup = {
    inline_keyboard: [
      [
        {
          text: btnText,
          icon_custom_emoji_id: '5408955961450705923',
          url: supportUrl,
          style: 'primary',
        },
      ],
    ],
  };

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderSupportRichHtml(lang),
    fallbackText,
    fallbackReplyMarkup,
  });
}

async function handleSuccessfulPayment(message) {
  const tgUser = message.from;
  const sp = message.successful_payment;
  if (!tgUser || !sp) return;

  let result;
  try {
    result = await completeStarsPayment({
      merchantTransId: sp.invoice_payload,
      userId: tgUser.id,
      totalStars: sp.total_amount,
      telegramChargeId: sp.telegram_payment_charge_id,
    });
  } catch {
    console.warn('stars_complete failed', { orderId: sp.invoice_payload });
    return;
  }

  if (result?.already_paid) {
    return;
  }

  const amount = Number(result?.xp_credited || 0);
  const newBalance = Number(result?.new_balance || 0);
  const user = await getUser(tgUser.id);
  const lang = normLang(user?.language);
  const partyEmoji = '<tg-emoji emoji-id="5436040291507247633">🎉</tg-emoji>';
  const brainEmoji = '<tg-emoji emoji-id="5237799019329105246">🧠</tg-emoji>';
  const text =
    lang === 'ru'
      ? `${partyEmoji} Баланс пополнен на +${amount} ${brainEmoji}! Текущий баланс: ${newBalance} ${brainEmoji}.`
      : `${partyEmoji} Balansingiz +${amount} ${brainEmoji} ga to'ldirildi! Joriy balans: ${newBalance} ${brainEmoji}.`;

  await api.sendMessage({
    chat_id: message.chat.id,
    text,
    parse_mode: 'HTML',
  });
}

async function handleRef(message) {
  const tgUser = message.from;
  if (!tgUser) return;
  const user = await getUser(tgUser.id);
  const lang = normLang(user?.language);

  let botUsername = CONFIG.BOT_USERNAME || 'RashidovSchool_bot';
  try {
    const me = await api.getMe();
    if (me?.username) botUsername = String(me.username).replace(/^@/, '');
  } catch {}

  const friendLink = `https://t.me/${botUsername}?start=friend_${tgUser.id}`;
  const shareText =
    lang === 'ru'
      ? 'Присоединяйся ко мне в Rashidov School! 👇'
      : "Rashidov Schoolga men bilan qo'shiling! 👇";
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(friendLink)}&text=${encodeURIComponent(shareText)}`;

  const fallbackText =
    lang === 'ru'
      ? `<tg-emoji emoji-id="6033125983572201397">👥</tg-emoji> <b>Пригласить друга</b>\n\n<code>${escapeHtml(friendLink)}</code>\n\nОтправьте эту ссылку другу — он сможет сразу добавить вас в друзья и присоединиться к <b>Rashidov School</b>.`
      : `<tg-emoji emoji-id="6033125983572201397">👥</tg-emoji> <b>Do'stni taklif qilish</b>\n\n<code>${escapeHtml(friendLink)}</code>\n\nUshbu havolani do'stingizga yuboring — u sizni darhol do'stlar ro'yxatiga qo'shib, <b>Rashidov School</b>ga qo'shiladi.`;

  const btnText = lang === 'ru' ? '✈️ Отправить' : '✈️ Yuborish';

  await sendRichWithFallback({
    chatId: message.chat.id,
    richHtml: renderRefRichHtml(friendLink, shareUrl, lang),
    fallbackText,
    fallbackReplyMarkup: {
      inline_keyboard: [[{ text: btnText, url: shareUrl }]],
    },
  });
}

async function handleRefundedPayment(message) {
  const tgUser = message.from;
  const rp = message.refunded_payment;
  if (!tgUser || !rp) return;

  let result;
  try {
    result = await refundStarsPayment({
      userId: tgUser.id,
      totalStars: rp.total_amount,
      telegramChargeId: rp.telegram_payment_charge_id,
    });
  } catch {
    console.warn('stars_refund failed', { orderId: rp.invoice_payload });
    return;
  }

  if (result?.already_refunded) return;
  const deducted = Number(result?.xp_deducted || 0);
  await api.sendMessage({
    chat_id: message.chat.id,
    text: `↩️ Возврат по оплате выполнен. Списано ${deducted} 🧠.`,
  });
}

export default async function (message) {
  if (message.successful_payment) {
    await handleSuccessfulPayment(message);
    return;
  }
  if (message.refunded_payment) {
    await handleRefundedPayment(message);
    return;
  }

  const text = (message.text || '').trim();
  if (!text.startsWith('/')) return;

  const [rawCmd, ...rest] = text.split(/\s+/);
  const cmd = rawCmd.split('@')[0].toLowerCase();
  const arg = rest.join(' ').trim();

  if (cmd === '/start') {
    await handleStart(message, arg);
  } else if (cmd === '/lang') {
    await handleLang(message);
  } else if (cmd === '/support') {
    await handleSupport(message);
  } else if (cmd === '/ref') {
    await handleRef(message);
  }
}
