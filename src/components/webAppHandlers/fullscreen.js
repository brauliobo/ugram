import {dispatchWebViewEvent} from './helpers';

export function createFullscreenHandlers(webApp) {
  webApp.isFullscreen = false;

  const applyFullscreenState = (isFullscreen, forceEmit = false) => {
    const changed = webApp.isFullscreen !== isFullscreen;
    webApp.isFullscreen = isFullscreen;
    webApp.body?.classList.toggle('is-fullscreen', isFullscreen);
    if(!changed && !forceEmit) return;
    dispatchWebViewEvent(webApp, 'fullscreen_changed', {is_fullscreen: isFullscreen});
    dispatchWebViewEvent(webApp, 'content_safe_area_changed', {
      top: isFullscreen ? 56 : 0,
      left: 0,
      right: 0,
      bottom: 0
    });
  };

  if(webApp.body && webApp.listenerSetter) {
    webApp.listenerSetter.add(webApp.body)('fullscreenchange', () => {
      const isFullscreen = document.fullscreenElement === webApp.body;
      applyFullscreenState(isFullscreen);
    });
  }

  return {
    handlers: {
      web_app_request_fullscreen: () => {
        if(webApp.isFullscreen || document.fullscreenElement === webApp.body) {
          dispatchWebViewEvent(webApp, 'fullscreen_failed', {error: 'ALREADY_FULLSCREEN'});
          return;
        }
        if(typeof webApp.body?.requestFullscreen === 'function') {
          Promise.resolve(webApp.body.requestFullscreen()).then(() => {
            if(webApp.destroyed) return;
            applyFullscreenState(true);
          }, () => {
            if(webApp.destroyed) return;
            dispatchWebViewEvent(webApp, 'fullscreen_failed', {error: 'UNSUPPORTED'});
          });
          return;
        }
        applyFullscreenState(true);
      },

      web_app_exit_fullscreen: () => {
        if(document.fullscreenElement === webApp.body) {
          document.exitFullscreen?.();
        }
        applyFullscreenState(false, true);
      }
    },
    cleanup: () => {
      webApp.body?.classList.remove('is-fullscreen');
      webApp.isFullscreen = false;
    }
  };
}
