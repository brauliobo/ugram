import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import CreateBotPopup from './CreateBotPopup.vue';
import {getBotNameError, getBotUsernameStatusKey, getFullBotUsername, MAX_BOT_NAME_LENGTH, MAX_USERNAME_LENGTH, validateBotUsername} from './createBotHelpers';

export {getBotNameError, getBotUsernameStatusKey, getFullBotUsername, MAX_BOT_NAME_LENGTH, MAX_USERNAME_LENGTH, MIN_USERNAME_LENGTH, USERNAME_SUFFIX, validateBotUsername} from './createBotHelpers';

export class CreateBotController {
  constructor(options = {}) {
    this.options = options;
    this.managers = options.managers || rootScope.managers;
    this.usernameTimer = undefined;
    this.subscribers = new Set();
    this.snapshot = {
      botName: options.suggestedBotName || '',
      username: options.suggestedUsername || '',
      usernameStatus: {state: 'idle'},
      peerTitle: '',
      pending: false,
      error: undefined
    };
    this.popup = createVuePopup({
      className: 'popup-create-bot',
      layoutComponent: CreateBotPopup,
      layoutProps: {model: this},
      managers: this.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'create-bot-popup'
    });
    this.popup.addEventListener('closeAfterTimeout', () => this.clearUsernameTimer());
  }

  t(key, args) { return I18n.format(key, true, args); }
  getSnapshot() { return this.snapshot; }
  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }
  update(patch) {
    this.snapshot = {...this.snapshot, ...patch};
    for(const listener of this.subscribers) listener(this.snapshot);
  }
  addEventListener(...args) { return this.popup.addEventListener(...args); }
  show() {
    this.popup.show();
    void this.loadPeerTitle();
    this.scheduleUsernameCheck();
    return this;
  }
  hide() { return this.popup.hide(); }
  forceHide() { return this.popup.forceHide(); }
  requestClose() { return this.popup.requestClose(); }
  async loadPeerTitle() {
    if(!this.options.requestingPeerId) return;
    const peerTitle = await getPeerTitle({peerId: this.options.requestingPeerId, plainText: true, managers: this.managers});
    if(!this.popup.destroyed) this.update({peerTitle});
  }
  setBotName(value) { this.update({botName: String(value).slice(0, MAX_BOT_NAME_LENGTH)}); }
  setUsername(value) {
    const username = String(value).replace(/[^a-zA-Z0-9_]/g, '').slice(0, MAX_USERNAME_LENGTH);
    this.update({username});
    this.scheduleUsernameCheck();
  }
  clearUsernameTimer() {
    if(this.usernameTimer !== undefined) window.clearTimeout(this.usernameTimer);
    this.usernameTimer = undefined;
  }
  scheduleUsernameCheck() {
    this.clearUsernameTimer();
    const localResult = validateBotUsername(this.snapshot.username);
    if(localResult) {
      this.update({usernameStatus: localResult});
      return;
    }
    this.update({usernameStatus: {state: 'loading'}});
    const value = this.snapshot.username;
    this.usernameTimer = window.setTimeout(async() => {
      this.usernameTimer = undefined;
      if(this.snapshot.username !== value || this.popup.destroyed) return;
      try {
        const result = await this.managers.appBotsManager.checkUsername(getFullBotUsername(value));
        if(this.snapshot.username !== value || this.popup.destroyed) return;
        this.update({usernameStatus: {state: result === 'invalid' ? 'invalid' : result}});
      } catch {
        if(this.snapshot.username === value && !this.popup.destroyed) this.update({usernameStatus: {state: 'error'}});
      }
    }, 500);
  }
  getFullUsername() { return getFullBotUsername(this.snapshot.username); }
  getNameError() { return getBotNameError(this.snapshot.botName); }
  getUsernameStatusKey() { return getBotUsernameStatusKey(this.snapshot.usernameStatus); }
  isValid() { return !getBotNameError(this.snapshot.botName) && this.snapshot.usernameStatus.state === 'available'; }
  async submit() {
    if(!this.isValid() || this.snapshot.pending) return false;
    this.update({pending: true, error: undefined});
    try {
      const result = await this.options.onCreate?.({name: this.snapshot.botName.trim(), username: this.getFullUsername()});
      if(result) this.hide();
      else this.update({pending: false});
      return !!result;
    } catch(error) {
      this.update({pending: false, error: error?.message || this.t('Error.AnError')});
      return false;
    }
  }
}

export function showCreateBotPopup(options) { return new CreateBotController(options).show(); }
