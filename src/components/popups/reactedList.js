import ReactedListPopup from '@components/popups/ReactedListPopup.vue';
import {VuePopupLifecycle} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {
  appendUniqueReactedListRows,
  createReactedListTabs,
  findReactedListTabIndex,
  reactedListPageKey,
  reactedListReactionKey
} from '@components/popups/reactedListModel';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import wrapCustomEmoji from '@components/wrappers/customEmoji';
import deleteParticipantReaction from '@components/chat/deleteParticipantReaction';
import cancelEvent from '@helpers/dom/cancelEvent';
import {formatFullSentTime} from '@helpers/date';
import positionMenu from '@helpers/positionMenu';
import rootScope from '@lib/rootScope';
import {appImManager} from '@lib/appImManagerInstance';

const size = 24;

function getPeerTitle(peer, peerId) {
  if(!peer) return String(peerId);
  if(peer._ === 'user') {
    return [peer.first_name, peer.last_name].filter(Boolean).join(' ') || peer.username || String(peerId);
  }
  return peer.title || String(peerId);
}

function getContentText(content) {
  return content?.textContent?.trim() || '';
}

export async function processDialogElementForReaction({
  peerId,
  dialogElement,
  reaction,
  middleware,
  isMine,
  date,
  mediaSize: customMediaSize
}) {
  const [
    {default: Icon},
    {default: wrapSticker},
    {default: replaceContent},
    {makeMediaSize}
  ] = await Promise.all([
    import('@components/icon'),
    import('@components/wrappers/sticker'),
    import('@helpers/dom/replaceContent'),
    import('@helpers/mediaSize')
  ]);
  customMediaSize ||= makeMediaSize(size, size);
  const {dom} = dialogElement;
  if(reaction) {
    const stickerContainer = document.createElement('div');
    stickerContainer.classList.add('reacted-list-reaction-icon');
    if(reaction._ === 'reactionEmoji') {
      const availableReaction = await rootScope.managers.appReactionsManager.getReaction(reaction.emoticon);
      wrapSticker({
        doc: availableReaction.static_icon,
        div: stickerContainer,
        width: 24,
        height: 24,
        middleware
      });
    } else if(reaction._ === 'reactionCustomEmoji') {
      stickerContainer.append(wrapCustomEmoji({
        docIds: [reaction.document_id],
        customEmojiSize: customMediaSize,
        middleware
      }));
    }
    dom.listEl.append(stickerContainer);
  }
  if(date && isMine) {
    const time = document.createElement('span');
    dom.lastMessageSpan.style.cssText = 'display: flex !important; align-items: center;';
    const status = Icon(reaction ? 'reactions' : 'checks', 'reacted-list-checks');
    const fragment = document.createDocumentFragment();
    time.append(formatFullSentTime(date, false));
    fragment.append(status, time);
    replaceContent(dom.lastMessageSpan, fragment);
  } else if(peerId.isUser()) {
    const user = await rootScope.managers.appUsersManager.getUser(peerId.toUserId());
    replaceContent(dom.lastMessageSpan, getUserStatusString(user));
  } else if(date) {
    replaceContent(dom.lastMessageSpan, formatFullSentTime(date, false));
  }
}

export default class PopupReactedList extends VuePopupLifecycle {
  constructor(message, initialReaction, options = {}) {
    super({
      animateApp: options.animateApp,
      className: 'popup-reacted-list popup-reacted-list-native',
      closable: true,
      layoutComponent: ReactedListPopup,
      layoutProps: {
        avatarControllerFactory: options.avatarControllerFactory,
        stickerControllerFactory: options.stickerControllerFactory
      },
      managers: options.managers,
      mode: VueRegionMode.PURE_VAPOR,
      navigation: options.navigation,
      overlayClosable: true,
      rtl: options.rtl,
      showAvatar: false,
      testId: options.testId || 'reacted-list-popup'
    });
    this.message = message;
    this.initialReaction = initialReaction;
    this.appImManager = options.appImManager;
    this.initializeId = 0;
    this.pageRequests = new Map();
    this.reactionDocumentRequests = new Map();
    this.update({
      reactedList: {
        canDeleteReactions: false,
        message: undefined,
        reactionDocuments: {},
        selectedIndex: 0,
        status: 'loading',
        tabs: []
      }
    });
    this.show(options.animate !== false);
    window.setTimeout(() => void this.init(), 0);
  }

