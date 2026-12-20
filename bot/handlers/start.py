from aiogram import Router, F
from aiogram.types import Message, CallbackQuery
from aiogram.filters import CommandStart, CommandObject
from aiogram.fsm.context import FSMContext
from bot.states.onboarding import OnboardingStates
from bot.db import create_user, create_referral, get_user
from bot.keyboards.inline import language_keyboard
from bot.keyboards.reply import main_menu_reply_keyboard
from bot.utils.messages import msg
from bot.config import config
from bot.services.phase4_guards import (
    extract_clean_text,
    parse_referrer_id,
    sanitize_referral_tx_description,
)

router = Router()


from bot.handlers.payments import send_stars_invoice

@router.message(CommandStart())
async def start_handler(message: Message, command: CommandObject, db_user: dict, pool, state: FSMContext):
    # Сохранить реферальный ID если есть
    args = command.args
    if args:
        if args.startswith("ref_") and message.from_user:
            parsed_ref = parse_referrer_id(args, message.from_user.id)
            if parsed_ref:
                await state.update_data(referrer_id=parsed_ref)
        elif args.startswith("buy_"):
            try:
                stars = int(args[4:])
                await send_stars_invoice(message, pool, f"stars_{stars}")
                return
            except ValueError:
                pass
        elif args.startswith("video_"):
            import asyncio
            import json as _json
            import logging
            from aiogram.enums import ChatAction

            user_lang = (db_user or {}).get("language", "uz")
            is_ru = user_lang == "ru"
            status_msg = None
            heartbeat_task = None

            async def _upload_video_heartbeat(bot, chat_id: int):
                try:
                    while True:
                        await bot.send_chat_action(chat_id=chat_id, action=ChatAction.UPLOAD_VIDEO)
                        await asyncio.sleep(4)
                except asyncio.CancelledError:
                    pass
                except Exception:
                    pass

            try:
                lesson_id = int(args[6:])
                user_id = message.from_user.id if message.from_user else 0
                async with pool.acquire() as conn:
                    raw = await conn.fetchval(
                        "SELECT public.check_lesson_access($1, $2)",
                        user_id,
                        lesson_id,
                    )

                    access = _json.loads(raw) if isinstance(raw, str) else dict(raw)
                    if not access.get("found"):
                        await message.answer("Видео не найдено." if is_ru else "Video topilmadi.")
                    elif not access.get("allowed"):
                        await message.answer(
                            "⛔ Этот видеоурок доступен только для открытых или купленных курсов."
                            if is_ru
                            else "⛔ Ushbu video dars faqat sotib olingan yoki ochilgan kurslar uchun."
                        )
                    elif access.get("video_url"):
                        status_msg = await message.answer(
                            "⏳ Подготавливаем видеоурок…" if is_ru else "⏳ Video dars tayyorlanmoqda…"
                        )
                        heartbeat_task = asyncio.create_task(_upload_video_heartbeat(message.bot, user_id))
                        try:
                            await message.answer_video(
                                access["video_url"],
                                caption=access.get("title") or ("Видеоурок" if is_ru else "Video dars"),
                                supports_streaming=True,
                                protect_content=True,
                            )
                            if status_msg:
                                try:
                                    await status_msg.delete()
                                except Exception:
                                    pass
                        except Exception as send_err:
                            logging.warning("Failed to send video lesson %s: %s", lesson_id, type(send_err).__name__)
                            err_text = (
                                "❌ Не удалось отправить видеофайл. Пожалуйста, посмотрите урок в приложении."
                                if is_ru
                                else "❌ Video faylini yuklab bo'lmadi. Iltimos, platformada tomosha qiling."
                            )
                            if status_msg:
                                try:
                                    await status_msg.edit_text(err_text)
                                except Exception:
                                    await message.answer(err_text, protect_content=True)
                            else:
                                await message.answer(err_text, protect_content=True)
                    else:
                        await message.answer("Видео не найдено." if is_ru else "Video topilmadi.")
                return
            except Exception as e:
                logging.error("Error in video_ deep link: %s", type(e).__name__)
                err_text = (
                    "❌ Произошла ошибка при загрузке видео. Попробуйте ещё раз позже."
                    if is_ru
                    else "❌ Videoni yuklashda xatolik yuz berdi. Keyinroq qayta urinib ko‘ring."
                )
                if status_msg:
                    try:
                        await status_msg.edit_text(err_text)
                    except Exception:
                        await message.answer(err_text)
                else:
                    await message.answer(err_text)
                return
            finally:
                if heartbeat_task:
                    heartbeat_task.cancel()
        elif args.startswith("msg_"):
            try:
                target_id = int(args[4:])
                if db_user and db_user.get('role') in ['teacher', 'superadmin', 'admin']:
                    await state.update_data(target_user_id=target_id)
                    await message.answer("✍️ Отправьте сообщение, которое хотите переслать этому пользователю (можно с фото, видео, кружочком, текстом и т.д.):")
                    from bot.states.admin import AdminStates
                    await state.set_state(AdminStates.waiting_for_message)
                else:
                    await message.answer("У вас нет прав для отправки сообщений.")
                return
            except Exception as e:
                import logging
                logging.error("Error in msg_ deep link: %s", type(e).__name__)
                await message.answer("❌ Не удалось открыть диалог.")
                return

    if db_user:
        # Уже зарегистрирован — приветствие
        lang = db_user.get('language', 'ru')
        await message.answer(
            msg('welcome_back', lang, name=db_user['full_name']),
            reply_markup=main_menu_reply_keyboard(config.USER_APP_URL, lang, message.from_user.id)
        )
    else:
        # Новый юзер — первый шаг: выбор языка
        await message.answer(
            msg('choose_language'),
            reply_markup=language_keyboard()
        )
        await state.set_state(OnboardingStates.choosing_language)


