import backend from '@backend';
import {REAL_FOLDERS} from '@backend/constants';
import appImManager from '@lib/appImManager';
import Button from '@components/button';
import SetTransition from '@components/singleTransition';
import PeerTitle from '@components/peerTitle';
import I18n from '@lib/langPack';
import Modes from '@config/modes';
import isInDOM from '@helpers/dom/isInDOM';
import cancelEvent from '@helpers/dom/cancelEvent';
import noop from '@helpers/noop';
import {getMiddleware} from '@helpers/middleware';
import Row from '@components/row';
import {avatarNew} from '@components/avatarNew';
import Icon from '@components/icon';
import {ChatType} from '@components/chat/chatType';
import {BADGE_TRANSITION_TIME} from '@components/autonomousDialogList/constants';
import setBadgeContent from '@helpers/setBadgeContent';
import {
  BADGE_SIZE,
  avatarSizeMap,
  disposeTextHighlight,
  getAppDialogsManager
} from '@lib/appDialogsManager/shared';
import {NULL_PEER_ID} from '@backend/constants';

let nextBotAppTitleId = 0;

function createBadgeEl(dom, key, className, parent, setup) {
  if(dom[key]) {
    return;
  }
  const badge = dom[key] = document.createElement('div');
  badge.className = className;
  setup?.(badge);
  parent.append(badge);
}

