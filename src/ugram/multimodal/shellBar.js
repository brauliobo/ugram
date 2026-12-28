import {copyTextToClipboard as copyViaClipboard} from '@helpers/clipboard';
import {
  MULTIMODAL_MODES,
  composeShareText,
  getElectronMultimodalApi,
  getElectronWindowControls,
  getModeMeta
} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';
import {
  blobToDataUrl,
  receiveShareInTelegram
} from '@/ugram/multimodal/telegramBridge';

const SHELL_STATE_KEY = Symbol.for('ugram.multimodal.shell.state');
const SVG_NS = 'http://www.w3.org/2000/svg';

const shellState = globalThis[SHELL_STATE_KEY] || (globalThis[SHELL_STATE_KEY] = {
  mounted: false,
  cleanups: [],
  adoptedWindowControls: null,
  originalControlsParent: null,
  originalControlsNextSibling: null,
  pendingFiles: [],
  hmrRevision: 0
});

shellState.hmrRevision = (shellState.hmrRevision || 0) + 1;

function createSvgIcon(paths, viewBox = '0 0 24 24', className = 'ugram-multimodal-icon') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  for(const def of paths) {
    const el = document.createElementNS(SVG_NS, def.tag || 'path');
    for(const [k, v] of Object.entries(def)) {
      if(k !== 'tag') {
        el.setAttribute(k, String(v));
      }
    }
    svg.appendChild(el);
  }
  return svg;
}

function createPlatformIcon(modeId) {
  if(modeId === 'telegram') {
    return createSvgIcon([
      {
        d: 'M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z',
        fill: 'currentColor'
      }
    ], '0 0 24 24', 'ugram-multimodal-icon ugram-multimodal-icon--telegram');
  }
  if(modeId === 'x') {
    return createSvgIcon([
      {
        d: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
        fill: 'currentColor'
      }
    ], '0 0 24 24', 'ugram-multimodal-icon ugram-multimodal-icon--x');
  }
  if(modeId === 'reddit') {
    return createSvgIcon([
      {
        d: 'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm5.8 11.33c.04.22.06.45.06.67 0 2.58-2.63 4.67-5.86 4.67s-5.86-2.09-5.86-4.67c0-.22.02-.45.06-.67a1.48 1.48 0 0 1-.66-1.23 1.5 1.5 0 0 1 2.52-1.1 7.12 7.12 0 0 1 3.63-1.15l.69-3.24a.36.36 0 0 1 .43-.28l2.29.49a1.08 1.08 0 1 1-.14.68l-2.02-.43-.59 2.78a7.08 7.08 0 0 1 3.59 1.15 1.5 1.5 0 1 1 1.86 2.33zM9.67 12.67a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm4.66 0a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm-4.53 3.43a.36.36 0 0 0 .02.51c.64.59 1.54.84 2.18.84s1.54-.25 2.18-.84a.36.36 0 1 0-.49-.53c-.48.44-1.17.65-1.69.65s-1.21-.21-1.69-.65a.36.36 0 0 0-.51.02z',
        fill: 'currentColor'
      }
    ], '0 0 24 24', 'ugram-multimodal-icon ugram-multimodal-icon--reddit');
  }
  return createSvgIcon([
    {
      d: 'M12.031 2C6.508 2 2.016 6.492 2.016 12.015c0 1.765.462 3.489 1.339 5.008L2 22l5.106-1.339a9.975 9.975 0 0 0 4.925 1.298h.004c5.522 0 10.015-4.492 10.015-10.015A9.953 9.953 0 0 0 19.12 4.93 9.95 9.95 0 0 0 12.031 2zm5.812 14.139c-.245.69-1.428 1.318-1.976 1.402-.505.076-1.143.108-1.844-.115-.425-.135-.97-.316-1.668-.618-2.936-1.268-4.853-4.225-5-4.42-.147-.195-1.193-1.588-1.193-3.03 0-1.442.755-2.15 1.023-2.443.268-.293.585-.366.78-.366.195 0 .39.002.561.01.18.009.422-.068.66.504.244.586.83 2.028.903 2.174.073.147.122.318.024.513-.097.195-.146.318-.293.489-.146.17-.308.381-.439.512-.147.147-.3.306-.129.6.171.293.76 1.253 1.632 2.03 1.121.999 2.066 1.309 2.359 1.456.293.146.464.122.635-.073.17-.196.732-.855.928-1.148.195-.293.39-.244.659-.146.268.097 1.708.806 2 .952.293.147.488.22.561.342.074.122.074.708-.171 1.398z',
      fill: 'currentColor'
    }
  ], '0 0 24 24', 'ugram-multimodal-icon ugram-multimodal-icon--whatsapp');
}

