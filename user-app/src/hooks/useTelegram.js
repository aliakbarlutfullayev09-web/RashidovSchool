import { useEffect, useState, useCallback, useRef } from 'react';

// Module-level guard so global touch/swipe protection is attached only once
let globalSwipeLockAttached = false;

function lockTelegramSwipes(tg) {
  if (!tg) return;
  try {
    if (typeof tg.disableVerticalSwipes === 'function') {
      tg.disableVerticalSwipes();
    }
    if (typeof tg.enableClosingConfirmation === 'function') {
      tg.enableClosingConfirmation();
    }
  } catch (e) {
    console.warn('Prevent close error:', e);
  }
}

function attachGlobalSwipeLock(tg) {
  if (globalSwipeLockAttached || typeof window === 'undefined') return;
  globalSwipeLockAttached = true;

  let startX = 0;
  let startY = 0;

  const findScrollableParent = (node) => {
    let el = node instanceof Element ? node : null;
    while (el && el !== document.documentElement) {
      const style = window.getComputedStyle(el);
      const overflowY = style.overflowY;
      if (
        (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
        el.scrollHeight > el.clientHeight
      ) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  };

  window.addEventListener(
    'touchstart',
    (e) => {
      lockTelegramSwipes(tg);
      if (e.touches.length === 1) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }
    },
    { passive: true, capture: true }
  );

  window.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length !== 1 || !e.cancelable) return;
      const target = e.target;
      if (
        target instanceof Element &&
        (target.closest('input[type="range"]') || target.closest('[data-allow-vertical-drag]'))
      ) {
        return;
      }

      const deltaX = e.touches[0].clientX - startX;
      const deltaY = e.touches[0].clientY - startY;

      // Ignore horizontal gestures (carousels, seekbars, etc.)
      if (Math.abs(deltaX) > Math.abs(deltaY)) return;

      // Block downward pull when not inside a scrollable container or already at its top
      if (deltaY > 0) {
        const scrollable = findScrollableParent(target);
        if (!scrollable || scrollable.scrollTop <= 0) {
          e.preventDefault();
        }
      }
    },
    { passive: false, capture: true }
  );
}

/**
 * Enhanced Telegram Mini App hook for Rashidov School.
 * Handles Safe Areas, Viewport geometry, BackButton, Swipes, and OLED Header colors.
 * Strictly adheres to Telegram WebApp API (https://core.telegram.org/bots/webapps).
 */
