import appNavigationController from '@components/appNavigationController';
import overlayCounter from '@helpers/overlayCounter';

/**
 * Unified navigation + Escape + overlayCounter lifecycle for overlay modals,
 * viewers, and drawers. Pushes a real item onto `appNavigationController` so
 * Escape, Ctrl+W, and Android/browser Back all dismiss the topmost overlay
 * before touching the underlying chat, with a safe fallback for unit-test mocks
 * that only stub `registerEscapeHandler`.
 */
export function registerOverlayNavigation({
  type = 'popup',
  onClose,
  onEscape,
  withOverlayCounter = true
} = {}) {
  let active = true;
  let navigationItem;
  let unregisterEscape;

  if(withOverlayCounter) {
    overlayCounter.isOverlayActive = true;
  }

  const release = () => {
    if(!active) {
      return;
    }
    active = false;
    if(navigationItem) {
      const current = navigationItem;
      navigationItem = undefined;
      appNavigationController.removeItem?.(current);
    }
    unregisterEscape?.();
    unregisterEscape = undefined;
    if(withOverlayCounter) {
      overlayCounter.isOverlayActive = false;
    }
  };

  if(typeof appNavigationController.pushItem === 'function') {
    navigationItem = {
      type,
      onEscape,
      onPop: () => {
        if(!active) {
          return true;
        }
        navigationItem = undefined;
        release();
        onClose?.();
        return true;
      }
    };
    appNavigationController.pushItem(navigationItem);
  } else if(typeof appNavigationController.registerEscapeHandler === 'function') {
    unregisterEscape = appNavigationController.registerEscapeHandler(() => {
      if(!active) {
        return true;
      }
      if(onEscape && !onEscape()) {
        return false;
      }
      release();
      onClose?.();
      return false;
    });
  }

  return release;
}
