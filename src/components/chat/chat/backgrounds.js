import rootScope from '@lib/rootScope';
import themeController from '@helpers/themeController';
import noop from '@helpers/noop';
import deferredPromise from '@helpers/cancellablePromise';
import {ChatType} from '@components/chat/chatType';

export const backgroundMethods = {
  applyContainerTheme() {
    if(!this.container) {
      return;
    }
    const newTheme = this.currentTheme ?? themeController.getTheme();
    themeController.applyTheme(newTheme, this.container);
  },

  publishBackground(transition = 'auto', onCachedStatus, deferReveal) {
    if(this !== this.appImManager.chat || this.backgroundHidden) {
      onCachedStatus?.(true);
      deferReveal?.(noop);
      return Promise.resolve();
    }
    const finalTransition = this.preferredBackgroundTransition ?? transition;
    this.preferredBackgroundTransition = undefined;
    // When `deferReveal` is provided, stash the hsla and apply it as part of the bundled
    // reveal — otherwise `--message-highlighting-color` lands on the container ahead of the
    // staging-slot flip, and bubbles read the new highlighting color while the old wallpaper
    // is still on screen.
    let pendingHsla;
    const applyPendingHsla = () => {
      if(pendingHsla === undefined || !this.container) {
        return;
      }
      themeController.applyHighlightingColor({hsla: pendingHsla, element: this.container});
    };
    return this.appImManager.appChatBackground.setBackground({
      theme: this.currentTheme,
      wallPaper: this.currentWallPaper,
      transition: finalTransition,
      onCachedStatus,
      // Scope the canvas-computed hsla to this chat's container so each chat's
      // bubbles see *their* highlighting color. Without this, root would carry
      // the most recently opened chat's value and leak into other chats whose
      // containers still inherit from `:root`.
      onHighlightColor: (hsla) => {
        if(deferReveal) {
          pendingHsla = hsla;
          return;
        }
        if(this.container) {
          themeController.applyHighlightingColor({hsla, element: this.container});
        }
      },
      deferReveal: deferReveal ? (slotReveal) => {
        // Bundle slot flip and hsla apply into one callback — caller invokes them together,
        // sync with the bubbles mount.
        deferReveal(() => {
          slotReveal();
          applyPendingHsla();
        });
      } : undefined
    });
  },

  setBackgroundHidden(hidden) {
    if(this.backgroundHidden === hidden) {
      return;
    }
    this.backgroundHidden = hidden;
    // Coming back on screen: re-assert our background. A theme that finished loading while we
    // were off-screen had its publish suppressed by `publishBackground`'s guard; surface it now.
    // `setBackground` short-circuits when the background is already current, so this is cheap.
    if(!hidden && this === this.appImManager.chat && this.peerId) {
      this.publishBackground('auto');
    }
  },

  _handleBackgrounds() {
    const log = this.log.bindPrefix('handleBackgrounds');
    const deferred = deferredPromise();
    // Wipe any leftover reveal from a previous peer change that errored out before
    // `bubbles.setPeer` reached `revealPreparedBackground`.
    this.pendingBackgroundReveal = undefined;
    this.pendingBackgroundRevealIsReal = false;
    this.bubblesRevealCalled = false;
    const publish = () => {
      const applyTheme = () => this.applyContainerTheme();
      const isFirstPublish = !deferred.isFulfilled;
      let themeOwnedByCallbacks = false;
      const deferRevealCb = isFirstPublish ? (reveal) => {
        const isReal = reveal !== noop;
        const bundled = themeOwnedByCallbacks ? reveal : () => {
          reveal();
          applyTheme();
        };
        if(this.bubblesRevealCalled) {
          bundled();
          return;
        }
        if(!isReal && this.pendingBackgroundRevealIsReal) {
          return;
        }
        this.pendingBackgroundReveal = bundled;
        this.pendingBackgroundRevealIsReal = isReal;
      } : undefined;
      const promise = this.publishBackground('auto', (cached) => {
        if(!cached && !deferred.isFulfilled) {
          themeOwnedByCallbacks = true;
          deferred.resolve(applyTheme);
        }
      }, deferRevealCb);
      promise.then(() => {
        if(!deferred.isFulfilled) {
          deferred.resolve(noop);
        } else {
          applyTheme();
        }
      });
    };
    const getThemeByEmoticon = (emoticon) => {
      if(!emoticon) {
        return;
      }
      const {accountThemes} = this.appState;
      return accountThemes.themes?.find((theme) => theme.emoticon === emoticon);
    };
    const update = () => {
      const _fullPeer = fullPeer();
      let wallPaper;
      let theme;
      if(_fullPeer) {
        wallPaper = _fullPeer.wallpaper;
        const emoticon = _fullPeer.theme_emoticon ||
          _fullPeer.theme?.emoticon ||
          wallPaper?.settings?.emoticon;
        theme = getThemeByEmoticon(emoticon);
        if(emoticon && theme) {
          wallPaper = undefined;
        }
      }
      this.currentTheme = theme;
      this.currentWallPaper = wallPaper;
      log('updating', _fullPeer, theme, wallPaper);
      publish();
    };
    const fullPeer = this.fullPeer;
    update();
    const onThemeChanged = async() => {
      this.applyContainerTheme();
      await this.appImManager.appChatBackground.getReadyPromise();
      if(!this.container) {
        return;
      }
      const rootHsla = getComputedStyle(document.documentElement).getPropertyValue('--message-highlighting-color').trim();
      if(rootHsla) {
        themeController.applyHighlightingColor({hsla: rootHsla, element: this.container});
      }
    };
    rootScope.addEventListener('theme_changed', onThemeChanged);
    this.middlewareHelper.get().onClean(() => rootScope.removeEventListener('theme_changed', onThemeChanged));
    return deferred;
  },

  /**
   * Run the pending wallpaper flip + theme apply + `--message-highlighting-color` apply
   * bundle, if any, synchronously. Called from `bubbles.setPeer` in the same sync block as
   * `scrollable.replaceChildren` so all chat-visual state lands with the bubbles mount in one
   * paint frame instead of bleeding the new highlighting/wallpaper onto the old bubbles first.
   */
  revealPreparedBackground() {
    const reveal = this.pendingBackgroundReveal;
    this.pendingBackgroundReveal = undefined;
    this.pendingBackgroundRevealIsReal = false;
    this.bubblesRevealCalled = true;
    reveal?.();
  },

  handleBackgrounds() {
    if(this.type === ChatType.Stories || this.isPreview) {
      return Promise.resolve(noop);
    }
    return this._handleBackgrounds();
  }
};
