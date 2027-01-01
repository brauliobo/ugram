import {ChatRight} from '@backend/model';

export const EMOTICONS_RIGHTS = [ChatRight.SEND_GIFS, ChatRight.SEND_STICKERS];
export const EMOJI_TEXT_COLOR = 'primary-text-color';

export class EmoticonsDropdownController {
  constructor({isStandalone = false} = {}) {
    this.callbacks = {};
    this.subscribers = new Set();
    this.snapshot = {
      activeTabId: -1,
      deleteVisible: false,
      emojiTabId: undefined,
      gifsTabId: undefined,
      hideEmojiTab: false,
      lifecycle: 'closed',
      rights: {
        [ChatRight.SEND_GIFS]: isStandalone || undefined,
        [ChatRight.SEND_STICKERS]: isStandalone || undefined
      },
      searchVisible: true,
      stickersTabId: undefined,
      tabsVisible: true,
      textColor: EMOJI_TEXT_COLOR
    };
  }

  getSnapshot() {
    return this.snapshot;
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  update(patch) {
    this.snapshot = {...this.snapshot, ...patch};
    for(const listener of this.subscribers) listener(this.snapshot);
  }

  setCallbacks(callbacks) {
    this.callbacks = callbacks;
  }

  attach(elements) {
    this.elements = elements;
  }

  getElements() {
    return this.elements;
  }

  configureTabs({emojiTabId, gifsTabId, hideEmojiTab = false, stickersTabId, tabsCount}) {
    this.update({
      emojiTabId,
      gifsTabId,
      hideEmojiTab,
      stickersTabId,
      tabsVisible: tabsCount > 1
    });
  }

  getTextColor() {
    return this.snapshot.textColor;
  }

  setTextColor(textColor) {
    this.update({textColor});
  }

  getRights() {
    return this.snapshot.rights;
  }

  getActionForTab(id) {
    if(id === this.snapshot.stickersTabId) return ChatRight.SEND_STICKERS;
    if(id === this.snapshot.gifsTabId) return ChatRight.SEND_GIFS;
  }

  requestTab(id, animate = true) {
    if(id < 0) return false;
    if(this.snapshot.activeTabId === id) {
      this.callbacks.onReselect?.(id);
      return false;
    }
    const action = this.getActionForTab(id);
    if(action && !this.snapshot.rights[action]) {
      this.callbacks.onDenied?.(action);
      return false;
    }
    this.callbacks.onBeforeSelect?.(id);
    this.update({
      activeTabId: id,
      deleteVisible: id === this.snapshot.emojiTabId,
      searchVisible: id !== this.snapshot.emojiTabId
    });
    this.callbacks.onSelect?.(id, animate);
    return true;
  }

  setRights(rights, {reconcile = true} = {}) {
    this.update({rights: {...this.snapshot.rights, ...rights}});
    if(reconcile) this.reconcileRights();
  }

  reconcileRights() {
    if(this.snapshot.activeTabId !== -1 &&
      this.snapshot.activeTabId !== this.snapshot.emojiTabId &&
      (!this.snapshot.rights[ChatRight.SEND_STICKERS] || !this.snapshot.rights[ChatRight.SEND_GIFS])) {
      this.requestTab(this.snapshot.emojiTabId, false);
    }
  }

  async refreshRights(canSend, options) {
    const rights = await Promise.all(EMOTICONS_RIGHTS.map((action) => canSend(action)));
    this.setRights(Object.fromEntries(EMOTICONS_RIGHTS.map((action, index) => [action, rights[index]])), options);
    return this.snapshot.rights;
  }

  search() {
    this.callbacks.onSearch?.(this.snapshot.activeTabId);
  }

  deleteBackward(event) {
    this.callbacks.onDelete?.(event);
  }

  async beginOpen() {
    this.update({lifecycle: 'opening'});
    await this.callbacks.onOpen?.();
  }

  finishOpen() {
    this.update({lifecycle: 'open'});
    this.callbacks.onOpened?.();
  }

  afterOpenLayout() {
    this.callbacks.onOpenAfterLayout?.();
  }

  beginClose() {
    this.update({lifecycle: 'closing'});
    this.callbacks.onClose?.();
  }

  finishClose() {
    this.update({lifecycle: 'closed'});
    this.callbacks.onClosed?.();
  }

  peerChanging() {
    this.callbacks.onPeerChanging?.();
  }

  peerChanged() {
    this.callbacks.onPeerChanged?.();
  }
}

export default EmoticonsDropdownController;
