import DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED from '@environment/documentPictureInPictureSupport';
import {setAppWindow, getOverlayRoot} from '@helpers/appWindow';
import mirrorDocumentStyles from '@helpers/dom/mirrorDocumentStyles';
import appChatBackground from '@components/chat/bubbles/chatBackground';
import {MOUNT_CLASS_TO} from '@config/debug';
import ClientPipPlaceholder from '@components/clientPipPlaceholder';
import {logger} from '@lib/logger';

const log = logger('CLIENT-PIP');
const APP_ROOT_ID = 'page-chats';
const PIP_WIDTH = 430;
const PIP_HEIGHT = 760;
let state;

export function isClientPipOpen() {
  return !!state;
}

export function moveAppToWindow(pipWindow, onReturn = moveAppBack) {
  if(state) return false;
  const appRoot = document.getElementById(APP_ROOT_ID);
  if(!appRoot) return false;
  const doc = pipWindow.document;
  const disposeStyles = mirrorDocumentStyles(document, doc);
  const reset = doc.createElement('style');
  reset.textContent = 'html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden}';
  doc.head.append(reset);
  doc.title = document.title;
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
  state = {pipWindow, moved, placeholderScreen, disposeStyles, cleanup: () => {}};
  appChatBackground.reRender();
  return true;
}

export function moveAppBack() {
  if(!state) return;
  const {moved, placeholderScreen, disposeStyles, cleanup} = state;
  cleanup();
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
  if(!DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED) return;
  if(state) {
    try {
      state.pipWindow.focus();
    } catch{}
    return;
  }
  let pipWindow;
  try {
    pipWindow = await window.documentPictureInPicture.requestWindow({width: PIP_WIDTH, height: PIP_HEIGHT});
  } catch(error) {
    log.error('requestWindow failed', error);
    return;
  }
  const closePip = () => {
    moveAppBack();
    try {
      pipWindow.close();
    } catch{}
  };
  if(!moveAppToWindow(pipWindow, closePip)) {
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
  state.cleanup = () => {
    document.removeEventListener('visibilitychange', onVisibility);
    pipWindow.removeEventListener('pagehide', closePip);
  };
  document.addEventListener('visibilitychange', onVisibility);
  pipWindow.addEventListener('pagehide', closePip);
}

if(MOUNT_CLASS_TO) MOUNT_CLASS_TO.clientPip = {moveAppToWindow, moveAppBack, closeClientPip, openClientPip, isClientPipOpen, getOverlayRoot};
