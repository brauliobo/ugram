import {formatDateAccordingToTodayNew} from '@helpers/date';
import rootScope from '@lib/rootScope';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import appSidebarLeft from '@components/sidebarLeft';
import replaceContent from '@helpers/dom/replaceContent';
import highlightText from '@helpers/dom/textHighlight';
import {setSendingStatus} from '@components/sendingStatus';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, NULL_PEER_ID, REAL_FOLDERS} from '@appManagers/constants';
import mediaSizes from '@helpers/mediaSizes';
import renderDialogSubtitleParts from '@components/wrappers/dialogSubtitle';
import {buildDialogSubtitleMedia} from './dialogSubtitleMedia';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {isMessageSensitive} from '@appManagers/utils/messages/isMessageRestricted';
import getMessageSenderPeerIdOrName from '@appManagers/utils/messages/getMessageSenderPeerIdOrName';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import apiManagerProxy from '@lib/apiManagerProxy';
import {readForumUnreadCount} from '@components/autonomousDialogList/localDialogsPage';
import {getDialog, getForumTopics} from '@stores/dialogs';
import getDialogMentionBadgeState from '@helpers/dialogMentionBadgeState';
import formatNumber from '@helpers/number/formatNumber';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import Icon from '@components/icon';
import {BADGE_TRANSITION_TIME} from '@components/autonomousDialogList/constants';
import {setDialogTyping} from '@components/autonomousDialogList/base';
import {getCommunityPeerSubtitle} from '@components/communities/communityPeerStatus';
import confirmationPopup from '@components/confirmationPopup';
import ListenerSetter from '@helpers/listenerSetter';
import {toastNew} from '@components/toast';
import {
  getRecentForumTopicsOwner,
  projectRecentForumTopics,
  renderRecentForumTopics
} from '@components/wrappers/recentForumTopics';
import {DialogElement} from '@lib/appDialogsManager/dialogElement';
import {
  disposeTextHighlight,
  isRenderedSubtitleIntact,
  normalizeNotifyPeerTypeSettings,
  setPromiseMiddleware
} from '@lib/appDialogsManager/shared';
import backend from '@backend';
import {MessageActionKind, PeerStatusKind} from '@backend/model';

