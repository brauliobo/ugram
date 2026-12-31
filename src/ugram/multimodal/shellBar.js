import {mountVueRegion} from '@/vue';
import {
  getElectronMultimodalApi,
  getElectronWindowControls
} from '@/ugram/multimodal/constants';
import {isAndroidHost} from '@/ugram/platform/adapters/androidAdapter';
import multimodalController from '@/ugram/multimodal/controller';
import {receiveShareInTelegram} from '@/ugram/multimodal/telegramBridge';
import ShellBar from '@/ugram/multimodal/ShellBar.vue';

const SHELL_STATE_KEY = Symbol.for('ugram.multimodal.shell.state');
const CLEANUP_IDS = [
  'ugram-multimodal-bar',
  'ugram-service-viewport',
  'ugram-account-menu',
  'ugram-bridge-drawer',
  'ugram-multimodal-toast',
  'ugram-multimodal-host'
];

const shellState = globalThis[SHELL_STATE_KEY] || (globalThis[SHELL_STATE_KEY] = {
  mounted: false,
  mountHandle: null,
  hostEl: null,
  cleanups: [],
  adoptedWindowControls: null,
  originalControlsParent: null,
  originalControlsNextSibling: null,
  hmrRevision: 0
});

shellState.hmrRevision = (shellState.hmrRevision || 0) + 1;

function restoreAdoptedWindowControls() {
  const controls = shellState.adoptedWindowControls;
  const parent = shellState.originalControlsParent;
  const nextSibling = shellState.originalControlsNextSibling;
  if(controls && parent && parent.isConnected && controls.parentElement !== parent) {
    if(nextSibling && nextSibling.parentElement === parent) {
      parent.insertBefore(controls, nextSibling);
    } else {
      parent.appendChild(controls);
    }
  }
  shellState.adoptedWindowControls = null;
  shellState.originalControlsParent = null;
  shellState.originalControlsNextSibling = null;
}

function adoptWindowControlsIfNeeded(slotEl) {
  if(!slotEl) return false;
  const isCustomShell = document.documentElement.classList.contains('is-ugram-electron-custom-shell');
  const controlsEl = document.getElementById('ugram-window-controls');
  if(!isCustomShell || !(controlsEl instanceof HTMLElement)) return false;
  if(controlsEl.parentElement === slotEl) return true;
  if(!shellState.adoptedWindowControls) {
    shellState.adoptedWindowControls = controlsEl;
    shellState.originalControlsParent = controlsEl.parentElement;
    shellState.originalControlsNextSibling = controlsEl.nextSibling;
  }
  slotEl.appendChild(controlsEl);
  controlsEl.hidden = false;
  return true;
}

function setExternalModeDomState(isExternal) {
  document.documentElement.classList.toggle('ugram-mode-external-active', isExternal);
  const pageChats = document.getElementById('page-chats');
  if(pageChats) {
    if(isExternal) {
      pageChats.setAttribute('aria-hidden', 'true');
    } else {
      pageChats.removeAttribute('aria-hidden');
    }
  }
}

export function destroyMultiModalShell() {
  while(shellState.cleanups.length) {
    const fn = shellState.cleanups.pop();
    try {
      fn();
    } catch(err) {
      // Ignore cleanup errors
    }
  }
  restoreAdoptedWindowControls();
  if(shellState.mountHandle) {
    try {
      shellState.mountHandle.unmount();
    } catch(err) {
      // Ignore unmount errors
    }
    shellState.mountHandle = null;
  }
  if(shellState.hostEl) {
    shellState.hostEl.remove();
    shellState.hostEl = null;
  }
  for(const id of CLEANUP_IDS) {
    const el = document.getElementById(id);
    if(el) el.remove();
  }
  setExternalModeDomState(false);
  shellState.mounted = false;
}

export function isEmbeddedTelegramView() {
  if(getElectronMultimodalApi()?.isEmbeddedTelegramView) return true;
  try {
    return typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('ugramEmbedded') === '1';
  } catch(err) {
    return false;
  }
}

