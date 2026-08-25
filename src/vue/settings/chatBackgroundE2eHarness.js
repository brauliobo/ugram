import {mountVue} from '@/vue';
import ChatBackgroundSettingsTab from '@components/vueTabs/ChatBackgroundSettingsTab.vue';
import {createChatBackgroundController} from '@components/vueTabs/chatBackgroundModel';

function createLifecycleSettingsAdapter(state) {
  return {
    getSnapshot: () => ({}),
    set: () => Promise.resolve(),
    subscribe(listener, lifecycle) {
      state.settingsListener = listener;
      state.listenerCount += 1;
      const unsubscribe = () => {
        if(!state.settingsListener) {
          return;
        }
        state.settingsListener = undefined;
        state.listenerCount -= 1;
      };
      lifecycle.onDispose(unsubscribe);
      return unsubscribe;
    }
  };
}

export function mountChatBackgroundE2eHarness() {
  const state = {
    disposed: 0,
    listenerCount: 0,
    openColor: 0,
    reset: 0,
    settingsListener: undefined,
    upload: 0
  };
  const host = document.createElement('div');
  const tab = {container: document.createElement('section')};
  const controllerFactory = ({grid, onStateChange}) => ({
    dispose() {
      state.disposed += 1;
    },
    mount() {
      const wallpaper = document.createElement('button');
      wallpaper.className = 'grid-item active';
      wallpaper.dataset.testid = 'chat-background-wallpaper';
      wallpaper.type = 'button';
      wallpaper.textContent = 'Wallpaper preview';
      grid.append(wallpaper);
      onStateChange({blurChecked: false, blurDisabled: false, loaded: true});
    },
    reset() {
      state.reset += 1;
    },
    setBlur(checked) {
      onStateChange({blurChecked: checked, blurDisabled: false, loaded: true});
      return Promise.resolve();
    },
    subscribeSettings(lifecycle) {
      return createLifecycleSettingsAdapter(state).subscribe(() => {
        onStateChange({blurChecked: true, blurDisabled: false, loaded: true});
      }, lifecycle);
    },
    upload() {
      state.upload += 1;
    }
  });

  host.id = 'chat-background-e2e-host';
  document.body.append(host);
  const mounted = mountVue({
    component: ChatBackgroundSettingsTab,
    props: {
      controllerFactory,
      openColor: () => state.openColor += 1,
      settingsAdapter: createLifecycleSettingsAdapter(state),
      tab
    },
    target: host
  });
  const api = {
    destroy() {
      mounted.unmount();
      host.remove();
      delete window.__chatBackgroundE2E;
    },
    emitSettings() {
      state.settingsListener?.();
    },
    async exerciseRealBlurController() {
      const activeWallPaper = {
        _: 'wallPaper',
        id: 42,
        pFlags: {},
        settings: {_: 'wallPaperSettings', pFlags: {}}
      };
      const activeSettings = {
        highlightingColor: 'hsla(0, 0%, 0%, 0)',
        wallpaper: activeWallPaper
      };
      const persisted = [];
      const theme = {
        getTheme: () => ({name: 'day'}),
        getThemeSettings: () => activeSettings,
        resetActiveTheme: () => Promise.resolve(),
        async setWallpaperForCurrentTheme(wallPaper, color) {
          persisted.push({color, wallPaper});
          activeSettings.wallpaper = wallPaper;
        }
      };
      const realController = createChatBackgroundController({
        tab: {container: document.createElement('section')},
        grid: document.createElement('div'),
        onStateChange: () => {},
        settingsAdapter: createLifecycleSettingsAdapter(state),
        theme
      });

      await realController.setBlur(true);
      realController.dispose();
      return {
        activeBlur: activeSettings.wallpaper.settings.pFlags.blur,
        originalHasBlur: Object.hasOwn(activeWallPaper.settings.pFlags, 'blur'),
        persisted: persisted.length
      };
    },
    getState: () => ({...state, settingsListener: undefined})
  };
  window.__chatBackgroundE2E = api;
  return api;
}
