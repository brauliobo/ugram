import Modes from '@config/modes';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import loadFonts from '@helpers/dom/loadFonts';
import {doubleRaf} from '@helpers/schedulers';
import isNativeVoiceRecorderSupported from '@helpers/voiceRecorder/isNativeSupported';
import rootScope from '@lib/rootScope';
import {disposeActiveAuthFlow} from '@/pages/mountAuthFlow';
import appDialogsManager from '@lib/appDialogsManager';
import backend from '@backend';
import {AuthStateKind} from '@backend/model';
import {registerImListeners} from '@/ui/registerImListeners';
import host from '@/host';

const defaultServices = Object.freeze({
  async persistSignedInState() {
    await host.state.push('authState', backend.model.auth.createState(AuthStateKind.SIGNED_IN));
  },
  registerListeners: registerImListeners,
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

const BOOTSTRAP_STATE_KEY = Symbol.for('ugram.bootstrapIm.state');
const bootstrapState = globalThis[BOOTSTRAP_STATE_KEY] || (globalThis[BOOTSTRAP_STATE_KEY] = {
  bootstrapped: false,
  services: defaultServices
});

export function setBootstrapImTestServices(overrides) {
  if(!Modes.test) throw new Error('Bootstrap IM test services require test mode');
  bootstrapState.services = Object.freeze({...defaultServices, ...overrides});
  bootstrapState.bootstrapped = false;
}

/**
 * Marks the user as signed-in, shows the chat container, starts the dialogs
 * manager, and tears down the active Vapor auth host after the cross-fade.
 */
export async function bootstrapIm() {
  if(bootstrapState.bootstrapped) return;
  bootstrapState.bootstrapped = true;

  // Persist signed-in state without blocking `#page-chats` reveal or cached
  // chatlist paint behind MTProto worker + full IndexedDB storage initialization.
  void Promise.resolve(bootstrapState.services.persistSignedInState()).catch(() => {});
  const pageChatsEl = document.getElementById('page-chats');
  if(pageChatsEl) pageChatsEl.style.display = '';
  blurActiveElement();

  // Warm fonts, recorder, and rVFC polyfill in the background instead of stalling
  // the initial cached chatlist paint.
  void Promise.resolve(bootstrapState.services.loadFonts()).catch(() => {});
  void Promise.resolve(bootstrapState.services.loadVideoFrameCallback()).catch(() => {});
  void Promise.resolve(bootstrapState.services.loadRecorder())
    .then((recorder) => {
      if(recorder) window.Recorder = recorder.default;
    })
    .catch(() => {});

  bootstrapState.services.registerListeners();
  const loadedDialogsManager = await bootstrapState.services.loadDialogsManager();
  const dialogsManager = loadedDialogsManager.default || loadedDialogsManager;
  dialogsManager.start();

  // Keep `has-auth-pages` for one committed frame so the chat shell skips its
  // handheld entrance transform while the auth surface cross-fades away.
  await doubleRaf();
  document.body.classList.remove('has-auth-pages');
  bootstrapState.services.scheduleAuthDisposal(disposeActiveAuthFlow);
}

export default bootstrapIm;
