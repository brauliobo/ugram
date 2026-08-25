import Modes from '@config/modes';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import loadFonts from '@helpers/dom/loadFonts';
import {doubleRaf} from '@helpers/schedulers';
import isNativeVoiceRecorderSupported from '@helpers/voiceRecorder/isNativeSupported';
import rootScope from '@lib/rootScope';
import {disposeActiveAuthFlow} from '@/pages/mountAuthFlow';
import appDialogsManager from '@lib/appDialogsManager';

const defaultServices = Object.freeze({
  async persistSignedInState() {
    await rootScope.managers.appStateManager.pushToState('authState', {_: 'authStateSignedIn'});
  },
  loadDialogsManager: () => Promise.resolve(appDialogsManager),
  loadFonts,
  loadRecorder: () => isNativeVoiceRecorderSupported() ?
    Promise.resolve(null) :
    import('@vendor/recorder.min.js'),
  loadVideoFrameCallback: () => 'requestVideoFrameCallback' in HTMLVideoElement.prototype ?
    Promise.resolve() :
    import('@helpers/dom/requestVideoFrameCallbackPolyfill'),
  scheduleAuthDisposal: (callback) => setTimeout(callback, 1000)
});

let bootstrapped = false;
let services = defaultServices;

export function setBootstrapImTestServices(overrides) {
  if(!Modes.test) throw new Error('Bootstrap IM test services require test mode');
  services = Object.freeze({...defaultServices, ...overrides});
  bootstrapped = false;
}

/**
 * Marks the user as signed-in, shows the chat container, starts the dialogs
 * manager, and tears down the active Vapor auth host after the cross-fade.
 */
export async function bootstrapIm() {
  if(bootstrapped) return;
  bootstrapped = true;

  await services.persistSignedInState();
  const pageChatsEl = document.getElementById('page-chats');
  if(pageChatsEl) pageChatsEl.style.display = '';
  blurActiveElement();

  const [loadedDialogsManager, recorder] = await Promise.all([
    services.loadDialogsManager(),
    services.loadRecorder(),
    services.loadFonts(),
    services.loadVideoFrameCallback()
  ]);

  if(recorder) window.Recorder = recorder.default;
  const dialogsManager = loadedDialogsManager.default || loadedDialogsManager;
  dialogsManager.start();

  // Keep `has-auth-pages` for one committed frame so the chat shell skips its
  // handheld entrance transform while the auth surface cross-fades away.
  await doubleRaf();
  document.body.classList.remove('has-auth-pages');
  services.scheduleAuthDisposal(disposeActiveAuthFlow);
}

export default bootstrapIm;