export class DialogElement extends Row {
  constructor({
    peerId,
    rippleEnabled = true,
    onlyFirstName = false,
    meAsSaved = true,
    avatarSize = 'bigger',
    autonomous,
    loadPromises,
    fromName,
    noIcons,
    threadId,
    monoforumParentPeerId,
    wrapOptions = {},
    isMainList,
    filterId,
    withStories,
    controlled,
    dontSetActive,
    asAllChats,
    autoDeletePeriod,
    avatarElement,
    isBatch
  }) {
    super({
      clickable: true,
      noRipple: !rippleEnabled,
      havePadding: !threadId && asAllChats !== 'topics',
      title: true,
      titleRightSecondary: true,
      subtitle: true,
      subtitleRight: true,
      noWrap: true,
      asLink: true
    });
    const appDialogsManager = getAppDialogsManager();
    this.isMainList = isMainList;
    this.filterId = filterId;
    this.subtitleRight.remove();
    const wrapMiddleware = wrapOptions?.middleware;
    this.middlewareHelper = wrapMiddleware ? wrapOptions.middleware.create() : (controlled ? getMiddleware() : undefined);
    const newWrapOptions = Object.assign({}, wrapOptions);
    if(this.middlewareHelper) {
      newWrapOptions.middleware = this.middlewareHelper.get();
    }
    const isSavedDialog = !!threadId && peerId === backend.session.peekMyId();
    const isForumTopic = !!threadId && !isSavedDialog;
    const usePeerId = isSavedDialog ? threadId : peerId;
    const avatar = avatarElement || isForumTopic || asAllChats === 'topics' ?
      undefined :
      avatarNew({
        middleware: this.middlewareHelper.get(),
        size: avatarSizeMap[avatarSize],
        lazyLoadQueue: newWrapOptions.lazyLoadQueue,
        isDialog: !!meAsSaved,
        peerId: fromName ? NULL_PEER_ID : usePeerId,
        peerTitle: fromName,
        withStories,
        // Animate video avatars only in the primary chat list (withStories), not
        // in compact pickers / search rows.
        withVideoAvatar: withStories,
        wrapOptions: newWrapOptions,
        meAsNotes: isSavedDialog,
        asAllChats: asAllChats === 'monoforum',
        autoDeletePeriod
      });
    if(isBatch) {
      void avatar?.readyThumbPromise?.catch(noop);
    } else {
      loadPromises?.push(avatar?.readyThumbPromise);
    }
    const avatarEl = avatarElement || avatar?.node;
    if(avatarEl) {
      avatarEl.classList.add('dialog-avatar');
      this.applyMediaElement(avatarEl, avatarSize);
    }
    const captionDiv = this.container;
    const titleSpanContainer = this.title;
    titleSpanContainer.classList.add('user-title');
    this.titleRow.classList.add('dialog-title');
    const isActive = !dontSetActive && !autonomous &&
      appImManager.chat &&
      appImManager.isSamePeer(appImManager.chat, {
        peerId: monoforumParentPeerId || peerId,
        monoforumThreadId: monoforumParentPeerId ? peerId : undefined,
        threadId: threadId,
        type: isSavedDialog ? ChatType.Saved : ChatType.Chat
      });
    const titleWrapOptions = Object.assign({textColor: appDialogsManager.getTextColor(isActive)}, newWrapOptions);
    const peerTitle = this.peerTitle = new PeerTitle();
    const peerTitlePromise = peerTitle.update({
      peerId: usePeerId,
      fromName,
      dialog: meAsSaved,
      onlyFirstName,
      withIcons: !noIcons,
      threadId: isSavedDialog ? undefined : threadId,
      wrapOptions: titleWrapOptions,
      iconsColor: appDialogsManager.getPrimaryColor(isActive),
      meAsNotes: isSavedDialog,
      asAllChats
    });
    if(isBatch) {
      void peerTitlePromise?.catch(noop);
    } else {
      loadPromises?.push(peerTitlePromise);
    }
    if(
      !threadId &&
      !fromName &&
      !asAllChats &&
      usePeerId &&
      !(usePeerId === backend.session.peekMyId() && meAsSaved) &&
      !peerTitle.element.childNodes.length
    ) {
      const initialPeer = backend.peers.peek(usePeerId);
      const initialTitle = initialPeer && (
        backend.model.peer.isUser(initialPeer) && onlyFirstName ?
          backend.model.peer.firstName(initialPeer) :
          backend.model.peer.title(initialPeer)
      );
      if(initialTitle) {
        peerTitle.element.textContent = initialTitle;
      }
    }
    titleSpanContainer.append(peerTitle.element);
    const span = this.subtitle;
    const li = this.container;
    li.classList.add('chatlist-chat', 'chatlist-chat-' + avatarSize);
    if(!autonomous) {
      li.href = '#' + peerId;
    }
    if(avatarSize === 'bigger') {
      this.container.classList.add('row-big');
    } else if(avatarSize === 'small') {
      this.container.classList.add('row-small');
    }
    li.dataset.peerId = '' + peerId;
    if(threadId) {
      li.dataset.threadId = '' + threadId;
    }
    if(monoforumParentPeerId) {
      li.dataset.monoforumParentPeerId = '' + monoforumParentPeerId;
    }
    if(asAllChats) {
      li.dataset.isAllChats = 'true';
    }
    const statusSpan = document.createElement('span');
    statusSpan.classList.add('message-status', 'sending-status');
    const lastTimeSpan = document.createElement('span');
    lastTimeSpan.classList.add('message-time');
    const rightSpan = this.titleRight;
    rightSpan.classList.add('dialog-title-details');
    rightSpan.append(statusSpan, lastTimeSpan);
    this.subtitleRow.classList.add('dialog-subtitle', 'has-multiple-badges');
    const dom = this.dom = {
      avatarEl: avatar,
      captionDiv,
      titleSpan: peerTitle.element,
      titleSpanContainer,
      statusSpan,
      lastTimeSpan,
      lastMessageSpan: span,
      containerEl: li,
      listEl: li,
      subtitleEl: this.subtitleRow,
      titleWrapOptions
    };
    // this will never happen for migrated legacy chat
    if(!autonomous) {
      li.dialogDom = dom;
      if(isMainList && !asAllChats && appDialogsManager.forumTab?.peerId === peerId && !threadId) {
        li.classList.add('is-forum-open');
      }
    }
    if(isActive) {
      appDialogsManager.setDialogActive(li, true);
    }
  }

  destroy() {
    this.middlewareHelper?.destroy();
    disposeTextHighlight(this.dom);
  }

  updateTitle(fromName) {
    return this.peerTitle.update({fromName});
  }

  remove() {
    this.destroy();
    this.dom.listEl.remove();
  }

  setMuted(isMuted, transitionDuration = 0) {
    const {dom} = this;
    const wasMuted = dom.listEl.classList.contains('is-muted') &&
      !dom.listEl.classList.contains('backwards');
    if(isMuted === wasMuted) {
      return;
    }
    SetTransition({
      element: dom.listEl,
      className: 'is-muted',
      forwards: isMuted,
      duration: transitionDuration
    });
  }

  getBadgeHost() {
    return this.dom.recentTopicsSpan || this.dom.subtitleEl;
  }

  syncBadgeHost() {
    const host = this.getBadgeHost();
    if(!host) {
      return;
    }
    const keys = [
      'pinnedBadge',
      'unreadBadge',
      'mentionsBadge',
      'reactionsBadge',
      'pollVotesBadge',
      'botAppButton'
    ];
    for(const key of keys) {
      const badge = this.dom[key];
      if(badge && badge.parentElement !== host) {
        host.append(badge);
      }
    }
  }

