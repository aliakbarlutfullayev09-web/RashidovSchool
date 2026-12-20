-- Store Telegram message reference for friend request notifications
-- so accepting/declining from the Mini App can update the original bot chat message.

ALTER TABLE public.friendships
  ADD COLUMN IF NOT EXISTS request_chat_id BIGINT,
  ADD COLUMN IF NOT EXISTS request_message_id BIGINT;
