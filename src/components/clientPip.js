import DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED from '@environment/documentPictureInPictureSupport';
import {setAppWindow, getOverlayRoot} from '@helpers/appWindow';
import mirrorDocumentStyles from '@helpers/dom/mirrorDocumentStyles';
import appChatBackground from '@components/chat/bubbles/chatBackground';
import {APP_TITLE, sanitizeAppTitle} from '@config/app';
import {MOUNT_CLASS_TO} from '@config/debug';
import ClientPipPlaceholder from '@components/clientPipPlaceholder';
import {logger} from '@lib/logger';
import {getPlatformHost, getPlatformPip} from '@/ugram/platform';

const log = logger('CLIENT-PIP');
const APP_ROOT_ID = 'page-chats';
const CLIENT_PIP_FRAME_NAME = 'ugram-client-pip';
const PIP_WIDTH = 430;
const PIP_HEIGHT = 760;
let state;

export function isNativePipSupported() {
  const host = getPlatformHost();
  return Boolean(host.isNative && host.pip?.supported);
}

export function isElectronPipSupported() {
  const host = getPlatformHost();
  return Boolean(host.isNative && host.isDesktop && host.pip?.supported);
}

function createElectronClientPipBar(doc, onReturn) {
  const bar = doc.createElement('div');
  bar.className = 'ugram-client-pip-bar';
  const title = doc.createElement('span');
  title.className = 'ugram-client-pip-bar__title';
  title.textContent = APP_TITLE;
  const actions = doc.createElement('div');
  actions.className = 'ugram-client-pip-bar__actions';
  const backBtn = doc.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'ugram-client-pip-bar__btn';
  backBtn.textContent = 'Return';
  backBtn.title = `Back to ${APP_TITLE}`;
  backBtn.setAttribute('aria-label', `Back to ${APP_TITLE}`);
  backBtn.addEventListener('click', () => {
    onReturn?.();
    getPlatformPip()?.focusMainWindow?.();
  });
  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ugram-client-pip-bar__btn ugram-client-pip-bar__btn--close';
  closeBtn.textContent = '×';
  closeBtn.title = 'Close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.addEventListener('click', () => onReturn?.());
  actions.append(backBtn, closeBtn);
  bar.append(title, actions);
  return bar;
}

export function isClientPipOpen() {
  return !!state;
}

export function moveAppToWindow(pipWindow, onReturn = moveAppBack, {withTitlebar = false} = {}) {
  if(state) return false;
  const appRoot = document.getElementById(APP_ROOT_ID);
  if(!appRoot) return false;
  const doc = pipWindow.document;
  const disposeStyles = mirrorDocumentStyles(document, doc);
  const reset = doc.createElement('style');
  reset.textContent = withTitlebar
    ? 'html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;display:flex;flex-direction:column;background:#181818}' +
      '.ugram-client-pip-bar{flex:0 0 32px;height:32px;display:flex;align-items:center;justify-content:space-between;padding:0 10px;background:#181818;color:#fff;font:600 12px/1 system-ui,-apple-system,sans-serif;border-bottom:1px solid rgba(255,255,255,.08);user-select:none;-webkit-app-region:drag;app-region:drag}' +
      '.ugram-client-pip-bar__title{letter-spacing:.01em}' +
      '.ugram-client-pip-bar__actions{display:flex;align-items:center;gap:6px;-webkit-app-region:no-drag;app-region:no-drag}' +
      '.ugram-client-pip-bar__btn{border:0;border-radius:6px;background:rgba(255,255,255,.1);color:#fff;font:500 11px/1 system-ui,-apple-system,sans-serif;padding:5px 8px;cursor:pointer}' +
      '.ugram-client-pip-bar__btn:hover{background:rgba(255,255,255,.2)}' +
      '.ugram-client-pip-bar__btn--close{padding:3px 7px;font-size:15px}' +
      '#page-chats{flex:1 1 auto;min-height:0;height:auto!important}'
    : 'html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden}';
  doc.head.append(reset);
  doc.title = sanitizeAppTitle(document.title, APP_TITLE);
  let titlebar;
  if(withTitlebar) {
    titlebar = createElectronClientPipBar(doc, onReturn);
    doc.body.append(titlebar);
  }
  setAppWindow(pipWindow);
  const moved = [];
  Array.from(document.body.children).forEach((node) => {
    if(node.tagName === 'SCRIPT' || node.contentWindow === pipWindow) return;
    const placeholder = document.createComment('client-pip');
    node.before(placeholder);
    doc.body.append(node);
    moved.push({node, placeholder});
  });
  const placeholderScreen = ClientPipPlaceholder({onReturn});
  document.body.append(placeholderScreen);
  state = {pipWindow, moved, placeholderScreen, disposeStyles, titlebar, cleanup: () => {}};
  appChatBackground.reRender();
  return true;
}

export function moveAppBack() {
  if(!state) return;
  const {moved, placeholderScreen, disposeStyles, titlebar, cleanup} = state;
  cleanup();
  titlebar?.remove();
  placeholderScreen.dispose?.();
  placeholderScreen.remove();
  setAppWindow(window);
  moved.forEach(({node, placeholder}) => placeholder.replaceWith(node));
  appChatBackground.reRender();
  disposeStyles();
  state = undefined;
}

export function closeClientPip() {
  const pipWindow = state?.pipWindow;
  moveAppBack();
  try {
    pipWindow?.close();
  } catch{}
}

export default async function openClientPip() {
  const useElectronPip = isElectronPipSupported();
  if(!useElectronPip && !DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED) return;
  if(state) {
    try {
      state.pipWindow.focus();
    } catch{}
    return;
  }
  let pipWindow;
  let withTitlebar = false;
  if(useElectronPip) {
    try {
      pipWindow = window.open('about:blank', CLIENT_PIP_FRAME_NAME, `width=${PIP_WIDTH},height=${PIP_HEIGHT}`);
      if(pipWindow) {
        withTitlebar = true;
      }
    } catch(error) {
      log.error('electron window.open failed', error);
    }
  }
  if(!pipWindow && DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED) {
    try {
      pipWindow = await window.documentPictureInPicture.requestWindow({width: PIP_WIDTH, height: PIP_HEIGHT});
    } catch(error) {
      log.error('requestWindow failed', error);
      return;
    }
  }
  if(!pipWindow) return;
  const closePip = () => {
    moveAppBack();
    try {
      pipWindow.close();
    } catch{}
  };
  if(!moveAppToWindow(pipWindow, closePip, {withTitlebar})) {
    try {
      pipWindow.close();
    } catch{}
    return;
  }
  let leftTab = false;
  const onVisibility = () => {
    if(document.visibilityState === 'hidden') leftTab = true;
    else if(leftTab) closePip();
  };
  const onOpenerUnload = () => closePip();
  state.cleanup = () => {
    document.removeEventListener('visibilitychange', onVisibility);
    pipWindow.removeEventListener('pagehide', closePip);
    pipWindow.removeEventListener('beforeunload', closePip);
    window.removeEventListener('beforeunload', onOpenerUnload);
  };
  document.addEventListener('visibilitychange', onVisibility);
  pipWindow.addEventListener('pagehide', closePip);
  pipWindow.addEventListener('beforeunload', closePip);
  window.addEventListener('beforeunload', onOpenerUnload);
}

if(MOUNT_CLASS_TO) MOUNT_CLASS_TO.clientPip = {moveAppToWindow, moveAppBack, closeClientPip, openClientPip, isClientPipOpen, getOverlayRoot};