  createPinnedBadge() {
    createBadgeEl(
      this.dom,
      'pinnedBadge',
      `dialog-subtitle-badge badge badge-icon badge-${BADGE_SIZE} dialog-subtitle-badge-pinned`,
      this.getBadgeHost(),
      (badge) => {
        badge.append(Icon('pinnedchat_filled'));
        const {peerId, threadId} = this.dom.listEl.dataset;
        const saved = threadId && peerId.toPeerId() === backend.session.peekMyId();
        if(backend.supports('dialogs.reorder') && (saved || REAL_FOLDERS.has(this.filterId))) {
          badge.dataset.dialogListAction = 'true';
          badge.classList.add('pin-handle');
          badge.tabIndex = 0;
          badge.title = I18n.format('ReorderPinnedChat', true);
          badge.setAttribute('aria-label', badge.title);
          badge.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown');
        }
      }
    );
  }

  createUnreadBadge() {
    createBadgeEl(
      this.dom,
      'unreadBadge',
      `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} dialog-subtitle-badge-unread`,
      this.dom.recentTopicsSpan || this.dom.subtitleEl
    );
  }

  createUnreadAvatarBadge() {
    createBadgeEl(
      this.dom,
      'unreadAvatarBadge',
      `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} avatar-badge`,
      this.dom.listEl
    );
  }

  createMentionsBadge() {
    createBadgeEl(
      this.dom,
      'mentionsBadge',
      `dialog-subtitle-badge badge badge-${BADGE_SIZE} mention mention-badge dialog-subtitle-badge-mention`,
      this.getBadgeHost(),
      (badge) => setBadgeContent(badge, '@')
    );
  }

  createReactionsBadge() {
    createBadgeEl(
      this.dom,
      'reactionsBadge',
      `dialog-subtitle-badge badge badge-icon badge-${BADGE_SIZE} reaction-badge dialog-subtitle-badge-reaction`,
      this.getBadgeHost(),
      (badge) => badge.append(Icon('reactions_filled'))
    );
  }

  createPollVotesBadge() {
    createBadgeEl(
      this.dom,
      'pollVotesBadge',
      `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} poll-vote-badge dialog-subtitle-badge-pollvote`,
      this.getBadgeHost(),
      (badge) => badge.append(Icon('poll'))
    );
  }

  createBotAppButton() {
    if(this.dom.botAppButton) {
      return;
    }
    const button = this.dom.botAppButton = Button(
      `dialog-subtitle-badge badge badge-${BADGE_SIZE} btn-color-primary dialog-subtitle-badge-bot-app`,
      {text: 'Open', noRipple: true, asDiv: !Modes.a11y}
    );
    // * every such button says "Open" - it is the bot's name that tells them apart
    const {titleSpan} = this.dom;
    titleSpan.id ||= `dialog-title-${++nextBotAppTitleId}`;
    button.setAttribute('aria-describedby', titleSpan.id);
    // * the list opens the chat on a press anywhere in the row (setListClickListener), but not on this
    button.dataset.dialogListAction = 'true';
    button.addEventListener('click', (e) => {
      cancelEvent(e); // * the row is a link
      const peerId = this.dom.listEl.dataset.peerId.toPeerId();
      // * turning the confirmation down rejects, and leaves nothing to do
      appImManager.openWebApp({botId: peerId.toUserId(), main: true, peerId}).catch(noop);
    });
    this.getBadgeHost().append(button);
  }

