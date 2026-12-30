/**
 * Native Telegram system confirmation dialog.
 * Uses `tg.showPopup` (with a red destructive action button for deletes) when running inside
 * Telegram Mini App, falls back to `tg.showConfirm`, and finally `window.confirm` in plain browsers.
 */
export function tgConfirm(
  message,
  {
    title = 'Tasdiqlash',
    confirmText = 'O‘chirish',
    destructive = true,
  } = {}
) {
  const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
  const inTelegram = Boolean(tg && tg.initData && tg.platform && tg.platform !== 'unknown');

  if (inTelegram && typeof tg.showPopup === 'function') {
    return new Promise((resolve) => {
      try {
        tg.showPopup(
          {
            title,
            message,
            buttons: [
              {
                id: 'confirm',
                type: destructive ? 'destructive' : 'default',
                text: confirmText,
              },
              {
                id: 'cancel',
                type: 'cancel',
              },
            ],
          },
          (buttonId) => {
            resolve(buttonId === 'confirm');
          }
        );
      } catch {
        resolve(window.confirm(message));
      }
    });
  }

  if (inTelegram && typeof tg.showConfirm === 'function') {
    return new Promise((resolve) => {
      try {
        tg.showConfirm(message, (ok) => resolve(Boolean(ok)));
      } catch {
        resolve(window.confirm(message));
      }
    });
  }

  return Promise.resolve(window.confirm(message));
}