export const dialogRenderingMethods = {
  setLastMessageN(options) {
    const promise = this.setLastMessage(options);
    return promise.catch((err) => {
      if(err?.type !== 'MIDDLEWARE') {
        this.log.error('set last message error', err);
      }
    });
  },

  // what to show instead of the last message when there is none at all
  getEmptySubtitle(peerId, listEl) {
    if(apiManagerProxy.isBotforum(peerId)) {
      return i18n('NoMessagesYet');
    }
    if(!listEl.dataset.communityDialog) {
      return;
    }
    // a community bot has no history until its chat is started
    const peer = apiManagerProxy.getPeer(peerId);
    return backend.model.peer.isBot(peer) ?
      getCommunityPeerSubtitle(peer) :
      undefined;
  },

  getLastMessageForDialog(dialog, lastMessage) {
    let draftMessage;
    const {peerId, draft} = dialog;
    const peer = apiManagerProxy.getPeer(peerId);
    const isMonoforumParent = backend.model.peer.isMonoforum(peer);
    if(!lastMessage) {
      if(
        backend.model.dialog.isDraft(draft) &&
        !isMonoforumParent &&
        (!peerId.isAnyChat() || backend.model.dialog.isForumTopic(dialog) || !apiManagerProxy.isForum(peerId))
      ) {
        draftMessage = draft;
      }
      lastMessage = dialog.topMessage;
      if(lastMessage?.mid !== dialog.top_message) {
        const trueLastMessage = apiManagerProxy.getMessageByPeer(dialog?.parentPeerId || peerId, dialog.top_message);
        if(trueLastMessage && backend.model.message.actionKind(trueLastMessage) !== MessageActionKind.CHANNEL_JOINED) {
          lastMessage = trueLastMessage;
        }
      }
    }
    return {lastMessage, draftMessage};
  },

  /**
   * Everything the subtitle is rendered from, flattened into a comparable string.
   * `textColor` is deliberately left out: `setDialogActiveStatus` recolors the
   * already rendered custom emoji itself, so becoming (in)active must not cost
   * a re-render.
   */
  getLastMessageRenderKey(options) {
    const {lastMessage, draftMessage} = options;
    const message = lastMessage;
    const media = lastMessage && backend.model.message.media(lastMessage, true);
    const messageMedia = message?.media;
    return [
      options.peerId,
      options.isSaved,
      options.highlightWord,
      options.noForwardIcon,
      options.subtitlePeerId,
      options.isRestricted,
      options.isSensitive,
      options.recentTopicsKey,
      draftMessage?.date,
      draftMessage?.message,
      lastMessage?._,
      lastMessage?.peerId,
      lastMessage?.mid,
      lastMessage?.date,
      message?.edit_date,
      message?.fromId,
      message?.fwdFromId,
      message?.reply_to?._,
      media?.id,
      media?.type,
      media?.thumbs?.length,
      messageMedia?.video_cover?.id,
      backend.model.media.isSpoiler(messageMedia),
      messageMedia?.ttl_seconds,
      message?.message
    ].join('\x01');
  },

  async getRecentForumTopics(peerId) {
    if(
      mediaSizes.isLessThanFloatingLeftSidebar ||
      !apiManagerProxy.isForum(peerId) ||
      apiManagerProxy.isBotforum(peerId)
    ) {
      return;
    }
    const dialogs = await backend.dialogs.getFolderDialogs(peerId, true);
    const topics = dialogs.filter((d) => backend.model.dialog.isForumTopic(d));
    return projectRecentForumTopics(topics, (topic) => {
      return apiManagerProxy.getMessageByPeer(peerId, topic.top_message)?.date || topic.date;
    });
  },

  getRecentForumTopicsForDialog(dialog) {
    const peerId = getRecentForumTopicsOwner(dialog);
    return peerId ? this.getRecentForumTopics(peerId) : undefined;
  },

  async setRecentForumTopics(dialogElement, recentTopics, middleware, isCurrent) {
    const {dom} = dialogElement;
    const renderKey = recentTopics?.key;
    if(dom.recentTopicsRenderKey === renderKey) {
      return;
    }
    if(!isCurrent()) {
      return;
    }
    if(!recentTopics?.topics?.length) {
      dom.recentTopicsRenderKey = renderKey;
      dom.recentTopicsMiddlewareHelper?.destroy();
      dom.recentTopicsMiddlewareHelper = undefined;
      dom.recentTopicsSpan?.remove();
      dom.recentTopicsSpan = undefined;
      dom.listEl.classList.remove('with-midtitle');
      dialogElement.syncBadgeHost?.();
      return;
    }
    const nextMiddlewareHelper = dialogElement.middlewareHelper.get().create();
    const wrapMiddleware = nextMiddlewareHelper.get();
    let line;
    try {
      line = await renderRecentForumTopics({
        topics: recentTopics.topics,
        middleware,
        wrapMiddleware
      });
    } catch(err) {
      nextMiddlewareHelper.destroy();
      throw err;
    }
    if(!line || !isCurrent() || !wrapMiddleware()) {
      nextMiddlewareHelper.destroy();
      return;
    }
    const midtitle = document.createElement('div');
    midtitle.className = 'row-midtitle dialog-recent-topics';
    midtitle.replaceChildren(...line.childNodes);
    const previousSpan = dom.recentTopicsSpan;
    const previousMiddlewareHelper = dom.recentTopicsMiddlewareHelper;
    if(previousSpan && previousSpan.parentNode) {
      previousSpan.replaceWith(midtitle);
    } else {
      dialogElement.container.insertBefore(midtitle, dom.subtitleEl);
    }
    dom.recentTopicsSpan = midtitle;
    dom.recentTopicsMiddlewareHelper = nextMiddlewareHelper;
    dom.recentTopicsRenderKey = renderKey;
    dom.listEl.classList.add('with-midtitle');
    dialogElement.syncBadgeHost?.();
    previousMiddlewareHelper?.destroy();
  },

  async setLastMessage({
    dialog,
    lastMessage: _lastMessage,
    dialogElement,
    highlightWord,
    isBatch = false,
    setUnread = false,
    noForwardIcon,
    setMessageId = true,
    subtitlePeerId
  }) {
    if(!dialogElement) {
      dialogElement = this.xd.getDialogElement(dialog.peerId);
      if(!dialogElement) {
        return;
      }
    }
    const {dom} = dialogElement;
    const {peerId} = dialog;
    const isSaved = backend.model.dialog.isSavedDialog(dialog);
    const {deferred: promise, middleware} = setPromiseMiddleware(dom, 'setLastMessagePromise');
    try {
      const {draftMessage, lastMessage} = this.getLastMessageForDialog(dialog, _lastMessage);
      const recentTopics = await middleware(this.getRecentForumTopicsForDialog(dialog));
      const isCurrent = () => dom.setLastMessagePromise === promise;
      if(!isCurrent()) {
        return;
      }
      await this.setRecentForumTopics(dialogElement, recentTopics, middleware, isCurrent);
      if(!isCurrent()) {
        return;
      }
      const isSearch = setUnread !== null && !setUnread;
      // * do not uncomment `setUnread` - unsetTyping right after this call will interrupt setting unread badges
      if(!isSearch) {
        this.setUnreadMessagesN({dialog, dialogElement, isBatch, setLastMessagePromise: promise});
      }
      const isRestricted = !!lastMessage && backend.model.message.isRestricted(lastMessage);
      const isSensitive = !!lastMessage && isMessageSensitive(lastMessage);
      const renderKey = this.getLastMessageRenderKey({
        peerId,
        isSaved,
        lastMessage,
        draftMessage,
        highlightWord,
        noForwardIcon,
        subtitlePeerId,
        isRestricted,
        isSensitive,
        recentTopicsKey: recentTopics?.key
      });
      // * the key is dropped for the whole render and only restored once the new
      // * subtitle is in the DOM, so a render interrupted by the middleware can
      // * never leave a stale key behind
      const previousRenderParts = dom.lastMessageRenderParts;
      const canSkipRender = dom.lastMessageRenderKey === renderKey &&
        isRenderedSubtitleIntact(dom);
      delete dom.lastMessageRenderKey;
      delete dom.lastMessageRenderParts;
      if(!lastMessage && !draftMessage && !subtitlePeerId) {
        // * not guarded by the key: the placeholder also depends on the peer being a
        // * botforum / community dialog, and rendering it costs a single element
        const emptySubtitle = this.getEmptySubtitle(peerId, dom.listEl);
        disposeTextHighlight(dom);
        dom.lastMessageSpan.replaceChildren(...(emptySubtitle ? [emptySubtitle] : []));
        if(dom.lastTimeText !== '') {
          dom.lastTimeSpan.replaceChildren();
          dom.lastTimeText = '';
        }
        dom.lastTimeTimestamp = undefined;
        dom.lastTimeDayKey = undefined;
        delete dom.listEl.dataset.mid;
        delete dom.listEl.dataset.searchQuery;
        dom.lastMessageRenderKey = renderKey;
        dom.lastMessageRenderParts = emptySubtitle ? [emptySubtitle] : [];
        promise.resolve();
        return;
      }
      // set it before content so won't have bug in appSearch
      if(isSearch && setMessageId && lastMessage) {
        dom.listEl.dataset.mid = '' + lastMessage.mid;
        const replyTo = lastMessage.reply_to;
        if(backend.model.message.isForumTopicReply(replyTo)) {
          dom.listEl.dataset.threadId = '' + backend.model.message.threadId(lastMessage);
        }
      }
      // * the click on the row carries the query on to the chat, so the found text
      // * lights up in the bubble too
      if(highlightWord) {
        dom.listEl.dataset.searchQuery = highlightWord;
      } else {
        delete dom.listEl.dataset.searchQuery;
      }
      let renderedParts = canSkipRender ? previousRenderParts : undefined;
      if(!canSkipRender) {
        const {mediaParts, withoutMediaType} = (lastMessage && !draftMessage && !isRestricted)
          ? buildDialogSubtitleMedia({
            lastMessage,
            isSensitive,
            middleware: this.stateMiddlewareHelper.get()
          })
          : {mediaParts: [], withoutMediaType: false};
        const parts = await renderDialogSubtitleParts({
          peerId,
          isSaved,
          lastMessage,
          draftMessage,
          noForwardIcon,
          mediaParts,
          withoutMediaType,
          prependPeerId: subtitlePeerId,
          middleware,
          messageRenderer: wrapMessageForReply,
          peerTitleRenderer: wrapPeerTitle,
          textColor: this.getTextColor(dom.listEl.classList.contains('active'))
        });
        dom.lastMessageSpan.classList.add('dialog-subtitle-flex');
        disposeTextHighlight(dom);
        dom.lastMessageSpan.replaceChildren(...parts);
        renderedParts = parts;
        // * the last part is the message text itself (the ones before are the sender, the
        // * draft label, media thumbs) — that is where the query was matched
        if(highlightWord && lastMessage) {
          dom.textHighlight = highlightText({
            container: parts[parts.length - 1],
            match: {type: 'search', query: highlightWord}
          });
        }
      }
      // * the label is relative to the current day, so it is refreshed even when
      // * the subtitle itself was left alone
      if(lastMessage || draftMessage) {
        const date = draftMessage ? Math.max(draftMessage.date, lastMessage?.date || 0) : lastMessage.date;
        const dayKey = Math.floor(Date.now() / 60000);
        if(
          dom.lastTimeTimestamp !== date ||
          dom.lastTimeDayKey !== dayKey ||
          !dom.lastTimeSpan.childNodes.length
        ) {
          const formattedDate = formatDateAccordingToTodayNew(new Date(date * 1000));
          const nextTimeText = formattedDate?.textContent ?? '';
          if(dom.lastTimeText !== nextTimeText || !dom.lastTimeSpan.childNodes.length) {
            replaceContent(dom.lastTimeSpan, formattedDate);
            dom.lastTimeText = nextTimeText;
          }
          dom.lastTimeTimestamp = date;
          dom.lastTimeDayKey = dayKey;
        }
      } else if(dom.lastTimeText !== '') {
        dom.lastTimeSpan.textContent = '';
        dom.lastTimeText = '';
        dom.lastTimeTimestamp = undefined;
        dom.lastTimeDayKey = undefined;
      }
      dom.lastMessageRenderKey = renderKey;
      dom.lastMessageRenderParts = renderedParts;
      promise.resolve();
    } catch(err) {
      promise.reject(err);
      throw err;
    } finally {
      if(!promise.isFulfilled && !promise.isRejected) {
        promise.resolve();
      }
    }
  },

  setUnreadMessagesN(options) {
    return this.setUnreadMessages(options).catch((err) => {
      if(err?.type !== 'MIDDLEWARE') {
        this.log?.error('set unread messages error', err);
      }
    });
  },

  async setUnreadMessages({dialog, dialogElement, isBatch = false, setLastMessagePromise, forumUnreadCount: resolvedForumUnreadCount}) {
    const {dom} = dialogElement;
    if(!dom) {
      return;
    }
    const isTopic = backend.model.dialog.isForumTopic(dialog);
    const isSaved = backend.model.dialog.isSavedDialog(dialog);
    const isMonoforumThread = backend.model.dialog.isMonoforumDialog(dialog);
    const isAllChats = !!dialogElement?.dom?.listEl?.dataset?.isAllChats;
    const {deferred, middleware} = setPromiseMiddleware(dom, 'setUnreadMessagePromise');
    try {
      const {peerId} = dialog;
      const shouldCheckForumUnread = peerId.isAnyChat() && !isTopic && apiManagerProxy.isForum(peerId) && !backend.model.dialog.isViewForumAsMessages(dialog);
      const notifySettings = dialog.notify_settings;
      let localMuted;
      if(peerId === rootScope.myId) {
        localMuted = false;
      } else if(!isTopic && notifySettings) {
        if(notifySettings.mute_until !== undefined || notifySettings.silent !== undefined) {
          localMuted = backend.model.notification.isMuted(notifySettings);
        } else if(this.notifyPeerTypeSettings && !apiManagerProxy.getPeer(peerId)?.linked_community_id) {
          const peerTypeKey = peerId.isUser() ? 'notifyUsers' : (apiManagerProxy.isBroadcast(peerId) ? 'notifyBroadcasts' : 'notifyChats');
          const peerTypeSettings = normalizeNotifyPeerTypeSettings(this.notifyPeerTypeSettings);
          const typeSettings = peerTypeSettings?.[peerTypeKey];
          if(typeSettings) {
            localMuted = backend.model.notification.isMuted(typeSettings);
          }
        }
      }
      const activeFilterId = dialogElement.filterId !== undefined ?
        dialogElement.filterId :
        (dialogElement.isMainList ? FOLDER_ID_ALL : this.filterId);
      const renderedPinnedPeerIds = this.filtersRendered?.[activeFilterId]?.filter?.pinnedPeerIds;
      const listPinnedPeerIds = this.xds?.[activeFilterId]?.filterPinnedPeerIds;
      const localPinned = isTopic || isSaved || REAL_FOLDERS.has(activeFilterId) ?
        backend.model.dialog.isPinned(dialog) :
        (renderedPinnedPeerIds ?
          renderedPinnedPeerIds.includes(peerId) :
          (listPinnedPeerIds instanceof Set && listPinnedPeerIds.size ?
            listPinnedPeerIds.has(peerId) :
            undefined));
      const localUnread = !isSaved && Boolean(dialog.unread_count || backend.model.dialog.isUnreadMark(dialog));
      const promises = Promise.all([
        localMuted !== undefined ?
          localMuted :
          backend.account.isPeerLocalMuted({peerId: peerId, respectType: true, threadId: isTopic ? dialog.id : undefined}),
        !isSaved ? this.getLastMessageForDialog(dialog) : undefined,
        localPinned !== undefined ? localPinned : backend.dialogs.isDialogPinned(peerId, activeFilterId),
        localUnread,
        shouldCheckForumUnread ? (() => {
          if(resolvedForumUnreadCount !== undefined) {
            return resolvedForumUnreadCount;
          }
          const topics = getForumTopics(peerId);
          const localCount = topics.length ? readForumUnreadCount(topics) : {count: 0, hasUnmuted: false};
          void backend.dialogs.getForumUnreadCount(peerId, true).then((fresh) => {
            if(!fresh || (fresh.count === localCount.count && fresh.hasUnmuted === localCount.hasUnmuted)) {
              return;
            }
            this.setUnreadMessagesN({dialog, dialogElement, forumUnreadCount: fresh});
          }).catch(noop);
          return localCount;
        })() : undefined
      ]);
      let [isPeerMuted, m, isPinned, isDialogUnread, forumUnreadCount] = await middleware(promises);
      const {count: unreadTopicsCount, hasUnmuted: hasUnmutedTopic} = forumUnreadCount || {};
      const {draftMessage, lastMessage} = m || {};
      let setStatusMessage;
      if(!draftMessage && lastMessage && backend.model.message.isOut(lastMessage) && lastMessage.peerId !== rootScope.myId) {
        setStatusMessage = lastMessage;
      }
      const unreadCount = unreadTopicsCount ?? (isSaved ? 0 : dialog.unread_count);
      if(unreadTopicsCount !== undefined) {
        isDialogUnread = !!unreadCount;
      }
      if(isTopic && !isDialogUnread) {
        isDialogUnread = !getServerMessageId(dialog.read_inbox_max_id);
      }
      if(isAllChats) {
        isDialogUnread = false;
      }
      // * have to await all promises before modifying something
      if(setLastMessagePromise) {
        try {
          await middleware(setLastMessagePromise);
        } catch{
          if(dom.setUnreadMessagePromise !== deferred) {
            return;
          }
        }
      }
      const transitionDuration = isBatch ? 0 : BADGE_TRANSITION_TIME;
      dom.listEl.classList.toggle('no-unmuted-topic', !isPeerMuted && hasUnmutedTopic !== undefined && !hasUnmutedTopic);
      setSendingStatus(dom.statusSpan, isTopic && dialog.pFlags.closed ? 'premium_lock' : setStatusMessage, true);
      const hasPinnedBadge = isPinned && !isMonoforumThread && !isAllChats;
      const hasUnreadBadge = isDialogUnread;
      const hasUnreadAvatarBadge = dialogElement.isMainList !== false &&
        this.xd !== this.xds[FOLDER_ID_ARCHIVE] &&
        !isTopic &&
        !isMonoforumThread &&
        !isAllChats &&
        (!!this.forumTab || appSidebarLeft.isCollapsed()) &&
        isDialogUnread;
      // * `unreadCount` counts the unread topics for a forum, so the mention state
      // * must be derived from it too — not from `dialog.unread_count`
      const {isMention, hasMentionsBadge} = getDialogMentionBadgeState({
        unreadCount,
        unreadMessagesCount: dialog.unread_count,
        unreadMentionsCount: isSaved || isMonoforumThread ? 0 : dialog.unread_mentions_count,
        hasUnreadBadge
      });
      const hasReactionsBadge = isSaved ? false : !!dialog.unread_reactions_count;
      const hasPollVotesBadge = isSaved || isMonoforumThread ? false : !!dialog.unread_poll_votes_count;
      // * a bot's main mini app opens right from its row in the chat list, as in the official apps -
      // * where the row has nothing unread to show in its place
      dialogElement.hasBotMainApp = peerId.isUser() && backend.model.peer.isBotHasMainApp(apiManagerProxy.getUser(peerId.toUserId()));
      const hasBotAppButton = !!dialogElement.isMainList &&
        dialogElement.hasBotMainApp &&
        !hasUnreadBadge &&
        !hasMentionsBadge &&
        !hasReactionsBadge &&
        !hasPollVotesBadge;
      let unreadBadgeText;
      if(hasUnreadBadge) {
        unreadBadgeText = isMention ? '@' : '' + (unreadCount ? formatNumber(unreadCount, 1) : ' ');
      }
      dialogElement.setBadgeState({
        muted: isPeerMuted,
        pinned: hasPinnedBadge,
        unread: hasUnreadBadge,
        unreadText: unreadBadgeText,
        unreadMention: isMention,
        unreadAvatar: hasUnreadAvatarBadge,
        unreadAvatarText: unreadBadgeText || undefined,
        mentions: hasMentionsBadge,
        reactions: hasReactionsBadge,
        pollVotes: hasPollVotesBadge,
        botApp: hasBotAppButton,
        transitionDuration
      });
      if(isTopic && dom.unreadBadge) {
        const notVisited = isDialogUnread && unreadBadgeText === ' ';
        dom.unreadBadge.classList.toggle('not-visited', notVisited);
      }
      deferred.resolve();
    } catch(err) {
      deferred.reject(err);
      throw err;
    } finally {
      if(!deferred.isFulfilled && !deferred.isRejected) {
        deferred.resolve();
      }
    }
  },

  async getDialog(dialog, {threadOrSavedId, monoforumParentPeerId} = {}) {
    if(typeof dialog !== 'object') {
      let originalDialog;
      if(monoforumParentPeerId) {
        originalDialog = await backend.dialogs.getMonoforumDialogByParent(monoforumParentPeerId, dialog);
        if(!originalDialog) {
          return {
            peerId: dialog || NULL_PEER_ID,
            pFlags: {}
          };
        }
      } else if(threadOrSavedId) {
        if(dialog === rootScope.myId) {
          originalDialog = await backend.dialogs.getAnyDialog(dialog, threadOrSavedId);
          if(!originalDialog) {
            const peerId = dialog || NULL_PEER_ID;
            return {
              peerId,
              pFlags: {}
            };
          }
        } else {
          originalDialog = await backend.dialogs.getForumTopic(dialog, threadOrSavedId);
          if(!originalDialog) {
            const peerId = dialog || NULL_PEER_ID;
            return {
              peerId,
              pFlags: {}
            };
          }
        }
      } else {
        originalDialog = getDialog(dialog) || await backend.messages.getDialogOnly(dialog);
        if(!originalDialog) {
          const peerId = dialog || NULL_PEER_ID;
          return {
            peerId,
            peer: await backend.peers.resolveOutputPeer(peerId),
            pFlags: {}
          };
        }
      }
      return originalDialog;
    }
    return dialog;
  },

  addListDialog(options) {
    options.autonomous = false;
    options.withStories = true;
    const ret = this.addDialogNew(options);
    if(ret) {
      const promise = this.initDialog(ret, options);
      if(options.isBatch) {
        void promise.catch(noop);
      } else {
        options.loadPromises?.push(promise);
      }
      options.onInitPromise?.(promise);
    }
    if(ret && this.lazyLoadQueue) {
      const div = ret.dom.listEl;
      const lazyLoadElement = {
        div,
        load: async() => {
          await pause(200);
          if(!this.lazyLoadQueue.intersector.isVisible(div)) {
            this.lazyLoadQueue.push(lazyLoadElement); // * to process again
            return;
          }
          if(appImManager.chat?.setPeerPromise) {
            this.lazyLoadQueue.push(lazyLoadElement);
            return;
          }
          const getHistoryOptions = {
            peerId: options.monoforumParentPeerId || options.peerId,
            threadId: options.threadId,
            monoforumThreadId: options.monoforumParentPeerId ? options.peerId : undefined,
            limit: 50
          };
          const readMaxId = await backend.messages.getReadMaxIdIfUnread(options.peerId, options.threadId);
          if(readMaxId) {
            const limit = Math.floor(getHistoryOptions.limit / 2);
            await backend.messages.getHistory(Object.assign({}, getHistoryOptions, {
              offsetId: readMaxId || undefined,
              backLimit: readMaxId ? limit : undefined,
              limit
            }));
          }
          return backend.messages.getHistory(getHistoryOptions);
        }
      };
      this.lazyLoadQueue.push(lazyLoadElement);
      ret.middlewareHelper.onDestroy(() => {
        this.lazyLoadQueue.delete(lazyLoadElement);
      });
    }
    return ret;
  },

  initDialog(dialogElement, options) {
    const {peerId} = options;
    const getDialogPromise = this.getDialog(options.dialog || peerId, {
      threadOrSavedId: options.threadId,
      monoforumParentPeerId: options.monoforumParentPeerId
    });
    const promise = getDialogPromise.then((dialog) => {
      const promises = [];
      const isUser = peerId.isUser();
      if(!isUser && backend.model.dialog.isDialog(dialog)) {
        promises.push(this.xd.processDialogForCallStatus(peerId, dialogElement.dom));
      }
      if(peerId !== rootScope.myId && isUser) {
        const userId = peerId.toUserId();
        const cachedUser = apiManagerProxy.getUser(userId);
        if(cachedUser) {
          const isRegular = !backend.model.peer.isBot(cachedUser) &&
            !backend.model.peer.isSupport(cachedUser) &&
            !backend.model.peer.isDeleted(cachedUser) &&
            !backend.model.peer.isSelf(cachedUser);
          if(isRegular && backend.model.peer.statusKind(cachedUser.status) === PeerStatusKind.ONLINE) {
            this.xd.setOnlineStatus(dialogElement.dom.avatarEl.node, true);
          }
        } else {
          promises.push(backend.users.getUserStatus(userId).then((status) => {
            if(backend.model.peer.statusKind(status) === PeerStatusKind.ONLINE) {
              this.xd.setOnlineStatus(dialogElement.dom.avatarEl.node, true);
            }
          }));
        }
      }
      promises.push(this.setLastMessageN({
        dialog,
        dialogElement: dialogElement,
        isBatch: options.isBatch,
        lastMessage: options.lastMessage,
        setUnread: true
      }));
      const allPromise = Promise.all(promises);
      // * a row built while the peer is already typing gets no `peer_typings` event
      // * of its own, so the indicator has to be restored here — after the subtitle
      // * is rendered, and off the returned promise so it never delays the row
      allPromise.then(() => setDialogTyping({
        dom: dialogElement.dom,
        peerId,
        threadId: backend.model.dialog.isForumTopic(dialog) ? dialog.id : undefined
      })).catch(noop);
      return allPromise;
    });
    return promise;
  },

  /**
   * use for rendering search result
   */
  addDialogAndSetLastMessage(options) {
    const {peerId, message, query} = options;
    const ret = this.addDialogNew(Object.assign({}, options, getMessageSenderPeerIdOrName(message), {peerId}));
    this.setLastMessageN({
      dialog: {_: 'dialog', peerId},
      lastMessage: message,
      dialogElement: ret,
      highlightWord: query
    });
    if(message.peerId !== peerId) {
      ret.dom.listEl.dataset.peerId = '' + message.peerId;
    }
    return ret;
  },

  addDialogNew(options) {
    const d = new DialogElement(Object.assign({autonomous: !!options.container, avatarSize: 'bigger'}, options));
    d.container.dialogElement = d;
    if(options.container) {
      const method = options.append === false ? 'prepend' : 'append';
      options.container[method](d.container);
    }
    return d;
  },

  showPollCancelConfirmation(randomId) {
    const listenerSetter = new ListenerSetter();
    let popup;
    const onSent = () => {
      toastNew({
        langPackKey: 'CancelPollConfirm.Timeout'
      });
    };
    listenerSetter.add(rootScope)('message_sent', ({tempMessage}) => {
      if(tempMessage?.random_id === randomId) {
        popup?.hide();
        onSent();
      }
    });
    confirmationPopup({
      titleLangKey: 'CancelPollConfirm.Title',
      descriptionLangKey: 'CancelPollConfirm.Description',
      button: {
        langKey: 'CancelPollConfirm.Button'
      },
      onPopup: (p) => {
        popup = p;
      }
    }).then(() => {
      backend.messages.cancelPendingMessage(randomId).then((wasCanceled) => {
        if(!wasCanceled) {
          onSent();
        }
      });
    }, noop).finally(() => {
      listenerSetter.removeAll();
    });
  }
};