  setBadgeState(options) {
    const transitionDuration = options.transitionDuration || 0;
    this.setMuted(options.muted, transitionDuration);
    const previous = this.lastBadgeState;
    const botApp = !!options.botApp;
    // * the bot's button takes the pin's place instead of covering it, as the unread badge does
    const pinned = options.pinned && !botApp;
    const mounted = {
      pinnedBadge: !!this.dom.pinnedBadge,
      unreadBadge: !!this.dom.unreadBadge,
      unreadAvatarBadge: !!this.dom.unreadAvatarBadge,
      mentionsBadge: !!this.dom.mentionsBadge,
      reactionsBadge: !!this.dom.reactionsBadge,
      pollVotesBadge: !!this.dom.pollVotesBadge,
      botAppButton: !!this.dom.botAppButton
    };
    const states = [
      ['pinnedBadge', pinned],
      ['unreadBadge', options.unread],
      ['unreadAvatarBadge', options.unreadAvatar],
      ['mentionsBadge', options.mentions],
      ['reactionsBadge', options.reactions],
      ['pollVotesBadge', options.pollVotes],
      ['botAppButton', botApp]
    ];
    // * the bot's button and the badges of the subtitle take turns in one place, so whatever
    // * leaves it to the other leaves from where it stands - measured before the newcomer is
    // * appended and pushes it aside
    if(transitionDuration && previous && previous.botAppButton !== botApp) {
      this.holdBadgesInPlace(states
        .filter(([key, visible]) => key !== 'unreadAvatarBadge' && !visible && previous[key] && this.dom[key])
        .map(([key]) => this.dom[key]));
    }
    if(pinned) {
      this.createPinnedBadge();
    }
    if(options.unread) {
      this.createUnreadBadge();
    }
    if(options.unreadAvatar) {
      this.createUnreadAvatarBadge();
    }
    if(options.mentions) {
      this.createMentionsBadge();
    }
    if(options.reactions) {
      this.createReactionsBadge();
    }
    if(options.pollVotes) {
      this.createPollVotesBadge();
    }
    if(botApp) {
      this.createBotAppButton();
    }
    const subtitleBadgesLength = [
      pinned,
      options.unread,
      options.mentions,
      options.reactions,
      options.pollVotes,
      botApp
    ].filter(Boolean).length;
    const hasOnlyPinnedBadge = pinned && subtitleBadgesLength === 1;
    if(!previous || previous.hasOnlyPinnedBadge !== hasOnlyPinnedBadge) {
      SetTransition({
        element: this.subtitleRow,
        className: 'has-only-pinned-badge',
        forwards: hasOnlyPinnedBadge,
        duration: transitionDuration
      });
    }
    for(const [key, visible] of states) {
      if(!this.dom[key]) {
        continue;
      }
      // an already mounted badge that keeps its visibility needs no transition
      if(mounted[key] && previous?.[key] === visible) {
        continue;
      }
      this.toggleBadgeByKey(key, visible, mounted[key], !transitionDuration);
    }
    if(options.unread && this.dom.unreadBadge) {
      if(options.unreadText !== undefined && options.unreadText !== previous?.unreadText) {
        setBadgeContent(this.dom.unreadBadge, options.unreadText);
      }
      this.dom.unreadBadge.classList.add('unread');
      this.dom.unreadBadge.classList.toggle('mention', !!options.unreadMention);
    }
    if(options.unreadAvatar && this.dom.unreadAvatarBadge) {
      if(options.unreadAvatarText !== undefined && options.unreadAvatarText !== previous?.unreadAvatarText) {
        setBadgeContent(this.dom.unreadAvatarBadge, options.unreadAvatarText);
      }
      this.dom.unreadAvatarBadge.classList.add('unread');
      this.dom.unreadAvatarBadge.classList.toggle('mention', !!options.unreadMention);
    }
    this.lastBadgeState = {
      pinnedBadge: pinned,
      unreadBadge: options.unread,
      unreadAvatarBadge: options.unreadAvatar,
      mentionsBadge: options.mentions,
      reactionsBadge: options.reactions,
      pollVotesBadge: options.pollVotes,
      botAppButton: botApp,
      hasOnlyPinnedBadge,
      unreadText: options.unreadText,
      unreadAvatarText: options.unreadAvatarText
    };
  }

  holdBadgesInPlace(badges) {
    const row = this.subtitleRow;
    if(!badges.length || !row.isConnected) {
      return;
    }
    // * all measured before any is lifted, as lifting one moves the rest
    const isRTL = I18n.getIsRTL();
    const width = row.clientWidth;
    const places = badges.map((badge) => ({
      badge,
      top: badge.offsetTop,
      inlineEnd: isRTL ? badge.offsetLeft : width - badge.offsetLeft - badge.offsetWidth
    }));
    for(const {badge, top, inlineEnd} of places) {
      badge.style.setProperty('--held-top', top + 'px');
      badge.style.setProperty('--held-inline-end', inlineEnd + 'px');
      badge.classList.add('is-held-in-place');
    }
  }

  toggleBadgeByKey(key, hasBadge, justCreated, batch) {
    if(this.lastBadgeState && key in this.lastBadgeState) {
      this.lastBadgeState[key] = hasBadge;
    }
    // * called back before it was gone
    if(hasBadge) {
      this.dom[key].classList.remove('is-held-in-place');
    }
    SetTransition({
      element: this.dom[key],
      className: 'is-visible',
      forwards: hasBadge,
      duration: batch ? 0 : BADGE_TRANSITION_TIME,
      onTransitionEnd: hasBadge ? undefined : () => {
        this.dom[key].remove();
        delete this.dom[key];
      },
      useRafs: !justCreated || !isInDOM(this.dom[key]) ? 2 : 0
    });
  }
}