export function useTelegram() {
  const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
  const isTelegram = Boolean(tg && tg.initData !== undefined);
  const initialUser = tg?.initDataUnsafe?.user || null;
  const [user, setUser] = useState(initialUser);

  const backButtonHandlerRef = useRef(null);

  // 1. Safe Area & Viewport Geometry Calculator
  const updateGeometry = useCallback(() => {
    if (typeof window === 'undefined') return;

    let topInset = 0;
    let bottomInset = 0;
    let leftInset = 0;
    let rightInset = 0;
    let stableHeight = window.innerHeight;

    if (tg) {
      // safeAreaInset (Telegram 8.0+)
      const safeArea = tg.safeAreaInset || {};
      // contentSafeAreaInset (Telegram 8.0+): Telegram header + controls area
      const contentSafeArea = tg.contentSafeAreaInset || {};
      const isFullscreen = Boolean(tg.isFullscreen);

      if (isFullscreen) {
        // In fullscreen mode, the app renders edge-to-edge under device status/nav bars.
        // Use device safeArea.top (status bar / notch) so header titles align horizontally
        // with Telegram's native Back / Close / Menu buttons instead of dropping below them
        // (on Android, contentSafeAreaInset.top covers the entire button row).
        topInset = Number(safeArea.top) || 0;
        bottomInset = Math.max(
          Number(safeArea.bottom) || 0,
          Number(contentSafeArea.bottom) || 0
        );
      } else {
        // In standard mode, the webview is already framed below Telegram's header and above any chat controls.
        // We only respect device safeArea (notch / home indicator), preventing double padding.
        topInset = Number(safeArea.top) || 0;
        bottomInset = Number(safeArea.bottom) || 0;
      }

      leftInset = Math.max(
        Number(contentSafeArea.left) || 0,
        Number(safeArea.left) || 0
      );
      rightInset = Math.max(
        Number(contentSafeArea.right) || 0,
        Number(safeArea.right) || 0
      );

      if (tg.viewportStableHeight && tg.viewportStableHeight > 0) {
        stableHeight = tg.viewportStableHeight;
      }
    }

    // Fallback: If in Telegram and topInset is 0 in fullscreen, provide comfortable status bar breathing room
    const platform = tg?.platform?.toLowerCase?.() || '';
    const isDesktopTg = ['tdesktop', 'macos', 'web', 'weba', 'webk', 'unigram'].includes(platform);
    if (isTelegram && topInset === 0) {
      if (isDesktopTg) {
        topInset = 8; // Compact breathing room below native desktop Telegram titlebar
      } else if (Boolean(tg?.isFullscreen)) {
        topInset = platform === 'android' ? 32 : 44;
      }
    } else if (!isTelegram && topInset === 0) {
      topInset = 16; // Standard non-Telegram viewport breathing room
    }

    const docStyle = document.documentElement.style;
    docStyle.setProperty('--safe-area-top', `${topInset}px`);
    docStyle.setProperty('--safe-area-bottom', `${bottomInset}px`);
    docStyle.setProperty('--safe-area-left', `${leftInset}px`);
    docStyle.setProperty('--safe-area-right', `${rightInset}px`);
    docStyle.setProperty('--app-viewport-stable-height', `${stableHeight}px`);
  }, [tg, isTelegram]);

  const preventAccidentalClose = useCallback(() => {
    lockTelegramSwipes(tg);
  }, [tg]);

  // 2. Initialize Telegram WebApp settings & event listeners
  useEffect(() => {
    attachGlobalSwipeLock(tg);

    if (!tg) {
      updateGeometry();
      return;
    }

    const syncGeometryAndSwipeLock = () => {
      updateGeometry();
      preventAccidentalClose();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        preventAccidentalClose();
      }
    };

    try {
      tg.ready();
      tg.expand();

      // Unified Telegram 8.0+ Fullscreen request
      if (
        tg.isVersionAtLeast &&
        tg.isVersionAtLeast('8.0') &&
        typeof tg.requestFullscreen === 'function'
      ) {
        tg.requestFullscreen().catch(() => {});
      }

      if (tg.initDataUnsafe?.user) {
        setUser(tg.initDataUnsafe.user);
      }

      // Match Telegram Header & Background color to active/default theme (default: light)
      if (tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')) {
        let initialBg = '#F2F2F7';
        try {
          const savedTheme = localStorage.getItem('rb_theme');
          if (savedTheme === 'dark') {
            initialBg = '#000000';
          } else if (savedTheme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
            initialBg = '#000000';
          }
        } catch {}
        if (typeof tg.setHeaderColor === 'function') {
          tg.setHeaderColor(initialBg);
        }
        if (typeof tg.setBackgroundColor === 'function') {
          tg.setBackgroundColor(initialBg);
        }
      }

      // Accidental closure prevention via vertical swipes (v7.7+) and closing confirmation (v6.2+)
      preventAccidentalClose();
      updateGeometry();

      // Subscribe to Telegram geometry, fullscreen, and activation events
      if (typeof tg.onEvent === 'function') {
        tg.onEvent('safeAreaChanged', syncGeometryAndSwipeLock);
        tg.onEvent('contentSafeAreaChanged', syncGeometryAndSwipeLock);
        tg.onEvent('viewportChanged', syncGeometryAndSwipeLock);
        tg.onEvent('fullscreenChanged', syncGeometryAndSwipeLock);
        tg.onEvent('fullscreenFailed', syncGeometryAndSwipeLock);
        tg.onEvent('activated', preventAccidentalClose);
      }

      window.addEventListener('resize', syncGeometryAndSwipeLock);
      window.addEventListener('orientationchange', syncGeometryAndSwipeLock);
      window.addEventListener('focus', preventAccidentalClose);
      window.addEventListener('pageshow', preventAccidentalClose);
      document.addEventListener('visibilitychange', handleVisibilityChange);

      return () => {
        if (typeof tg.offEvent === 'function') {
          tg.offEvent('safeAreaChanged', syncGeometryAndSwipeLock);
          tg.offEvent('contentSafeAreaChanged', syncGeometryAndSwipeLock);
          tg.offEvent('viewportChanged', syncGeometryAndSwipeLock);
          tg.offEvent('fullscreenChanged', syncGeometryAndSwipeLock);
          tg.offEvent('fullscreenFailed', syncGeometryAndSwipeLock);
          tg.offEvent('activated', preventAccidentalClose);
        }
        window.removeEventListener('resize', syncGeometryAndSwipeLock);
        window.removeEventListener('orientationchange', syncGeometryAndSwipeLock);
        window.removeEventListener('focus', preventAccidentalClose);
        window.removeEventListener('pageshow', preventAccidentalClose);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    } catch (e) {
      console.warn('Telegram WebApp setup error:', e);
      updateGeometry();
    }
  }, [tg, updateGeometry, preventAccidentalClose]);

  // 3. BackButton single-handler management
  const setBackButton = useCallback((shouldShow, onClickHandler) => {
    if (!tg || !tg.BackButton || !tg.isVersionAtLeast || !tg.isVersionAtLeast('6.1')) {
      return;
    }

    try {
      // Clean up previous handler if present
      if (backButtonHandlerRef.current && typeof tg.BackButton.offClick === 'function') {
        tg.BackButton.offClick(backButtonHandlerRef.current);
        backButtonHandlerRef.current = null;
      }

      if (shouldShow && typeof onClickHandler === 'function') {
        backButtonHandlerRef.current = onClickHandler;
        tg.BackButton.onClick(onClickHandler);
        tg.BackButton.show();
      } else {
        tg.BackButton.hide();
      }
    } catch (e) {
      console.warn('BackButton error:', e);
    }
  }, [tg]);

  // 4. Closing confirmation stays permanently enabled to prevent accidental close
  const setClosingConfirmation = useCallback(() => {
    lockTelegramSwipes(tg);
  }, [tg]);

  // 5. Vertical Swipes stay permanently disabled (Telegram WebApp 7.7+)
  const disableVerticalSwipes = useCallback(() => {
    lockTelegramSwipes(tg);
  }, [tg]);

  const enableVerticalSwipes = useCallback(() => {
    // Intentionally kept disabled so the Mini App never closes via swipe down
    lockTelegramSwipes(tg);
  }, [tg]);

  const close = () => tg?.close?.();
  const sendData = (data) => tg?.sendData?.(data);

  return {
    tg,
    isTelegram,
    user,
    queryId: tg?.initDataUnsafe?.query_id,
    setBackButton,
    setClosingConfirmation,
    disableVerticalSwipes,
    enableVerticalSwipes,
    close,
    sendData,
  };
}
