import '@/scss/components/_tokens.scss';
import '@/scss/components/_primitives.scss';
import '@/ugram/scss/multimodal.scss';
import {mountVueRegion} from '@/vue';
import {registerProvider} from '@backend';
import {createTelegramProvider} from '@/backends/telegram/index';
import {applyThemeHint, THEME_HINT_KEY} from '@helpers/themeHint';

registerProvider(createTelegramProvider(), {activate: true});
import {getPlatformWindow} from '@/ugram/platform';
import multimodalController from '@/ugram/multimodal/controller';
import {initMultiModalShell} from '@/ugram/multimodal/shellBar';
import AccountPopoverHost from '@/ugram/multimodal/AccountPopoverHost.vue';

let storageListener = null;

function getPopoverKind() {
  try {
    return typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('popover')
      : null;
  } catch(err) {
    return null;
  }
}

function bindThemeStorageSync() {
  if(storageListener) {
    window.removeEventListener('storage', storageListener);
  }
  storageListener = (event) => {
    if(event.key === THEME_HINT_KEY) {
      applyThemeHint({applyPalette: true});
    }
  };
  window.addEventListener('storage', storageListener);
}

function bootAccountPopoverHost() {
  document.documentElement.classList.remove('is-ugram-shell-host', 'is-ugram-electron-custom-shell');
  document.documentElement.classList.add('is-ugram-popover-host');
  applyThemeHint({applyPalette: true});
  bindThemeStorageSync();

  const hostEl = document.createElement('div');
  hostEl.id = 'ugram-account-popover-host';
  hostEl.dataset.vueMountOwner = 'ugram-account-popover';
  document.body.appendChild(hostEl);

  const mountHandle = mountVueRegion({
    component: AccountPopoverHost,
    target: hostEl
  });

  void multimodalController.init({popoverHost: true});

  return {
    popover: 'accounts',
    destroy: () => {
      if(storageListener) {
        window.removeEventListener('storage', storageListener);
        storageListener = null;
      }
      mountHandle?.unmount?.();
      hostEl.remove();
    }
  };
}

export function bootShellHost() {
  if(getPopoverKind() === 'accounts') {
    return bootAccountPopoverHost();
  }

  document.documentElement.classList.add('is-ugram-shell-host');
  if(getPlatformWindow()?.isCustomWindow) {
    document.documentElement.classList.add('is-ugram-electron-custom-shell');
  }
  applyThemeHint({applyPalette: true});
  const shell = initMultiModalShell({shellHost: true});
  bindThemeStorageSync();

  const originalDestroy = shell?.destroy;
  if(shell && typeof originalDestroy === 'function') {
    shell.destroy = () => {
      if(storageListener) {
        window.removeEventListener('storage', storageListener);
        storageListener = null;
      }
      return originalDestroy();
    };
  }

  return shell;
}

if(typeof document !== 'undefined') {
  if(document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => bootShellHost(), {once: true});
  } else {
    bootShellHost();
  }
}