@router.callback_query(F.data.startswith('lang_'), OnboardingStates.choosing_language)
async def lang_chosen(call: CallbackQuery, state: FSMContext):
    lang = call.data.split('_')[1]  # 'ru' or 'uz'
    await state.update_data(language=lang)
    await call.message.edit_text(msg('enter_name', lang))
    await state.set_state(OnboardingStates.entering_name)
    await call.answer()


@router.message(OnboardingStates.entering_name)
async def name_entered(message: Message, state: FSMContext):
    data = await state.get_data()
    lang = data.get('language', 'ru')
    full_name = extract_clean_text(getattr(message, 'text', None))
    if not full_name:
        await message.answer(msg('enter_name', lang))
        return
    await state.update_data(full_name=full_name[:120])
    await message.answer(msg('enter_class', lang))
    await state.set_state(OnboardingStates.entering_class)


@router.message(OnboardingStates.entering_class)
async def class_entered(message: Message, state: FSMContext, pool):
    data = await state.get_data()
    lang = data.get('language', 'ru')
    class_group = extract_clean_text(getattr(message, 'text', None))
    if not class_group:
        await message.answer(msg('enter_class', lang))
        return

    full_name = data.get('full_name') or 'Student'
    referrer_id = data.get('referrer_id')
    user_id = message.from_user.id

    existing = await get_user(pool, user_id)
    is_new_user = existing is None
    if is_new_user:
        await create_user(pool, user_id, full_name, class_group[:60], lang)

    # Реферал фиксируется со статусом pending; награда начисляется при первой оплате Stars
    # в complete_stars_payment (лимит 5/сутки и 50/месяц на пригласившего).
    if is_new_user and referrer_id and int(referrer_id) != int(user_id):
        await create_referral(pool, int(referrer_id), user_id)

    await message.answer(
        msg('registered', lang),
        reply_markup=main_menu_reply_keyboard(config.USER_APP_URL, lang, message.from_user.id)
    )
    await state.clear()
