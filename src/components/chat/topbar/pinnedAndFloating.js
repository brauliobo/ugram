import createChatPinnedMessage from '@components/chat/pinnedMessage';
import {ChatType} from '@components/chat/chatType';
import {getTopbarIdentity} from '@components/chat/topbarShellModel';

export const topbarPinnedAndFloatingMethods = {
  setFloating() {
    if(this.chat.isPreview) {
      return;
    }
    const containers = [
      this.pinnedMessage,
      ...(this.plates?.all || [])
    ].filter(Boolean);
    const TOPBAR_GAP = 8;
    const PLATE_DIVIDER = 1;
    const visible = containers.filter((container) => container.isVisible());
    const count = visible.length;
    this.floatingPlatesWrapper.classList.toggle('hide', count === 0);
    let platesHeight = 0;
    for(const container of visible) {
      platesHeight += container.height === 'auto' ? container.container.offsetHeight : container.height;
    }
    const floatingHeight = count > 0 ? platesHeight + Math.max(0, count - 1) * PLATE_DIVIDER + TOPBAR_GAP : 0;
    const reservedFloatingHeight = this.chat.container.classList.contains('is-search-active') ? 0 : floatingHeight;
    this.container.dataset.floating = '' + count;
    this.chat.container.style.setProperty('--pinned-floating-height', `calc(${reservedFloatingHeight}px + var(--topbar-floating-call-height) + var(--topbar-floating-audio-height))`);
    this.chat.updatePinnedFloatingHeight(reservedFloatingHeight);
  },

  openPinned(byCurrent) {
    this.chat.appImManager.setInnerPeer({
      peerId: this.peerId,
      lastMsgId: byCurrent ? +this.pinnedMessage.container.dataset.mid : 0,
      type: ChatType.Pinned
    });
  },

  appendPinnedMessage(pinnedMessage) {
    const container = pinnedMessage.container;
    if(this.pinnedMessage && this.pinnedMessage !== pinnedMessage) {
      this.pinnedMessage.container.replaceWith(container);
    } else {
      this.floatingPlatesWrapper.prepend(container);
    }
  },

  setupPinnedMessageForPeer() {
    const peerId = this.chat.peerId;
    const identity = getTopbarIdentity(this.chat);
    if(this.pinnedMessageSetupIdentity === identity) {
      return this.pendingPinnedSetup?.kind === 'install' ?
        this.pendingPinnedSetup.prepareInitialPromise :
        undefined;
    }
    this.pinnedMessageSetupIdentity = identity;
    if(this.pendingPinnedSetup?.kind === 'install') {
      this.pendingPinnedSetup.newPlate.destroy();
    }
    this.pendingPinnedSetup = null;
    const isPinnedMessagesNeeded = this.chat.isPinnedMessagesNeeded();
    const wantsPlate = isPinnedMessagesNeeded || this.chat.type === ChatType.Discussion;
    if(!wantsPlate) {
      if(this.pinnedMessage) {
        this.pendingPinnedSetup = {kind: 'destroy'};
      }
      return;
    }
    const newPlate = createChatPinnedMessage(this, this.chat, this.managers);
    let prepareInitialPromise;
    if(this.chat.type === ChatType.Discussion) {
      newPlate.setStaticMessage(this.chat.threadId);
    } else {
      newPlate.setUserHidden(!!this.chat.appState.hiddenPinnedMessages[peerId]);
      const savedPosition = this.chat.appImManager.getChatSavedPosition(this.chat);
      const cachedFull = this.chat.fullPeer();
      const pinnedMessageId = cachedFull && 'pinned_msg_id' in cachedFull ?
        cachedFull.pinned_msg_id :
        undefined;
      const hint = savedPosition?.pinnedMessages ||
        (pinnedMessageId ? {mid: pinnedMessageId, index: 0, count: 1} : undefined);
      if(hint) {
        prepareInitialPromise = newPlate.prepareInitial(hint);
      }
    }
    this.pendingPinnedSetup = {kind: 'install', newPlate, prepareInitialPromise};
    return prepareInitialPromise;
  },

  revealPreparedPinnedMessage() {
    const pending = this.pendingPinnedSetup;
    if(!pending) {
      this.pinnedMessage?.revealPrepared();
      return;
    }
    this.pendingPinnedSetup = null;
    const old = this.pinnedMessage;
    if(pending.kind === 'install') {
      this.appendPinnedMessage(pending.newPlate);
      this.pinnedMessage = pending.newPlate;
      pending.newPlate.revealPrepared();
    } else {
      this.pinnedMessage = undefined;
    }
    old?.destroy();
    this.setFloating();
  }
};