export function initMultiModalShell(options = {}) {
  destroyMultiModalShell();

  const docEl = document.documentElement;
  const isShellHost = Boolean(options?.shellHost || docEl.classList.contains('is-ugram-shell-host'));

  if(!isShellHost && isEmbeddedTelegramView()) {
    docEl.classList.remove('is-ugram-multimodal', 'is-ugram-multimodal-darwin', 'ugram-mode-external-active');
    const unsubIncoming = multimodalController.onIncomingShare((item) => {
      if(!item || item.target !== 'telegram') return;
      void receiveShareInTelegram(item, item._deliveryOptions || {});
    });
    shellState.cleanups.push(unsubIncoming);
    shellState.mounted = true;
    void multimodalController.init({embeddedTelegram: true});
    return {embedded: true, destroy: destroyMultiModalShell};
  }

  const isAndroid = isAndroidHost();
  if(!isAndroid) {
    docEl.classList.add('is-ugram-multimodal');
  } else {
    docEl.classList.remove('is-ugram-multimodal');
    docEl.classList.add('is-ugram-android-host');
  }
  docEl.classList.toggle('is-ugram-multimodal-darwin', getElectronWindowControls()?.platform === 'darwin');

  const hostEl = document.createElement('div');
  hostEl.id = 'ugram-multimodal-host';
  hostEl.dataset.vueMountOwner = 'ugram-multimodal-shell';
  document.body.appendChild(hostEl);
  shellState.hostEl = hostEl;

  let viewport = null;
  let boundsRafId = 0;
  let boundsDirty = false;

  function syncViewportBounds() {
    if(!viewport) return;
    const snap = multimodalController.getState();
    const needsTelegramBounds = isShellHost || snap.isolatedShell;
    if((!needsTelegramBounds && snap.activeMode === 'telegram') || viewport.hidden) return;
    const rect = viewport.getBoundingClientRect();
    multimodalController.setBounds({x: rect.left, y: rect.top, width: rect.width, height: rect.height});
  }

  function scheduleSyncViewportBounds() {
    if(boundsRafId) {
      boundsDirty = true;
      return;
    }
    syncViewportBounds();
    if(typeof requestAnimationFrame === 'function') {
      boundsRafId = requestAnimationFrame(() => {
        boundsRafId = 0;
        if(boundsDirty) {
          boundsDirty = false;
          syncViewportBounds();
        }
      });
    }
  }

  function onStateSync(nextSnap) {
    setExternalModeDomState(nextSnap.activeMode !== 'telegram');
    if(nextSnap.activeMode !== 'telegram' || isShellHost || nextSnap.isolatedShell) {
      syncViewportBounds();
    }
  }

  shellState.mountHandle = mountVueRegion({
    component: ShellBar,
    target: hostEl,
    props: {isShellHost, onStateSync}
  });

  const bar = document.getElementById('ugram-multimodal-bar');
  viewport = document.getElementById('ugram-service-viewport');
  const accountMenu = document.getElementById('ugram-account-menu');
  const drawer = document.getElementById('ugram-bridge-drawer');
  const toast = document.getElementById('ugram-multimodal-toast');
  const windowControlsSlot = document.getElementById('ugram-multimodal-window-controls-slot');

  if(bar) {
    if(isAndroid) {
      bar.hidden = true;
    } else {
      document.body.prepend(bar);
    }
  }
  if(typeof window !== 'undefined') {
    window.__ugramToggleBridgeDrawer = (force) => {
      multimodalController.toggleBridgeDrawer(force);
    };
    shellState.cleanups.push(() => {
      delete window.__ugramToggleBridgeDrawer;
    });
  }
  const pageChats = document.getElementById('page-chats');
  if(viewport && pageChats && pageChats.parentElement === document.body) {
    pageChats.insertAdjacentElement('afterend', viewport);
  }

  adoptWindowControlsIfNeeded(windowControlsSlot);
  if(typeof MutationObserver === 'function') {
    const classObserver = new MutationObserver(() => adoptWindowControlsIfNeeded(windowControlsSlot));
    classObserver.observe(docEl, {attributes: true, attributeFilter: ['class']});
    shellState.cleanups.push(() => classObserver.disconnect());
  }

  shellState.cleanups.push(() => {
    if(boundsRafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(boundsRafId);
    boundsRafId = 0;
    boundsDirty = false;
  });

  if(viewport && typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => scheduleSyncViewportBounds());
    ro.observe(viewport);
    shellState.cleanups.push(() => ro.disconnect());
  }
  const onWindowResize = () => scheduleSyncViewportBounds();
  window.addEventListener('resize', onWindowResize);
  shellState.cleanups.push(() => window.removeEventListener('resize', onWindowResize));

  if(!isShellHost) {
    const unsubIncoming = multimodalController.onIncomingShare((item) => {
      if(!item || item.target !== 'telegram') return;
      void receiveShareInTelegram(item, item._deliveryOptions || {});
    });
    shellState.cleanups.push(unsubIncoming);
  }

  shellState.mounted = true;
  onStateSync(multimodalController.getState());
  void multimodalController.init({shellHost: isShellHost});

  return {bar, viewport, accountMenu, drawer, toast, destroy: destroyMultiModalShell};
}

export default initMultiModalShell;

if(import.meta.hot) {
  import.meta.hot.accept((newMod) => {
    if(newMod?.initMultiModalShell && shellState.mounted) {
      newMod.initMultiModalShell();
    }
  });
}
