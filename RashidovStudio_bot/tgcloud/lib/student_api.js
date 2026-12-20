import { fetch, FormData, InputFile } from 'sdk';
import { CONFIG } from './config.js';

export async function callStudentBot(method, payload) {
  if (!CONFIG.STUDENT_BOT_TOKEN) {
    throw new Error('STUDENT_BOT_TOKEN env var is not configured');
  }
  const res = await fetch(
    `https://api.telegram.org/bot${CONFIG.STUDENT_BOT_TOKEN}/${method}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json();
  if (!data.ok) {
    const err = new Error(data.description || `Telegram API ${data.error_code}`);
    err.errorCode = data.error_code;
    throw err;
  }
  return data.result;
}

const MEDIA_SPEC = {
  photo: { method: 'sendPhoto', field: 'photo', supportsCaption: true },
  animation: { method: 'sendAnimation', field: 'animation', supportsCaption: true },
  video: { method: 'sendVideo', field: 'video', supportsCaption: true },
  video_note: { method: 'sendVideoNote', field: 'video_note', supportsCaption: false },
  voice: { method: 'sendVoice', field: 'voice', supportsCaption: true },
  audio: { method: 'sendAudio', field: 'audio', supportsCaption: true },
  document: { method: 'sendDocument', field: 'document', supportsCaption: true },
  sticker: { method: 'sendSticker', field: 'sticker', supportsCaption: false },
};

export function extractMediaDraft(message) {
  if (!message) return null;
  const caption = message.caption ?? '';
  const captionEntities = message.caption_entities ?? [];

  if (message.photo?.length) {
    const largest = message.photo[message.photo.length - 1];
    return {
      kind: 'photo',
      file_id: largest.file_id,
      filename: 'media.jpg',
      mime: 'image/jpeg',
      text: caption,
      entities: captionEntities,
    };
  }
  if (message.animation) {
    return {
      kind: 'animation',
      file_id: message.animation.file_id,
      filename: message.animation.file_name || 'animation.mp4',
      mime: message.animation.mime_type || 'video/mp4',
      text: caption,
      entities: captionEntities,
    };
  }
  if (message.video) {
    return {
      kind: 'video',
      file_id: message.video.file_id,
      filename: message.video.file_name || 'video.mp4',
      mime: message.video.mime_type || 'video/mp4',
      text: caption,
      entities: captionEntities,
    };
  }
  if (message.video_note) {
    return {
      kind: 'video_note',
      file_id: message.video_note.file_id,
      filename: 'video_note.mp4',
      mime: 'video/mp4',
      text: '',
      entities: [],
    };
  }
  if (message.voice) {
    return {
      kind: 'voice',
      file_id: message.voice.file_id,
      filename: 'voice.ogg',
      mime: message.voice.mime_type || 'audio/ogg',
      text: caption,
      entities: captionEntities,
    };
  }
  if (message.audio) {
    return {
      kind: 'audio',
      file_id: message.audio.file_id,
      filename: message.audio.file_name || 'audio.mp3',
      mime: message.audio.mime_type || 'audio/mpeg',
      text: caption,
      entities: captionEntities,
    };
  }
  if (message.document) {
    return {
      kind: 'document',
      file_id: message.document.file_id,
      filename: message.document.file_name || 'document.bin',
      mime: message.document.mime_type || 'application/octet-stream',
      text: caption,
      entities: captionEntities,
    };
  }
  if (message.sticker) {
    let filename = 'sticker.webp';
    let mime = 'image/webp';
    if (message.sticker.is_animated) {
      filename = 'sticker.tgs';
      mime = 'application/x-tgsticker';
    } else if (message.sticker.is_video) {
      filename = 'sticker.webm';
      mime = 'video/webm';
    }
    return {
      kind: 'sticker',
      file_id: message.sticker.file_id,
      filename,
      mime,
      text: '',
      entities: [],
    };
  }
  if (typeof message.text === 'string' && message.text.length > 0) {
    return {
      kind: 'text',
      file_id: null,
      filename: null,
      mime: null,
      text: message.text,
      entities: message.entities ?? [],
    };
  }
  return null;
}

export function extractReturnedFileId(kind, msg) {
  if (!msg) return null;
  if (kind === 'photo') {
    return msg.photo?.length ? msg.photo[msg.photo.length - 1].file_id : null;
  }
  return msg[kind]?.file_id || null;
}

export async function sendStudentMediaBytes({
  chatId,
  kind = 'photo',
  bytes,
  filename = 'broadcast.jpg',
  mime = 'image/jpeg',
  caption = '',
  captionEntities = [],
}) {
  if (!CONFIG.STUDENT_BOT_TOKEN) {
    throw new Error('STUDENT_BOT_TOKEN env var is not configured');
  }
  const spec = MEDIA_SPEC[kind];
  if (!spec) {
    throw new Error(`Unsupported media kind: ${kind}`);
  }

  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append(spec.field, new InputFile(bytes, filename, { type: mime }));
  if (spec.supportsCaption) {
    if (caption) form.append('caption', caption);
    if (captionEntities && captionEntities.length > 0) {
      form.append('caption_entities', JSON.stringify(captionEntities));
    }
  }

  const res = await fetch(
    `https://api.telegram.org/bot${CONFIG.STUDENT_BOT_TOKEN}/${spec.method}`,
    {
      method: 'POST',
      body: form,
    }
  );
  const data = await res.json();
  if (!data.ok) {
    const err = new Error(data.description || `Telegram API ${data.error_code}`);
    err.errorCode = data.error_code;
    throw err;
  }
  return data.result;
}

export async function sendStudentMediaByFileId({
  chatId,
  kind,
  fileId,
  caption = '',
  captionEntities = [],
}) {
  const spec = MEDIA_SPEC[kind];
  if (!spec) {
    throw new Error(`Unsupported media kind: ${kind}`);
  }
  const payload = {
    chat_id: chatId,
    [spec.field]: fileId,
  };
  if (spec.supportsCaption) {
    if (caption) payload.caption = caption;
    if (captionEntities && captionEntities.length > 0) {
      payload.caption_entities = captionEntities;
    }
  }
  return await callStudentBot(spec.method, payload);
}

export async function sendStudentPhotoBytes({ chatId, bytes, caption, captionEntities }) {
  return await sendStudentMediaBytes({
    chatId,
    kind: 'photo',
    bytes,
    filename: 'broadcast.jpg',
    mime: 'image/jpeg',
    caption,
    captionEntities,
  });
}