function createActionIcon(name) {
  const icons = {
    back: [{d: 'M15 18l-6-6 6-6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}],
    forward: [{d: 'M9 18l6-6-6-6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}],
    reload: [
      {d: 'M21 12a9 9 0 1 1-2.64-6.36', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round'},
      {d: 'M21 3v6h-6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}
    ],
    external: [
      {d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'},
      {d: 'M15 3h6v6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'},
      {d: 'M10 14L21 3', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}
    ],
    bridge: [
      {d: 'M4 12h16', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round'},
      {d: 'M14 6l6 6-6 6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'},
      {d: 'M10 6l-6 6 6 6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}
    ],
    close: [
      {d: 'M18 6L6 18M6 6l12 12', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round'}
    ],
    user: [
      {d: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'},
      {tag: 'circle', cx: '12', cy: '7', r: '4', fill: 'none', stroke: 'currentColor', 'stroke-width': '2'}
    ],
    chevron: [
      {d: 'M6 9l6 6 6-6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}
    ],
    plus: [
      {d: 'M12 5v14M5 12h14', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round'}
    ],
    edit: [
      {d: 'M12 20h9', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round'},
      {d: 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}
    ],
    trash: [
      {d: 'M3 6h18', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round'},
      {d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'},
      {d: 'M10 11v6M14 11v6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round'}
    ]
  };
  return createSvgIcon(icons[name] || icons.bridge, '0 0 24 24', `ugram-multimodal-icon ugram-multimodal-icon--${name}`);
}

function createButton({className, label, title, attrs = {}, icon = null}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  if(className) btn.className = className;
  if(title) btn.title = title;
  for(const [k, v] of Object.entries(attrs)) {
    btn.setAttribute(k, String(v));
  }
  if(icon) {
    btn.appendChild(icon);
  }
  if(label) {
    const span = document.createElement('span');
    span.textContent = label;
    btn.appendChild(span);
  }
  return btn;
}

function formatRelativeTime(timestamp) {
  if(!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if(diffSec < 60) return 'just now';
  if(diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if(diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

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
  if(!isCustomShell || !(controlsEl instanceof HTMLElement)) {
    return false;
  }
  if(controlsEl.parentElement === slotEl) {
    return true;
  }
  if(!shellState.adoptedWindowControls) {
    shellState.adoptedWindowControls = controlsEl;
    shellState.originalControlsParent = controlsEl.parentElement;
    shellState.originalControlsNextSibling = controlsEl.nextSibling;
  }
  slotEl.appendChild(controlsEl);
  controlsEl.hidden = false;
  return true;
}

function copyTextToClipboard(text) {
  if(!text) return Promise.resolve(false);
  return copyViaClipboard(text, undefined, {rethrow: true}).then(() => true, () => false);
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

  const ids = [
    'ugram-multimodal-bar',
    'ugram-service-viewport',
    'ugram-account-menu',
    'ugram-bridge-drawer',
    'ugram-multimodal-toast'
  ];
  for(const id of ids) {
    const el = document.getElementById(id);
    if(el) el.remove();
  }

  setExternalModeDomState(false);
  shellState.mounted = false;
}

export function isEmbeddedTelegramView() {
  if(getElectronMultimodalApi()?.isEmbeddedTelegramView) {
    return true;
  }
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
    return {
      embedded: true,
      destroy: destroyMultiModalShell
    };
  }

  docEl.classList.add('is-ugram-multimodal');
  const platform = getElectronWindowControls()?.platform;
  if(platform === 'darwin') {
    docEl.classList.add('is-ugram-multimodal-darwin');
  } else {
    docEl.classList.remove('is-ugram-multimodal-darwin');
  }

  // 1. Top Shell Bar
  const bar = document.createElement('header');
  bar.id = 'ugram-multimodal-bar';
  bar.className = 'ugram-multimodal-bar';
  bar.setAttribute('role', 'banner');

  const tabsNav = document.createElement('nav');
  tabsNav.className = 'ugram-multimodal-tabs';
  tabsNav.setAttribute('role', 'tablist');
  tabsNav.setAttribute('aria-label', 'Workspaces');

  const tabButtons = new Map();
  for(const mode of MULTIMODAL_MODES) {
    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.className = `ugram-multimodal-tab ugram-multimodal-tab--${mode.id}`;
    tabBtn.dataset.ugramMode = mode.id;
    tabBtn.setAttribute('role', 'tab');
    tabBtn.setAttribute('aria-selected', 'false');
    tabBtn.title = `${mode.label} (${mode.shortcut})`;

    tabBtn.appendChild(createPlatformIcon(mode.id));
    const labelSpan = document.createElement('span');
    labelSpan.className = 'ugram-multimodal-tab__label';
    labelSpan.textContent = mode.label;
    tabBtn.appendChild(labelSpan);

    const badgeSpan = document.createElement('span');
    badgeSpan.className = 'ugram-multimodal-tab__badge';
    badgeSpan.hidden = true;
    tabBtn.appendChild(badgeSpan);

    tabBtn.addEventListener('click', () => {
      void multimodalController.switchMode(mode.id);
    });

    tabsNav.appendChild(tabBtn);
    tabButtons.set(mode.id, {button: tabBtn, badge: badgeSpan});
  }

  // Middle navigation controls + URL pill + drag spacer
  const middleWrap = document.createElement('div');
  middleWrap.className = 'ugram-multimodal-middle';

  const navGroup = document.createElement('div');
  navGroup.className = 'ugram-multimodal-nav';
  navGroup.hidden = true;

  const backBtn = createButton({
    className: 'ugram-multimodal-nav-btn',
    title: 'Back',
    attrs: {'data-ugram-nav': 'back', 'aria-label': 'Back'},
    icon: createActionIcon('back')
  });
  const forwardBtn = createButton({
    className: 'ugram-multimodal-nav-btn',
    title: 'Forward',
    attrs: {'data-ugram-nav': 'forward', 'aria-label': 'Forward'},
    icon: createActionIcon('forward')
  });
  const reloadBtn = createButton({
    className: 'ugram-multimodal-nav-btn',
    title: 'Reload',
    attrs: {'data-ugram-nav': 'reload', 'aria-label': 'Reload'},
    icon: createActionIcon('reload')
  });
  const externalBtn = createButton({
    className: 'ugram-multimodal-nav-btn',
    title: 'Open in Browser',
    attrs: {'data-ugram-nav': 'open-external', 'aria-label': 'Open in Browser'},
    icon: createActionIcon('external')
  });
  const urlPill = document.createElement('span');
  urlPill.className = 'ugram-multimodal-url-pill';

  backBtn.addEventListener('click', () => void multimodalController.goBack());
  forwardBtn.addEventListener('click', () => void multimodalController.goForward());
  reloadBtn.addEventListener('click', () => void multimodalController.reload());
  externalBtn.addEventListener('click', () => void multimodalController.openExternalView());

  // Account Switcher button (shown on Telegram, X, WhatsApp, Reddit)
  const accountBtn = document.createElement('button');
  accountBtn.type = 'button';
  accountBtn.id = 'ugram-account-switcher-btn';
  accountBtn.className = 'ugram-multimodal-account-btn';
  accountBtn.title = 'Switch or manage accounts';
  accountBtn.setAttribute('data-ugram-account-switcher', '');
  accountBtn.setAttribute('aria-haspopup', 'menu');
  accountBtn.setAttribute('aria-expanded', 'false');
  accountBtn.appendChild(createActionIcon('user'));

  const accountBtnLabel = document.createElement('span');
  accountBtnLabel.className = 'ugram-multimodal-account-btn__label';
  accountBtnLabel.textContent = 'Account 1';
  accountBtn.appendChild(accountBtnLabel);

  const accountBtnCount = document.createElement('span');
  accountBtnCount.className = 'ugram-multimodal-account-btn__count';
  accountBtnCount.hidden = true;
  accountBtn.appendChild(accountBtnCount);

  accountBtn.appendChild(createActionIcon('chevron'));

  accountBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    multimodalController.toggleAccountMenu();
  });

  navGroup.append(backBtn, forwardBtn, reloadBtn, externalBtn, urlPill);

  const dragSpacer = document.createElement('div');
  dragSpacer.className = 'ugram-multimodal-drag-spacer';
  dragSpacer.setAttribute('data-ugram-window-drag-region', '');
  dragSpacer.addEventListener('dblclick', () => {
    getElectronWindowControls()?.toggleMaximize?.();
  });

  middleWrap.append(accountBtn, navGroup, dragSpacer);

  // Right controls: Bridge button + window controls slot
  const rightWrap = document.createElement('div');
  rightWrap.className = 'ugram-multimodal-right';

  const bridgeBtn = document.createElement('button');
  bridgeBtn.type = 'button';
  bridgeBtn.id = 'ugram-bridge-toggle-btn';
  bridgeBtn.className = 'ugram-multimodal-bridge-btn';
  bridgeBtn.title = 'Share Bridge (Ctrl+Shift+B)';
  bridgeBtn.setAttribute('aria-expanded', 'false');
  bridgeBtn.appendChild(createActionIcon('bridge'));

  const bridgeBtnLabel = document.createElement('span');
  bridgeBtnLabel.className = 'ugram-multimodal-bridge-btn__label';
  bridgeBtnLabel.textContent = 'Bridge';
  bridgeBtn.appendChild(bridgeBtnLabel);

  const bridgeBtnBadge = document.createElement('span');
  bridgeBtnBadge.className = 'ugram-multimodal-bridge-btn__badge';
  bridgeBtnBadge.hidden = true;
  bridgeBtn.appendChild(bridgeBtnBadge);

  bridgeBtn.addEventListener('click', () => {
    multimodalController.toggleBridge();
  });

  const windowControlsSlot = document.createElement('div');
  windowControlsSlot.id = 'ugram-multimodal-window-controls-slot';
  windowControlsSlot.className = 'ugram-multimodal-window-controls-slot';

  rightWrap.append(bridgeBtn, windowControlsSlot);
  bar.append(tabsNav, middleWrap, rightWrap);

  // 2. External Service Viewport (X / WhatsApp / Reddit)
  const viewport = document.createElement('section');
  viewport.id = 'ugram-service-viewport';
  viewport.className = 'ugram-service-viewport';
  viewport.hidden = true;

  // 2.5. Account Switcher Popover Menu
  const accountMenu = document.createElement('div');
  accountMenu.id = 'ugram-account-menu';
  accountMenu.className = 'ugram-account-menu';
  accountMenu.setAttribute('role', 'menu');
  accountMenu.setAttribute('aria-label', 'Platform Accounts');
  accountMenu.hidden = true;

  const accountMenuHeader = document.createElement('div');
  accountMenuHeader.className = 'ugram-account-menu__header';
  const accountMenuTitle = document.createElement('span');
  accountMenuTitle.className = 'ugram-account-menu__title';
  accountMenuTitle.textContent = 'Accounts';
  const accountMenuCloseBtn = createButton({
    className: 'ugram-bridge-btn ugram-bridge-btn--icon',
    title: 'Close Accounts Menu',
    attrs: {'data-account-action': 'close', 'aria-label': 'Close Accounts Menu'},
    icon: createActionIcon('close')
  });
  accountMenuCloseBtn.addEventListener('click', () => multimodalController.closeAccountMenu());
  accountMenuHeader.append(accountMenuTitle, accountMenuCloseBtn);

  const accountMenuList = document.createElement('div');
  accountMenuList.className = 'ugram-account-menu__list';

  const accountMenuFooter = document.createElement('div');
  accountMenuFooter.className = 'ugram-account-menu__footer';
  const addAccountBtn = createButton({
    className: 'ugram-account-menu__add',
    label: 'Add Account',
    attrs: {'data-account-action': 'add'},
    icon: createActionIcon('plus')
  });
  accountMenuFooter.appendChild(addAccountBtn);
  accountMenu.append(accountMenuHeader, accountMenuList, accountMenuFooter);

  let editingAccountId = null;

  addAccountBtn.addEventListener('click', async() => {
    const snap = multimodalController.getState();
    editingAccountId = null;
    try {
      const added = await multimodalController.addAccount(snap.activeMode);
      multimodalController.closeAccountMenu();
      multimodalController.showToast(`Added ${added?.label || 'new account'} on ${getModeMeta(snap.activeMode).label}`);
    } catch(err) {
      multimodalController.showToast(err?.message || 'Failed to add account', 'warn');
    }
  });

  const onDocumentClick = (event) => {
    if(accountMenu.hidden) return;
    const target = event.target;
    if(target instanceof Node && (accountMenu.contains(target) || accountBtn.contains(target))) {
      return;
    }
    editingAccountId = null;
    multimodalController.closeAccountMenu();
  };
  const onDocumentKeyDown = (event) => {
    if(event.key === 'Escape' && !accountMenu.hidden) {
      if(editingAccountId) {
        editingAccountId = null;
        renderAccountMenu(multimodalController.getState(), true);
        return;
      }
      multimodalController.closeAccountMenu();
    }
  };
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('keydown', onDocumentKeyDown);
  shellState.cleanups.push(() => {
    document.removeEventListener('click', onDocumentClick);
    document.removeEventListener('keydown', onDocumentKeyDown);
  });

  // 3. Bridge Drawer
  const drawer = document.createElement('aside');
  drawer.id = 'ugram-bridge-drawer';
  drawer.className = 'ugram-bridge-drawer';
  drawer.hidden = true;
  drawer.setAttribute('aria-label', 'Share Bridge');

  const drawerHeader = document.createElement('div');
  drawerHeader.className = 'ugram-bridge-drawer__header';

  const drawerTitleWrap = document.createElement('div');
  drawerTitleWrap.className = 'ugram-bridge-drawer__title-wrap';
  const drawerTitle = document.createElement('h2');
  drawerTitle.className = 'ugram-bridge-drawer__title';
  drawerTitle.textContent = 'Share Bridge';
  const drawerCount = document.createElement('span');
  drawerCount.className = 'ugram-bridge-drawer__count';
  drawerCount.textContent = '0';
  drawerTitleWrap.append(drawerTitle, drawerCount);

  const drawerHeaderActions = document.createElement('div');
  drawerHeaderActions.className = 'ugram-bridge-drawer__header-actions';
  const clearBtn = createButton({
    className: 'ugram-bridge-btn ugram-bridge-btn--ghost',
    label: 'Clear',
    attrs: {'data-bridge-action': 'clear'}
  });
  const closeDrawerBtn = createButton({
    className: 'ugram-bridge-btn ugram-bridge-btn--icon',
    title: 'Close Share Bridge',
    attrs: {'data-bridge-action': 'close', 'aria-label': 'Close Share Bridge'},
    icon: createActionIcon('close')
  });
  clearBtn.addEventListener('click', () => void multimodalController.clearHistory());
  closeDrawerBtn.addEventListener('click', () => multimodalController.closeBridge());
  drawerHeaderActions.append(clearBtn, closeDrawerBtn);
  drawerHeader.append(drawerTitleWrap, drawerHeaderActions);

  // Composer
  const composer = document.createElement('div');
  composer.className = 'ugram-bridge-composer';

  const sourceRow = document.createElement('div');
  sourceRow.className = 'ugram-bridge-composer__row';
  const sourceLabel = document.createElement('label');
  sourceLabel.className = 'ugram-bridge-composer__label';
  sourceLabel.textContent = 'Source';
  const sourceSelect = document.createElement('select');
  sourceSelect.className = 'ugram-bridge-composer__select';
  sourceSelect.dataset.bridgeField = 'source';
  for(const mode of MULTIMODAL_MODES) {
    const opt = document.createElement('option');
    opt.value = mode.id;
    opt.textContent = mode.label;
    sourceSelect.appendChild(opt);
  }
  sourceRow.append(sourceLabel, sourceSelect);

  const textArea = document.createElement('textarea');
  textArea.className = 'ugram-bridge-composer__textarea';
  textArea.dataset.bridgeField = 'text';
  textArea.rows = 3;
  textArea.placeholder = 'Write or paste text/images to bridge across Telegram, X, WhatsApp, and Reddit…';

  const urlInput = document.createElement('input');
  urlInput.type = 'url';
  urlInput.className = 'ugram-bridge-composer__input';
  urlInput.dataset.bridgeField = 'url';
  urlInput.placeholder = 'Optional link URL (https://…)';

  const fileRow = document.createElement('div');
  fileRow.className = 'ugram-bridge-composer__files';
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.multiple = true;
  fileInput.hidden = true;
  fileInput.dataset.bridgeField = 'files';

  const attachBtn = createButton({
    className: 'ugram-bridge-btn ugram-bridge-btn--subtle',
    label: 'Attach files',
    attrs: {'data-bridge-action': 'attach'}
  });
  attachBtn.addEventListener('click', () => fileInput.click());

  const fileChips = document.createElement('div');
  fileChips.className = 'ugram-bridge-composer__file-chips';

  function renderPendingFiles() {
    fileChips.replaceChildren();
    shellState.pendingFiles.forEach((fileObj, idx) => {
      const chip = document.createElement('span');
      chip.className = 'ugram-bridge-file-chip';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = fileObj.name;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ugram-bridge-file-chip__remove';
      removeBtn.textContent = '×';
      removeBtn.setAttribute('aria-label', `Remove ${fileObj.name}`);
      removeBtn.addEventListener('click', () => {
        shellState.pendingFiles.splice(idx, 1);
        renderPendingFiles();
      });
      chip.append(nameSpan, removeBtn);
      fileChips.appendChild(chip);
    });
  }

  async function ingestBrowserFiles(fileList) {
    if(!fileList || !fileList.length) return;
    for(const file of Array.from(fileList)) {
      const dataUrl = await blobToDataUrl(file, file.type || 'application/octet-stream');
      if(dataUrl) {
        shellState.pendingFiles.push({
          name: file.name || `pasted-${Date.now()}`,
          mime: file.type || 'application/octet-stream',
          dataUrl,
          size: file.size || 0
        });
      }
    }
    renderPendingFiles();
  }

  fileInput.addEventListener('change', () => {
    void ingestBrowserFiles(fileInput.files);
    fileInput.value = '';
  });

  textArea.addEventListener('paste', (event) => {
    const pastedFiles = event.clipboardData?.files;
    if(pastedFiles && pastedFiles.length) {
      void ingestBrowserFiles(pastedFiles);
    }
  });

  fileRow.append(attachBtn, fileInput, fileChips);

  const targetsRow = document.createElement('div');
  targetsRow.className = 'ugram-bridge-composer__targets';

  async function submitComposer(target) {
    const text = textArea.value.trim();
    const url = urlInput.value.trim();
    const files = shellState.pendingFiles.slice();
    if(!text && !url && !files.length) {
      multimodalController.showToast('Add text, a URL, or a file to share', 'warn');
      return;
    }
    const source = sourceSelect.value || multimodalController.getState().activeMode || 'telegram';
    const item = await multimodalController.share({
      source,
      target,
      text,
      url,
      files,
      switchTab: target !== 'telegram' || multimodalController.getState().activeMode !== 'telegram',
      openIntent: !multimodalController.getState().isElectronMultimodal && target !== 'telegram'
    });
    textArea.value = '';
    urlInput.value = '';
    shellState.pendingFiles = [];
    renderPendingFiles();
    return item;
  }

  for(const mode of MULTIMODAL_MODES) {
    const sendBtn = createButton({
      className: `ugram-bridge-btn ugram-bridge-btn--target ugram-bridge-btn--${mode.id}`,
      label: `Send to ${mode.label}`,
      attrs: {'data-bridge-send': mode.id}
    });
    sendBtn.addEventListener('click', () => void submitComposer(mode.id));
    targetsRow.appendChild(sendBtn);
  }

  composer.append(sourceRow, textArea, urlInput, fileRow, targetsRow);

  // Recent items feed
  const feedSection = document.createElement('div');
  feedSection.className = 'ugram-bridge-feed-section';
  const feedHeading = document.createElement('h3');
  feedHeading.className = 'ugram-bridge-feed-section__heading';
  feedHeading.textContent = 'Recent Bridge Items';
  const feedList = document.createElement('div');
  feedList.className = 'ugram-bridge-feed';
  feedSection.append(feedHeading, feedList);

  drawer.append(drawerHeader, composer, feedSection);

  // 4. Toast Notification Pill
  const toastEl = document.createElement('div');
  toastEl.id = 'ugram-multimodal-toast';
  toastEl.className = 'ugram-multimodal-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  toastEl.hidden = true;

  // Mount in DOM cleanly without disturbing #page-chats
  document.body.prepend(bar);
  const pageChats = document.getElementById('page-chats');
  if(pageChats && pageChats.parentElement === document.body) {
    pageChats.insertAdjacentElement('afterend', viewport);
  } else {
    document.body.appendChild(viewport);
  }
  document.body.appendChild(accountMenu);
  document.body.appendChild(drawer);
  document.body.appendChild(toastEl);

  // Adopt Electron window controls now and if class toggles later
  adoptWindowControlsIfNeeded(windowControlsSlot);
  if(typeof MutationObserver === 'function') {
    const classObserver = new MutationObserver(() => {
      adoptWindowControlsIfNeeded(windowControlsSlot);
    });
    classObserver.observe(docEl, {attributes: true, attributeFilter: ['class']});
    shellState.cleanups.push(() => classObserver.disconnect());
  }

  // Track viewport bounds for Electron WebContentsView
  function syncViewportBounds() {
    const snap = multimodalController.getState();
    const needsTelegramBounds = isShellHost || snap.isolatedShell;
    if((!needsTelegramBounds && snap.activeMode === 'telegram') || viewport.hidden) {
      return;
    }
    const rect = viewport.getBoundingClientRect();
    multimodalController.setBounds({
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height
    });
  }

  let boundsRafId = 0;
  let boundsDirty = false;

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

  shellState.cleanups.push(() => {
    if(boundsRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(boundsRafId);
    }
    boundsRafId = 0;
    boundsDirty = false;
  });

  if(typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      scheduleSyncViewportBounds();
    });
    ro.observe(viewport);
    shellState.cleanups.push(() => ro.disconnect());
  }
  const onWindowResize = () => scheduleSyncViewportBounds();
  window.addEventListener('resize', onWindowResize);
  shellState.cleanups.push(() => window.removeEventListener('resize', onWindowResize));

  // Renderers
  let lastRenderedViewportKey = '';
  let lastRenderedFeedKey = '';
  let lastRenderedCompanionFeedKey = '';
  let lastRenderedAccountMenuKey = '';
  const prevTabState = new Map();
  const prevUiState = {
    isExternal: null,
    backDisabled: null,
    forwardDisabled: null,
    urlText: null,
    urlTitle: null,
    accountLabel: null,
    accountTitle: null,
    accountCountHidden: null,
    accountCountText: null,
    accountMenuOpen: null,
    bridgeOpen: null,
    bridgeCountText: null,
    bridgeBadgeHidden: null,
    drawerCountText: null,
    clearDisabled: null,
    toastHidden: null,
    toastText: null,
    toastKind: null
  };

  function positionAccountMenu() {
    const rect = accountBtn.getBoundingClientRect?.();
    if(rect && rect.width > 0) {
      const maxLeft = Math.max(8, (window.innerWidth || 1024) - 296);
      accountMenu.style.left = `${Math.max(8, Math.min(Math.round(rect.left), maxLeft))}px`;
    }
  }

  function renderAccountMenu(snap, force = false) {
    const mode = snap.activeMode;
    if(!snap.accountMenuOpen) {
      return;
    }

    const viewInfo = snap.views[mode] || {};
    const accounts = Array.isArray(viewInfo.accounts) ? viewInfo.accounts : [];
    const activeAccountId = viewInfo.activeAccountId || (mode === 'telegram' ? '1' : 'default');
    const canAddAccount = mode === 'telegram' ? viewInfo.canAddAccount !== false : true;
    const menuKey = `${mode}:${activeAccountId}:${editingAccountId || ''}:${canAddAccount ? 1 : 0}:${accounts.map((a) => `${a.id}|${a.label}|${a.subtitle || ''}|${a.unreadCount || 0}|${a.active ? 1 : 0}|${a.renamable === false ? 0 : 1}|${a.removable === false ? 0 : 1}`).join(';')}`;

    if(!force && lastRenderedAccountMenuKey === menuKey) {
      return;
    }
    lastRenderedAccountMenuKey = menuKey;

    accountMenuTitle.textContent = `${getModeMeta(mode).label} Accounts`;
    accountMenuFooter.hidden = !canAddAccount;
    accountMenuList.replaceChildren();

    for(const acc of accounts) {
      const row = document.createElement('div');
      row.className = 'ugram-account-item';
      row.dataset.accountId = acc.id;
      const isActive = acc.id === activeAccountId;
      const isRenamable = acc.renamable !== false;
      const isRemovable = acc.removable !== false && acc.id !== 'default' && !acc.isDefault;
      if(isActive) {
        row.classList.add('is-active');
      }

      if(editingAccountId === acc.id && isRenamable) {
        const form = document.createElement('form');
        form.className = 'ugram-account-item__rename-form';
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 40;
        input.value = acc.label;
        input.className = 'ugram-account-item__input';
        input.setAttribute('data-account-rename-input', acc.id);
        input.setAttribute('aria-label', 'Account name');

        const saveBtn = createButton({
          className: 'ugram-bridge-btn ugram-bridge-btn--mini ugram-bridge-btn--primary',
          label: 'Save',
          attrs: {'data-account-action': 'rename-save', 'data-account-id': acc.id}
        });
        saveBtn.type = 'submit';

        const cancelBtn = createButton({
          className: 'ugram-bridge-btn ugram-bridge-btn--mini ugram-bridge-btn--ghost',
          label: 'Cancel',
          attrs: {'data-account-action': 'rename-cancel', 'data-account-id': acc.id}
        });
        cancelBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          editingAccountId = null;
          renderAccountMenu(multimodalController.getState(), true);
        });

        form.addEventListener('submit', async(event) => {
          event.preventDefault();
          event.stopPropagation();
          const nextLabel = input.value.trim();
          if(!nextLabel) {
            multimodalController.showToast('Account name cannot be empty', 'warn');
            return;
          }
          try {
            await multimodalController.renameAccount(mode, acc.id, nextLabel);
            editingAccountId = null;
            renderAccountMenu(multimodalController.getState(), true);
          } catch(err) {
            multimodalController.showToast(err?.message || 'Failed to rename account', 'warn');
          }
        });

        form.append(input, saveBtn, cancelBtn);
        row.appendChild(form);
        accountMenuList.appendChild(row);
        queueMicrotask(() => {
          input.focus();
          input.select?.();
        });
        continue;
      }

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'ugram-account-item__select';
      selectBtn.setAttribute('role', 'menuitemradio');
      selectBtn.setAttribute('aria-checked', isActive ? 'true' : 'false');
      selectBtn.setAttribute('data-account-action', 'switch');
      selectBtn.setAttribute('data-account-id', acc.id);

      const dot = document.createElement('span');
      dot.className = 'ugram-account-item__dot';
      selectBtn.appendChild(dot);

      const labelSpan = document.createElement('span');
      labelSpan.className = 'ugram-account-item__label';
      labelSpan.textContent = acc.label;
      selectBtn.appendChild(labelSpan);

      if(acc.subtitle) {
        selectBtn.title = `${acc.label} (${acc.subtitle})`;
        const subtitleSpan = document.createElement('span');
        subtitleSpan.className = 'ugram-account-item__subtitle';
        subtitleSpan.textContent = acc.subtitle;
        subtitleSpan.style.opacity = '0.6';
        subtitleSpan.style.fontSize = '11px';
        subtitleSpan.style.flexShrink = '0';
        subtitleSpan.style.maxWidth = '96px';
        subtitleSpan.style.overflow = 'hidden';
        subtitleSpan.style.textOverflow = 'ellipsis';
        subtitleSpan.style.whiteSpace = 'nowrap';
        selectBtn.appendChild(subtitleSpan);
      } else {
        selectBtn.title = acc.label;
      }

      const unread = Number(acc.unreadCount) || 0;
      if(unread > 0) {
        const badge = document.createElement('span');
        badge.className = 'ugram-account-item__badge';
        badge.textContent = unread > 99 ? '99+' : String(unread);
        selectBtn.appendChild(badge);
      }

      selectBtn.addEventListener('click', async(event) => {
        event.stopPropagation();
        editingAccountId = null;
        try {
          await multimodalController.switchAccount(mode, acc.id);
          multimodalController.closeAccountMenu();
        } catch(err) {
          multimodalController.showToast(err?.message || 'Failed to switch account', 'warn');
        }
      });

      if(isRenamable || isRemovable) {
        const actions = document.createElement('div');
        actions.className = 'ugram-account-item__actions';

        if(isRenamable) {
          const renameBtn = createButton({
            className: 'ugram-account-item__action',
            title: `Rename ${acc.label}`,
            attrs: {'data-account-action': 'rename', 'data-account-id': acc.id, 'aria-label': `Rename ${acc.label}`},
            icon: createActionIcon('edit')
          });
          renameBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            editingAccountId = acc.id;
            renderAccountMenu(multimodalController.getState(), true);
          });
          actions.appendChild(renameBtn);
        }

        if(isRemovable) {
          const removeBtn = createButton({
            className: 'ugram-account-item__action ugram-account-item__action--danger',
            title: `Remove ${acc.label}`,
            attrs: {'data-account-action': 'remove', 'data-account-id': acc.id, 'aria-label': `Remove ${acc.label}`},
            icon: createActionIcon('trash')
          });
          removeBtn.addEventListener('click', async(event) => {
            event.stopPropagation();
            try {
              await multimodalController.removeAccount(mode, acc.id);
              multimodalController.showToast(`Removed ${acc.label}`);
            } catch(err) {
              multimodalController.showToast(err?.message || 'Failed to remove account', 'warn');
            }
          });
          actions.appendChild(removeBtn);
        }

        row.append(selectBtn, actions);
      } else {
        row.appendChild(selectBtn);
      }
      accountMenuList.appendChild(row);
    }
  }

  function renderFeedItems(container, history, compact = false) {
    container.replaceChildren();
    if(!history.length) {
      const empty = document.createElement('p');
      empty.className = 'ugram-bridge-feed__empty';
      empty.textContent = 'No shared items yet. Share a Telegram message or compose above.';
      container.appendChild(empty);
      return;
    }

    const items = compact ? history.slice(0, 5) : history;
    const hasActiveTelegramChat = Boolean(window.appImManager?.chat?.peerId);

    for(const item of items) {
      const card = document.createElement('article');
      card.className = 'ugram-bridge-card';
      card.dataset.shareId = item.id;

      const metaRow = document.createElement('div');
      metaRow.className = 'ugram-bridge-card__meta';
      const routeBadge = document.createElement('span');
      routeBadge.className = 'ugram-bridge-card__route';
      routeBadge.textContent = `${getModeMeta(item.source).label} → ${getModeMeta(item.target).label}`;
      const timeSpan = document.createElement('span');
      timeSpan.className = 'ugram-bridge-card__time';
      timeSpan.textContent = formatRelativeTime(item.createdAt);
      metaRow.append(routeBadge, timeSpan);
      card.appendChild(metaRow);

      if(item.author || item.title) {
        const authorEl = document.createElement('div');
        authorEl.className = 'ugram-bridge-card__author';
        authorEl.textContent = item.author || item.title;
        card.appendChild(authorEl);
      }

      if(item.text) {
        const textEl = document.createElement('p');
        textEl.className = 'ugram-bridge-card__text';
        textEl.textContent = item.text;
        card.appendChild(textEl);
      }

      if(item.url) {
        const urlEl = document.createElement('a');
        urlEl.className = 'ugram-bridge-card__url';
        urlEl.href = item.url;
        urlEl.target = '_blank';
        urlEl.rel = 'noopener noreferrer';
        urlEl.textContent = item.url;
        card.appendChild(urlEl);
      }

      if(Array.isArray(item.files) && item.files.length) {
        const thumbs = document.createElement('div');
        thumbs.className = 'ugram-bridge-card__thumbs';
        for(const f of item.files.slice(0, 4)) {
          if(f.dataUrl && f.mime && f.mime.startsWith('image/')) {
            const img = document.createElement('img');
            img.className = 'ugram-bridge-card__thumb';
            img.src = f.dataUrl;
            img.alt = f.name || 'Shared image';
            thumbs.appendChild(img);
          } else {
            const pill = document.createElement('span');
            pill.className = 'ugram-bridge-file-chip';
            pill.textContent = f.name || 'File';
            thumbs.appendChild(pill);
          }
        }
        card.appendChild(thumbs);
      }

      const actionsRow = document.createElement('div');
      actionsRow.className = 'ugram-bridge-card__actions';

      const toTgBtn = createButton({
        className: 'ugram-bridge-btn ugram-bridge-btn--mini',
        label: '→ Telegram',
        attrs: {'data-bridge-deliver': 'telegram'}
      });
      toTgBtn.addEventListener('click', () => {
        void multimodalController.deliver(item.id, 'telegram', {delivery: 'picker'});
      });
      actionsRow.appendChild(toTgBtn);

      if(hasActiveTelegramChat) {
        const toActiveBtn = createButton({
          className: 'ugram-bridge-btn ugram-bridge-btn--mini',
          label: '→ Current Chat',
          attrs: {'data-bridge-deliver': 'telegram-active'}
        });
        toActiveBtn.addEventListener('click', () => {
          void multimodalController.deliver(item.id, 'telegram', {delivery: 'active-chat'});
        });
        actionsRow.appendChild(toActiveBtn);
      }

      for(const mode of MULTIMODAL_MODES) {
        if(mode.id === 'telegram') continue;
        const toModeBtn = createButton({
          className: `ugram-bridge-btn ugram-bridge-btn--mini ugram-bridge-btn--${mode.id}`,
          label: `→ ${mode.label}`,
          attrs: {'data-bridge-deliver': mode.id}
        });
        toModeBtn.addEventListener('click', () => {
          void multimodalController.deliver(item.id, mode.id);
        });
        actionsRow.appendChild(toModeBtn);
      }

      const copyBtn = createButton({
        className: 'ugram-bridge-btn ugram-bridge-btn--mini ugram-bridge-btn--ghost',
        label: 'Copy',
        attrs: {'data-bridge-copy': item.id}
      });
      copyBtn.addEventListener('click', () => {
        const combined = composeShareText(item.text, item.url);
        void copyTextToClipboard(combined).then((ok) => {
          multimodalController.showToast(ok ? 'Copied to clipboard' : 'Copy unavailable');
        });
      });

      actionsRow.appendChild(copyBtn);
      card.appendChild(actionsRow);
      container.appendChild(card);
    }
  }

  function renderViewport(snap) {
    const mode = snap.activeMode;
    if(mode === 'telegram') {
      if(isShellHost || snap.isolatedShell) {
        viewport.hidden = false;
        viewport.dataset.mode = 'telegram';
        setExternalModeDomState(false);
        const viewportKey = 'telegram:shell-host';
        if(lastRenderedViewportKey !== viewportKey) {
          viewport.replaceChildren();
          lastRenderedViewportKey = viewportKey;
        }
        syncViewportBounds();
        return;
      }
      viewport.hidden = true;
      setExternalModeDomState(false);
      lastRenderedViewportKey = 'telegram';
      return;
    }

    viewport.hidden = false;
    viewport.dataset.mode = mode;
    setExternalModeDomState(true);

    const meta = getModeMeta(mode);
    const viewInfo = snap.views[mode] || {};
    const viewportKey = `${mode}:${snap.isElectronMultimodal ? 'electron' : 'web'}:${viewInfo.loading ? '1' : '0'}`;

    if(snap.isElectronMultimodal) {
      if(lastRenderedViewportKey !== viewportKey) {
        viewport.replaceChildren();
        const placeholder = document.createElement('div');
        placeholder.className = 'ugram-service-placeholder';
        placeholder.appendChild(createPlatformIcon(mode));

        const title = document.createElement('h2');
        title.className = 'ugram-service-placeholder__title';
        title.textContent = viewInfo.loading ? `Connecting to ${meta.label}…` : `${meta.label} Workspace`;

        const subtitle = document.createElement('p');
        subtitle.className = 'ugram-service-placeholder__subtitle';
        subtitle.textContent = viewInfo.url || meta.url;

        const actions = document.createElement('div');
        actions.className = 'ugram-service-placeholder__actions';
        const reloadAction = createButton({
          className: 'ugram-bridge-btn ugram-bridge-btn--subtle',
          label: 'Reload'
        });
        reloadAction.addEventListener('click', () => void multimodalController.reload(mode));
        const openBrowserAction = createButton({
          className: 'ugram-bridge-btn ugram-bridge-btn--subtle',
          label: 'Open in Browser'
        });
        openBrowserAction.addEventListener('click', () => void multimodalController.openExternalView(mode));
        actions.append(reloadAction, openBrowserAction);

        placeholder.append(title, subtitle, actions);
        viewport.appendChild(placeholder);
        lastRenderedViewportKey = viewportKey;
      }
      syncViewportBounds();
      return;
    }

    // Web Companion Workspace mode
    if(lastRenderedViewportKey !== viewportKey) {
      viewport.replaceChildren();
      const workspace = document.createElement('div');
      workspace.className = 'ugram-companion-workspace';

      const card = document.createElement('div');
      card.className = 'ugram-companion-card';

      const header = document.createElement('div');
      header.className = 'ugram-companion-card__header';
      header.appendChild(createPlatformIcon(mode));

      const headingWrap = document.createElement('div');
      const heading = document.createElement('h2');
      heading.className = 'ugram-companion-card__title';
      heading.textContent = `${meta.label} Companion Workspace`;
      const desc = document.createElement('p');
      desc.className = 'ugram-companion-card__desc';
      desc.textContent = 'Browser mode opens a dedicated companion window and bridges messages directly with Telegram.';
      headingWrap.append(heading, desc);
      header.appendChild(headingWrap);

      const launchRow = document.createElement('div');
      launchRow.className = 'ugram-companion-card__launch';
      const openBtn = createButton({
        className: `ugram-bridge-btn ugram-bridge-btn--primary ugram-bridge-btn--${mode}`,
        label: `Open ${meta.label} Window`,
        attrs: {'data-companion-open': mode}
      });
      openBtn.addEventListener('click', () => {
        multimodalController.openCompanionWindow(mode);
      });
      const openBridgeBtn = createButton({
        className: 'ugram-bridge-btn ugram-bridge-btn--subtle',
        label: 'Open Share Bridge'
      });
      openBridgeBtn.addEventListener('click', () => multimodalController.openBridge());
      launchRow.append(openBtn, openBridgeBtn);

      const quickForm = document.createElement('div');
      quickForm.className = 'ugram-companion-card__compose';
      const quickInput = document.createElement('textarea');
      quickInput.className = 'ugram-bridge-composer__textarea';
      quickInput.rows = 3;
      quickInput.placeholder = `Quick compose for ${meta.label} or bridge back to Telegram…`;

      const quickActions = document.createElement('div');
      quickActions.className = 'ugram-companion-card__compose-actions';
      const shareToServiceBtn = createButton({
        className: `ugram-bridge-btn ugram-bridge-btn--target ugram-bridge-btn--${mode}`,
        label: `Share to ${meta.label}`
      });
      shareToServiceBtn.addEventListener('click', () => {
        const text = quickInput.value.trim();
        if(!text) return;
        void multimodalController.share({
          source: 'telegram',
          target: mode,
          text,
          openIntent: true
        });
        quickInput.value = '';
      });
      const shareToTelegramBtn = createButton({
        className: 'ugram-bridge-btn ugram-bridge-btn--target ugram-bridge-btn--telegram',
        label: 'Send to Telegram'
      });
      shareToTelegramBtn.addEventListener('click', () => {
        const text = quickInput.value.trim();
        if(!text) return;
        void multimodalController.share({
          source: mode,
          target: 'telegram',
          text,
          switchTab: true
        });
        quickInput.value = '';
      });
      quickActions.append(shareToServiceBtn, shareToTelegramBtn);
      quickForm.append(quickInput, quickActions);

      const liveFeedWrap = document.createElement('div');
      liveFeedWrap.className = 'ugram-companion-card__feed';
      const liveFeedTitle = document.createElement('h3');
      liveFeedTitle.className = 'ugram-bridge-feed-section__heading';
      liveFeedTitle.textContent = 'Live Share Bridge Feed';
      const liveFeedList = document.createElement('div');
      liveFeedList.className = 'ugram-bridge-feed ugram-companion-live-feed';
      liveFeedWrap.append(liveFeedTitle, liveFeedList);

      card.append(header, launchRow, quickForm, liveFeedWrap);
      workspace.appendChild(card);
      viewport.appendChild(workspace);
      lastRenderedViewportKey = viewportKey;
      lastRenderedCompanionFeedKey = '';
    }

    const liveFeed = viewport.querySelector('.ugram-companion-live-feed');
    if(liveFeed) {
      const hasActiveTelegramChat = Boolean(window.appImManager?.chat?.peerId);
      const companionFeedKey = `${snap.bridgeHistoryVersion ?? snap.bridgeHistory.length}:${hasActiveTelegramChat ? 1 : 0}`;
      if(lastRenderedCompanionFeedKey !== companionFeedKey) {
        renderFeedItems(liveFeed, snap.bridgeHistory, true);
        lastRenderedCompanionFeedKey = companionFeedKey;
      }
    }
  }

  function renderState(snap) {
    // Tabs (diff-only updates)
    for(const mode of MULTIMODAL_MODES) {
      const refs = tabButtons.get(mode.id);
      if(!refs) continue;
      const prev = prevTabState.get(mode.id) || {};
      const isActive = snap.activeMode === mode.id;
      if(prev.isActive !== isActive) {
        refs.button.classList.toggle('is-active', isActive);
        refs.button.setAttribute('aria-selected', isActive ? 'true' : 'false');
        prev.isActive = isActive;
      }

      const unread = Number(snap.views[mode.id]?.unreadCount) || 0;
      const badgeHidden = unread <= 0;
      const badgeText = unread > 99 ? '99+' : String(unread);
      if(prev.badgeHidden !== badgeHidden) {
        refs.badge.hidden = badgeHidden;
        prev.badgeHidden = badgeHidden;
      }
      if(!badgeHidden && prev.badgeText !== badgeText) {
        refs.badge.textContent = badgeText;
        prev.badgeText = badgeText;
      }
      prevTabState.set(mode.id, prev);
    }

    // Middle navigation bar (diff-only updates)
    const isExternal = snap.activeMode !== 'telegram';
    if(prevUiState.isExternal !== isExternal) {
      navGroup.hidden = !isExternal;
      prevUiState.isExternal = isExternal;
    }
    if(isExternal) {
      const viewInfo = snap.views[snap.activeMode] || {};
      const backDisabled = snap.isElectronMultimodal ? !viewInfo.canGoBack : false;
      const forwardDisabled = snap.isElectronMultimodal ? !viewInfo.canGoForward : false;
      const urlText = viewInfo.loading ?
        `Loading ${getModeMeta(snap.activeMode).label}…` :
        (viewInfo.url || getModeMeta(snap.activeMode).url);
      const urlTitle = viewInfo.url || getModeMeta(snap.activeMode).url;
      if(prevUiState.backDisabled !== backDisabled) {
        backBtn.disabled = backDisabled;
        prevUiState.backDisabled = backDisabled;
      }
      if(prevUiState.forwardDisabled !== forwardDisabled) {
        forwardBtn.disabled = forwardDisabled;
        prevUiState.forwardDisabled = forwardDisabled;
      }
      if(prevUiState.urlText !== urlText) {
        urlPill.textContent = urlText;
        prevUiState.urlText = urlText;
      }
      if(prevUiState.urlTitle !== urlTitle) {
        urlPill.title = urlTitle;
        prevUiState.urlTitle = urlTitle;
      }
    }

    // Account Switcher button (unified across Telegram, X, WhatsApp, Reddit)
    const activeViewInfo = snap.views[snap.activeMode] || {};
    const accounts = Array.isArray(activeViewInfo.accounts) ? activeViewInfo.accounts : [];
    const activeAcc = accounts.find((a) => a.id === activeViewInfo.activeAccountId) || accounts[0];
    const accountLabel = activeAcc?.label || 'Account 1';
    const accountTitle = activeAcc?.subtitle ?
      `${accountLabel} (${activeAcc.subtitle}) — Switch or manage accounts` :
      'Switch or manage accounts';
    const accountCountHidden = accounts.length <= 1;
    const accountCountText = String(accounts.length);
    if(prevUiState.accountLabel !== accountLabel) {
      accountBtnLabel.textContent = accountLabel;
      prevUiState.accountLabel = accountLabel;
    }
    if(prevUiState.accountTitle !== accountTitle) {
      accountBtn.title = accountTitle;
      prevUiState.accountTitle = accountTitle;
    }
    if(prevUiState.accountCountHidden !== accountCountHidden) {
      accountBtnCount.hidden = accountCountHidden;
      prevUiState.accountCountHidden = accountCountHidden;
    }
    if(!accountCountHidden && prevUiState.accountCountText !== accountCountText) {
      accountBtnCount.textContent = accountCountText;
      prevUiState.accountCountText = accountCountText;
    }

    // Account Switcher popover (diff-only; skip rebuild while closed or unchanged)
    const shouldShowAccountMenu = Boolean(snap.accountMenuOpen);
    if(prevUiState.accountMenuOpen !== shouldShowAccountMenu) {
      accountBtn.classList.toggle('is-active', shouldShowAccountMenu);
      accountBtn.setAttribute('aria-expanded', shouldShowAccountMenu ? 'true' : 'false');
      accountMenu.hidden = !shouldShowAccountMenu;
      if(shouldShowAccountMenu) {
        positionAccountMenu();
      } else {
        editingAccountId = null;
      }
      prevUiState.accountMenuOpen = shouldShowAccountMenu;
    }
    if(shouldShowAccountMenu) {
      renderAccountMenu(snap);
    }

    // Bridge toggle button & drawer (diff-only; skip feed rebuild while closed or unchanged)
    const count = snap.bridgeHistory.length;
    const bridgeBadgeHidden = count <= 0;
    const bridgeCountText = count > 99 ? '99+' : String(count);
    if(prevUiState.bridgeOpen !== snap.bridgeOpen) {
      bridgeBtn.classList.toggle('is-active', snap.bridgeOpen);
      bridgeBtn.setAttribute('aria-expanded', snap.bridgeOpen ? 'true' : 'false');
      drawer.hidden = !snap.bridgeOpen;
      prevUiState.bridgeOpen = snap.bridgeOpen;
    }
    if(prevUiState.bridgeBadgeHidden !== bridgeBadgeHidden) {
      bridgeBtnBadge.hidden = bridgeBadgeHidden;
      prevUiState.bridgeBadgeHidden = bridgeBadgeHidden;
    }
    if(!bridgeBadgeHidden && prevUiState.bridgeCountText !== bridgeCountText) {
      bridgeBtnBadge.textContent = bridgeCountText;
      prevUiState.bridgeCountText = bridgeCountText;
    }

    if(snap.bridgeOpen) {
      const drawerCountText = String(count);
      if(prevUiState.drawerCountText !== drawerCountText) {
        drawerCount.textContent = drawerCountText;
        prevUiState.drawerCountText = drawerCountText;
      }
      const clearDisabled = count === 0;
      if(prevUiState.clearDisabled !== clearDisabled) {
        clearBtn.disabled = clearDisabled;
        prevUiState.clearDisabled = clearDisabled;
      }
      if(document.activeElement !== sourceSelect && sourceSelect.value !== snap.activeMode) {
        sourceSelect.value = snap.activeMode;
      }
      const hasActiveTelegramChat = Boolean(window.appImManager?.chat?.peerId);
      const feedKey = `${snap.bridgeHistoryVersion ?? count}:${hasActiveTelegramChat ? 1 : 0}`;
      if(lastRenderedFeedKey !== feedKey) {
        renderFeedItems(feedList, snap.bridgeHistory, false);
        lastRenderedFeedKey = feedKey;
      }
    }

    // Viewport
    renderViewport(snap);

    // Toast (diff-only updates)
    const hasToast = Boolean(snap.lastToast && snap.lastToast.message);
    if(hasToast) {
      const toastText = snap.lastToast.message;
      const toastKind = snap.lastToast.kind || 'info';
      if(prevUiState.toastText !== toastText) {
        toastEl.textContent = toastText;
        prevUiState.toastText = toastText;
      }
      if(prevUiState.toastKind !== toastKind) {
        toastEl.dataset.kind = toastKind;
        prevUiState.toastKind = toastKind;
      }
      if(prevUiState.toastHidden !== false) {
        toastEl.hidden = false;
        prevUiState.toastHidden = false;
      }
    } else if(prevUiState.toastHidden !== true) {
      toastEl.hidden = true;
      prevUiState.toastHidden = true;
    }
  }

  // Subscribe to controller state & incoming Telegram deliveries
  const unsubState = multimodalController.subscribe(renderState);
  shellState.cleanups.push(unsubState);

  if(!isShellHost) {
    const unsubIncoming = multimodalController.onIncomingShare((item) => {
      if(!item || item.target !== 'telegram') return;
      void receiveShareInTelegram(item, item._deliveryOptions || {});
    });
    shellState.cleanups.push(unsubIncoming);
  }

  shellState.mounted = true;
  renderState(multimodalController.getState());
  void multimodalController.init({shellHost: isShellHost});

  return {
    bar,
    viewport,
    accountMenu,
    drawer,
    toast: toastEl,
    destroy: destroyMultiModalShell
  };
}

export default initMultiModalShell;

if(import.meta.hot) {
  import.meta.hot.accept((newMod) => {
    if(newMod?.initMultiModalShell && shellState.mounted) {
      newMod.initMultiModalShell();
    }
  });
}