  init() {
    return this.initialize();
  }

  async initialize() {
    const initializeId = ++this.initializeId;
    this.pageRequests.clear();
    this.updateReactedList({status: 'loading', tabs: []});
    try {
      const message = await this.managers.appMessagesManager.getGroupsFirstMessage(this.message);
      if(!this.isCurrent(initializeId)) return;
      const [canViewReadParticipants, canDeleteReactions] = await Promise.all([
        this.managers.appMessagesManager.canViewMessageReadParticipants(message),
        this.managers.appReactionsManager.canDeleteParticipantReactions(message.peerId)
      ]);
      if(!this.isCurrent(initializeId)) return;
      let readCount = 0;
      if(canViewReadParticipants) {
        const participants = await this.managers.appMessagesManager
          .getMessageReadParticipants(message.peerId, message.mid)
          .catch(() => []);
        if(!this.isCurrent(initializeId)) return;
        readCount = participants.length;
      }
      const reactionCounts = message.reactions?.results || [];
      const tabs = createReactedListTabs(reactionCounts, readCount);
      const selectedIndex = findReactedListTabIndex(tabs, this.initialReaction);
      this.updateReactedList({
        canDeleteReactions,
        message,
        selectedIndex,
        status: tabs.length ? 'ready' : 'empty',
        tabs
      });
      void this.loadReactionDocuments(reactionCounts.map(({reaction}) => reaction));
      if(tabs.length) void this.loadTab(selectedIndex);
    } catch(error) {
      if(this.isCurrent(initializeId)) this.updateReactedList({status: 'error'});
    }
  }

  isCurrent(initializeId = this.initializeId) {
    return !this.destroyed && initializeId === this.initializeId && this.middleware();
  }

  updateReactedList(patch) {
    this.update({reactedList: {...this.snapshot.reactedList, ...patch}});
  }

  updateTab(index, patch) {
    const tabs = this.snapshot.reactedList.tabs.slice();
    if(!tabs[index]) return;
    tabs[index] = {...tabs[index], ...patch};
    this.updateReactedList({tabs});
  }

  selectTab(index) {
    if(index === this.snapshot.reactedList.selectedIndex || !this.snapshot.reactedList.tabs[index]) return;
    this.updateReactedList({selectedIndex: index});
    void this.loadTab(index);
  }

  loadSelectedTab() {
    return this.loadTab(this.snapshot.reactedList.selectedIndex);
  }

  async loadTab(index) {
    const tab = this.snapshot.reactedList.tabs[index];
    const message = this.snapshot.reactedList.message;
    if(!tab || !message || tab.loading || tab.done) return;
    const requestKey = reactedListPageKey(tab.id, tab.nextOffset);
    if(this.pageRequests.has(requestKey)) return this.pageRequests.get(requestKey);
    const request = this.loadTabPage(index, requestKey);
    this.pageRequests.set(requestKey, request);
    return request;
  }

  async loadTabPage(index, requestKey) {
    const tab = this.snapshot.reactedList.tabs[index];
    const message = this.snapshot.reactedList.message;
    this.updateTab(index, {error: undefined, loading: true});
    try {
      const result = await this.managers.appMessagesManager.getMessageReactionsListAndReadParticipants(
        message,
        undefined,
        tab.reaction,
        tab.nextOffset,
        tab.kind !== 'read',
        tab.kind === 'read'
      );
      if(this.destroyed || !this.middleware()) return;
      const presented = await Promise.all(result.combined.map((entry) => this.presentRow(entry)));
      if(this.destroyed || !this.middleware()) return;
      const current = this.snapshot.reactedList.tabs[index];
      if(!current) return;
      const nextRequestKey = result.nextOffset === undefined ? undefined :
        reactedListPageKey(current.id, result.nextOffset);
      this.updateTab(index, {
        done: result.nextOffset === undefined || this.pageRequests.has(nextRequestKey),
        loaded: true,
        loading: false,
        nextOffset: result.nextOffset,
        rows: appendUniqueReactedListRows(current.rows, presented)
      });
    } catch(error) {
      this.pageRequests.delete(requestKey);
      if(!this.destroyed) this.updateTab(index, {error, loaded: true, loading: false});
    }
  }

