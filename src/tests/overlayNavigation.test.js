import {afterEach, describe, expect, it, vi} from 'vitest';
import appNavigationController from '@components/appNavigationController';
import {registerOverlayNavigation} from '@helpers/overlayNavigation';
import overlayCounter from '@helpers/overlayCounter';

describe('navigation and Escape overlay ordering', () => {
  const cleanups = [];

  afterEach(() => {
    while(cleanups.length) {
      cleanups.pop()?.();
    }
    appNavigationController.spliceItems(0, Infinity);
    appNavigationController.escapeHandlers = [];
    overlayCounter.isOverlayActive = false;
  });

  it('closes nested overlays in strict LIFO order (escape handler -> top modal -> lower modal -> chat) and stops event propagation', () => {
    const events = [];
    const imItem = {
      type: 'im',
      noHistory: true,
      onPop: () => {
        events.push('chat-closed');
        return true;
      }
    };
    appNavigationController.pushItem(imItem);

    const releaseProfileModal = registerOverlayNavigation({
      type: 'popup',
      onClose: () => events.push('profile-modal-closed')
    });
    cleanups.push(releaseProfileModal);

    const releaseMediaViewer = registerOverlayNavigation({
      type: 'media',
      onClose: () => events.push('media-viewer-closed')
    });
    cleanups.push(releaseMediaViewer);

    let menuOpen = true;
    const unregisterMenu = appNavigationController.registerEscapeHandler(() => {
      if(!menuOpen) return true;
      menuOpen = false;
      events.push('menu-closed');
      return false;
    });
    cleanups.push(unregisterMenu);

    let leakedToBody = 0;
    const onBodyKeydown = (e) => {
      if(e.key === 'Escape' && !e.defaultPrevented) {
        leakedToBody++;
      }
    };
    document.body.addEventListener('keydown', onBodyKeydown);
    cleanups.push(() => document.body.removeEventListener('keydown', onBodyKeydown));

    const pressEscape = () => {
      const ev = new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true});
      document.body.dispatchEvent(ev);
      return ev;
    };

    // 1st Escape: closes inner menu only
    const e1 = pressEscape();
    expect(e1.defaultPrevented).toBe(true);
    expect(events).toEqual(['menu-closed']);
    expect(appNavigationController.navigations.map((i) => i.type)).toEqual(['im', 'popup', 'media']);

    // 2nd Escape: closes topmost media viewer only
    const e2 = pressEscape();
    expect(e2.defaultPrevented).toBe(true);
    expect(events).toEqual(['menu-closed', 'media-viewer-closed']);
    expect(appNavigationController.navigations.map((i) => i.type)).toEqual(['im', 'popup']);

    // 3rd Escape: closes profile modal only — chat MUST remain open
    const e3 = pressEscape();
    expect(e3.defaultPrevented).toBe(true);
    expect(events).toEqual(['menu-closed', 'media-viewer-closed', 'profile-modal-closed']);
    expect(appNavigationController.navigations.map((i) => i.type)).toEqual(['im']);
    expect(overlayCounter.isOverlayActive).toBe(false);

    // 4th Escape: now closes the chat
    const e4 = pressEscape();
    expect(e4.defaultPrevented).toBe(true);
    expect(events).toEqual(['menu-closed', 'media-viewer-closed', 'profile-modal-closed', 'chat-closed']);
    expect(leakedToBody).toBe(0);
  });

  it('consumes Escape when an escape handler fires even with empty navigations or blocked item.onEscape', () => {
    const called = vi.fn();
    const unregister = appNavigationController.registerEscapeHandler(() => {
      called();
      return false;
    });
    cleanups.push(unregister);

    const e1 = new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true});
    window.dispatchEvent(e1);
    expect(called).toHaveBeenCalledTimes(1);
    expect(e1.defaultPrevented).toBe(true);
    unregister();

    // Loading popup blocking Escape must still consume the event
    const onPop = vi.fn(() => true);
    appNavigationController.pushItem({
      type: 'popup',
      noHistory: true,
      onEscape: () => false,
      onPop
    });
    const e2 = new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true});
    window.dispatchEvent(e2);
    expect(onPop).not.toHaveBeenCalled();
    expect(e2.defaultPrevented).toBe(true);
  });
});