  async presentRow({peerId, reaction, date, isMyReaction}) {
    let peer;
    try {
      peer = await this.managers.appPeersManager.getPeer(peerId);
    } catch(error) {
    }
    const mine = !!(date && this.snapshot.reactedList.message.pFlags.out);
    let subtitle = '';
    if(date && mine) {
      subtitle = getContentText(formatFullSentTime(date, false));
    } else if(peer?._ === 'user') {
      subtitle = getContentText(getUserStatusString(peer));
    } else if(date) {
      subtitle = getContentText(formatFullSentTime(date, false));
    }
    return {
      date,
      deletable: !!(
        this.snapshot.reactedList.canDeleteReactions &&
        reaction &&
        !isMyReaction &&
        peerId !== rootScope.myId
      ),
      isMyReaction,
      key: `${peerId}:${reactedListReactionKey(reaction)}`,
      mine,
      peerId,
      reaction,
      subtitle,
      title: getPeerTitle(peer, peerId)
    };
  }

  async loadReactionDocuments(reactions) {
    const entries = await Promise.all(reactions.map(async(reaction) => {
      const key = reactedListReactionKey(reaction);
      let request = this.reactionDocumentRequests.get(key);
      if(!request) {
        request = this.fetchReactionDocument(reaction).catch((error) => {
          this.reactionDocumentRequests.delete(key);
          throw error;
        });
        this.reactionDocumentRequests.set(key, request);
      }
      try {
        return [key, await request];
      } catch(error) {
        return [key, undefined];
      }
    }));
    if(this.destroyed) return;
    const current = this.snapshot.reactedList.reactionDocuments;
    let changed = false;
    const documents = {...current};
    for(const [key, document] of entries) {
      if(!document || current[key] === document) continue;
      documents[key] = document;
      changed = true;
    }
    if(changed) this.updateReactedList({reactionDocuments: documents});
  }

  async fetchReactionDocument(reaction) {
    if(reaction._ === 'reactionEmoji') {
      const available = await this.managers.appReactionsManager.getReaction(reaction.emoticon);
      return available?.static_icon;
    }
    if(reaction._ === 'reactionCustomEmoji') {
      const [document] = await this.managers.appEmojiManager.getCustomEmojiDocuments([reaction.document_id]);
      return document;
    }
  }

  openPeer(peerId) {
    this.hide();
    if(this.appImManager) {
      void this.appImManager.setInnerPeer({peerId});
      return;
    }
    void appImManager.setInnerPeer({peerId});
  }

  async deleteReaction(row) {
    if(!row.deletable) return;
    return deleteParticipantReaction({
      message: this.snapshot.reactedList.message,
      participantPeerId: row.peerId,
      knownReaction: row.reaction,
      isMyReaction: row.isMyReaction,
      managers: this.managers,
      onConfirm: () => this.hide()
    });
  }

  async openDeleteReactionMenu(event, row) {
    if(!row.deletable) return;
    cancelEvent(event);
    const [
      {ButtonMenuSync},
      {getOverlayRoot},
      {default: ListenerSetter},
      {default: contextMenuController}
    ] = await Promise.all([
      import('@components/buttonMenu'),
      import('@helpers/appWindow'),
      import('@helpers/listenerSetter'),
      import('@helpers/contextMenuController')
    ]);
    if(this.destroyed) return;
    const listenerSetter = new ListenerSetter();
    const menu = ButtonMenuSync({
      buttons: [{
        danger: true,
        icon: 'delete',
        onClick: () => void this.deleteReaction(row),
        text: 'DeleteReaction'
      }],
      listenerSetter
    });
    menu.classList.add('contextmenu');
    getOverlayRoot().append(menu);
    positionMenu(event, menu);
    contextMenuController.openBtnMenu(menu, () => {
      listenerSetter.removeAll();
      setTimeout(() => menu.remove(), 300);
    }, event.currentTarget);
  }
}
