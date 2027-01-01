import appImManager, {APP_TABS} from '@lib/appImManager';
import SetTransition from '@components/singleTransition';
import findUpTag from '@helpers/dom/findUpTag';
import appSidebarLeft from '@components/sidebarLeft';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import mediaSizes from '@helpers/mediaSizes';
import appNavigationController from '@components/appNavigationController';
import appSidebarRight from '@components/sidebarRight';
import deferredPromise from '@helpers/cancellablePromise';
import cancelEvent from '@helpers/dom/cancelEvent';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import {dispatchHeavyAnimationEvent} from '@hooks/useHeavyAnimationCheck';
import shake from '@helpers/dom/shake';
import showChatPreviewPopup, {chatPreviewAnchorFromDialogRow} from '@components/popups/chatPreview';
import {ChatType} from '@components/chat/chatType';
import {ForumTab} from '@components/forumTab/forumTab';
import findForumTabByPeerId from '@components/forumTab/findForumTabByPeerId';
import shouldOpenForumAsNavigationTab from '@components/forumTab/communityOpenMode';
import ArchiveDialog, {archiveDialogTagName} from '@components/archiveDialog';
import {createArchiveDialogContextMenu} from '@components/archiveDialogContextMenu';
import {coordinateForumNavigation, getClickedRecentForumTopicId} from '@components/wrappers/recentForumTopics';
import {findDialogListElement} from '@lib/appDialogsManager/shared';
import {getPlatformShell} from '@/ugram/platform';
import backend from '@backend';
import {ChatRight} from '@backend/model';
import {FOLDER_ID_ARCHIVE} from '@backend/constants';

export const forumAndClickMethods = {
  async toggleForumTab(newTab, hideTab = this.forumTab) {
    if(!hideTab && !newTab) {
      return;
    }
    if(hideTab) {
      this.xd.getListElement(hideTab.peerId)?.classList.remove('is-forum-open');
    }
    if(hideTab === newTab) {
      newTab = undefined;
    }
    if(newTab) {
      appSidebarLeft.closeSearch();
    }
    hideTab?.toggle(false);
    const promise = newTab?.toggle(true);
    if(hideTab === this.forumTab) {
      this.forumTab = newTab;
      this.onSomeDrawerToggle?.();
    }
    if(newTab) {
      this.xd.getListElement(newTab.peerId)?.classList.add('is-forum-open');
      appImManager.selectTab(APP_TABS.CHATLIST);
    }
    if(promise) {
      await promise;
    }
    if(newTab && !this.forumNavigationItem) {
      this.forumNavigationItem = {
        type: 'forum',
        onPop: () => {
          this.forumNavigationItem = undefined;
          this.toggleForumTab();
        }
      };
      appNavigationController.pushItem(this.forumNavigationItem);
    } else if(!newTab && this.forumNavigationItem) {
      appNavigationController.removeItem(this.forumNavigationItem);
      this.forumNavigationItem = undefined;
    }
    const forwards = !!newTab;
    const useRafs = promise ? 2 : undefined;
    this.xd.toggleAvatarUnreadBadges(forwards, useRafs);
    this.transitionDrawersParent(forwards, useRafs);
  },

  transitionDrawersParent(forwards, useRafs) {
    const deferred = deferredPromise();
    const duration = 300;
    SetTransition({
      element: appSidebarLeft.sidebarEl,
      className: 'is-forum-visible',
      duration,
      forwards,
      useRafs,
      onTransitionEnd: () => {
        deferred.resolve();
      }
    });
    dispatchHeavyAnimationEvent(deferred, duration).then(() => deferred.resolve());
  },

  hasForumOpenFor(peerId) {
    return !!this.forumsTabs.get(peerId);
  },

  toggleForumTabByPeerId(peerId, show, asInnerIfAsMessages, ForumTabConstructorOverride) {
    const previousPromise = this.forumTabByPeerIdPromises.get(peerId);
    const run = () => this.toggleForumTabByPeerIdInternal(peerId, show, asInnerIfAsMessages, ForumTabConstructorOverride);
    const promise = previousPromise ?
      previousPromise.then(run, run) :
      run();
    this.forumTabByPeerIdPromises.set(peerId, promise);
    const cleanup = () => {
      if(this.forumTabByPeerIdPromises.get(peerId) === promise) {
        this.forumTabByPeerIdPromises.delete(peerId);
      }
    };
    promise.then(cleanup, cleanup);
    return promise;
  },

  async toggleForumTabByPeerIdInternal(peerId, show, asInnerIfAsMessages, ForumTabConstructorOverride) {
    if(peerId === backend.session.peekMyId()) {
      const tab = appSidebarLeft.getTab(AppSharedMediaTab);
      if(show === true || (show === undefined && !tab)) {
        AppSharedMediaTab.open(appSidebarLeft, peerId, true);
      } else {
        if(tab?.peerId === peerId) {
          tab.close();
        }
        appImManager.setPeer({peerId});
      }
      return;
    }
    const chat = !peerId.isUser() ?
      backend.peers.peek(peerId) :
      undefined;
    const community = backend.model.peer.isCommunity(chat) ? chat : undefined;
    const isCommunity = !!community;
    const canOpenCommunity = !!community && (
      backend.model.peer.isForbidden(community) ||
      !backend.model.peer.isLeft(community)
    );
    let ForumTabConstructor = ForumTabConstructorOverride;
    if(!ForumTabConstructor) {
      if(canOpenCommunity) {
        ({CommunityForumTab: ForumTabConstructor} = await import('@components/forumTab/communityForumTab'));
      } else {
        ForumTabConstructor = ForumTab.register.getEntry(peerId);
      }
    }
    if(!ForumTabConstructor) {
      return;
    }
    const dialog = await backend.dialogs.get({peerId});
    const viewAsMessages = backend.model.dialog.isViewForumAsMessages(dialog);
    if(viewAsMessages) {
      const isSamePeer = appImManager.chat?.peerId === peerId;
      appImManager[isSamePeer || !asInnerIfAsMessages ? 'setPeer' : 'setInnerPeer']({
        type: ChatType.Chat,
        peerId
      });
      return;
    }
    const history = appSidebarLeft.getHistory();
    const lastTab = history[history.length - 1];
    let forumTab;
    const asNavigationTab = shouldOpenForumAsNavigationTab({
      hasNavigationHistory: !!lastTab,
      isCommunity,
      isNarrowScreen: mediaSizes.isLessThanFloatingLeftSidebar
    });
    if(asNavigationTab) {
      const isSameTab = lastTab instanceof ForumTab && lastTab.peerId === peerId;
      const existingTab = findForumTabByPeerId(history, peerId);
      if(show === false) {
        if(isSameTab) {
          lastTab.close();
        }
        return;
      }
      if(isSameTab) {
        appSidebarLeft.closeSearch();
        if(show) {
          shake(lastTab.container);
        }
        return;
      }
      if(existingTab) {
        if(!(await appSidebarLeft.closeTabsUntilTab(existingTab))) {
          return;
        }
        appSidebarLeft.closeSearch();
        return;
      }
      forumTab = appSidebarLeft.createTab(ForumTabConstructor);
      appSidebarLeft.closeSearch();
      const openPromise = forumTab.open({peerId});
      if(isCommunity && mediaSizes.isLessThanFloatingLeftSidebar) {
        appImManager.selectTab(APP_TABS.CHATLIST);
      }
      await openPromise;
      return;
    }
    forumTab = this.forumsTabs.get(peerId);
    const isSameTab = this.forumTab && this.forumTab === forumTab;
    show ?? (show = !isSameTab);
    if(show === isSameTab) {
      if(show) {
        appSidebarLeft.closeSearch();
        shake(forumTab.container);
      }
      return;
    }
    if(show && !forumTab) {
      forumTab = new ForumTabConstructor(undefined);
      forumTab.init({peerId});
      this.forumsTabs.set(peerId, forumTab);
      this.forumsSlider.append(forumTab.container);
      forumTab.eventListener.addEventListener('destroy', () => {
        this.forumsTabs.delete(peerId);
      });
    }
    return this.toggleForumTab(forumTab);
  },

  openDialogInNewTab(element) {
    const peerId = element.dataset.peerId.toPeerId();
    const lastMsgId = +element.dataset.mid || undefined;
    const threadId = +element.dataset.threadId || undefined;
    const params = new URLSearchParams();
    params.set('p', '' + peerId);
    const communityId = +element.dataset.communityId || undefined;
    if(communityId && peerId === communityId.toChatId().toPeerId(true)) {
      params.set('community', '1');
    }
    if(lastMsgId) {
      params.set('message', '' + lastMsgId);
    }
    if(threadId) {
      params.set('thread', '' + threadId);
    }
    // * absolute, so native hosts that reject relative URLs can open it as another app window
    const url = new URL(`#/im?${params.toString()}`, location.href).href;
    getPlatformShell().openExternal?.(url);
  },

  setListClickListener({list, onFound, withContext = false, withArchiveContext = false, autonomous = false, openInner = false}) {
    let lastActiveListElement;
    const setPeerFunc = (openInner ? appImManager.setInnerPeer : appImManager.setPeer).bind(appImManager);
    const findAvatarWithStories = (target) => {
      return target.closest('.avatar.has-stories');
    };
    const getOpenStoryCallback = (target) => {
      const avatar = findAvatarWithStories(target);
      if(avatar) {
        return () => {
          appImManager.openStoriesFromAvatar(avatar);
        };
      }
      const archiveAvatar = target.closest('.archive-dialog-with-stories');
      const archiveDialog = target.closest(archiveDialogTagName);
      if(archiveAvatar && archiveDialog instanceof ArchiveDialog) {
        return () => {
          archiveDialog.controls?.openStory?.();
        };
      }
    };
    const isOpeningStoriesDisabled = () => appSidebarLeft.isCollapsed() && !appSidebarLeft.hasSomethingOpenInside();
    let willOpenStory = false;
    const setWillOpenStory = (e) => willOpenStory = !isOpeningStoriesDisabled() && !!getOpenStoryCallback(e.target);
    const isDialogListAction = (target) => !!target.closest?.('[data-dialog-list-action]');
    list.dataset.autonomous = '' + +autonomous;
    list.addEventListener('mousedown', (e) => {
      if(
        e.button !== 0 ||
        setWillOpenStory(e) ||
        isDialogListAction(e.target)
      ) {
        return;
      }
      this.log('dialogs click list');
      const target = e.target;
      const archiveElem = findUpTag(target, archiveDialogTagName);
      if(archiveElem) {
        appSidebarLeft.openArchiveTab();
        return;
      }
      const elem = findDialogListElement(target);
      if(!elem || !elem.dataset?.peerId) {
        return;
      }
      const peerId = elem.dataset.peerId.toPeerId();
      const lastMsgId = +elem.dataset.mid || undefined;
      const threadId = +elem.dataset.threadId || undefined;
      const monoforumParentPeerId = +elem.dataset.monoforumParentPeerId || undefined;
      const searchQuery = lastMsgId ? elem.dataset.searchQuery : undefined;
      const openChat = () => setPeerFunc({
        peerId: monoforumParentPeerId || peerId,
        monoforumThreadId: monoforumParentPeerId ? peerId : undefined,
        lastMsgId,
        threadId: threadId,
        highlight: searchQuery ? {type: 'search', query: searchQuery} : undefined
      });
      const isSponsored = elem.dataset.sponsored === 'true';
      if(isSponsored) {
        const chip = elem.querySelector('.sponsored-peer-chip');
        // if click was inside chip, open menu
        if(chip) {
          const rect = chip.getBoundingClientRect();
          if(e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
            if(!IS_TOUCH_SUPPORTED) {
              simulateClickEvent(chip);
            }
            return;
          }
        }
      }
      if(onFound?.(elem) === false) {
        return;
      }
      const community = !peerId.isUser() ?
        backend.peers.peek(peerId) :
        undefined;
      if(
        backend.model.peer.isCommunity(community) &&
        !backend.model.peer.isForbidden(community) &&
        !backend.model.peer.isLeft(community) &&
        !threadId
      ) {
        if(e.ctrlKey || e.metaKey) {
          this.openDialogInNewTab(elem);
          cancelEvent(e);
          return;
        }
        const isFromRightSidebar = appSidebarRight.sidebarEl.contains(elem);
        this.toggleForumTabByPeerId(peerId, isFromRightSidebar ? true : undefined, false);
        return;
      }
      // Shift+click → floating chat preview (tdesktop-style). Bypasses chat selection and
      // forum-tab toggling. Ctrl/Cmd (new-tab) takes precedence and is handled below.
      if(e.shiftKey && !e.ctrlKey && !e.metaKey && !autonomous) {
        showChatPreviewPopup({
          peerId: monoforumParentPeerId || peerId,
          monoforumThreadId: monoforumParentPeerId ? peerId : undefined,
          threadId,
          lastMsgId,
          anchor: chatPreviewAnchorFromDialogRow(elem)
        });
        cancelEvent(e);
        return;
      }
      const peer = backend.peers.peek(peerId);
      const linkedMonoforumPeerId = backend.model.peer.isMonoforum(peer) ?
        backend.model.peer.linkedMonoforumPeerId(peer) :
        undefined;
      const linkedChat = linkedMonoforumPeerId ?
        backend.peers.peek(linkedMonoforumPeerId) :
        undefined;
      if(
        backend.model.peer.isChannel(linkedChat) &&
        backend.model.peer.hasAdminRight(linkedChat, ChatRight.MANAGE_DIRECT_MESSAGES) &&
        !elem.dataset.isAllChats &&
        !lastMsgId &&
        !e.shiftKey
      ) {
        this.toggleForumTabByPeerId(peerId).then(() => {
          if(appImManager.chat?.peerId?.toChatId() !== backend.model.peer.id(linkedChat) && !mediaSizes.isLessThanFloatingLeftSidebar) {
            openChat();
          }
        });
        return;
      }
      if(backend.model.peer.isUser(peer) && backend.model.peer.isBotForumView(peer) && !lastMsgId && !threadId && !elem.dataset.isAllChats && !e.shiftKey) {
        this.toggleForumTabByPeerId(peerId).then(() => {
          if(appImManager.chat?.peerId?.toUserId() !== peer.id && !mediaSizes.isLessThanFloatingLeftSidebar) {
            openChat();
          }
        });
        return;
      }
      const isForum = !!elem.querySelector('.is-forum');
      if(isForum && !threadId && !e.shiftKey && !lastMsgId) {
        const explicitTopicId = getClickedRecentForumTopicId(e.target, elem);
        const usesForumTabs = backend.model.peer.isChannel(peer) && backend.model.peer.isForumTabs(peer);
        if(usesForumTabs) {
          this.toggleForumTab();
          void appImManager.setInnerPeer({peerId, threadId: explicitTopicId});
          return;
        }
        coordinateForumNavigation({
          explicitTopicId,
          twoPane: !mediaSizes.isLessThanFloatingLeftSidebar,
          getRecentTopics: () => this.getRecentForumTopics(peerId),
          openTopicList: () => this.toggleForumTabByPeerId(peerId, undefined, false),
          openConversation: (targetThreadId) => appImManager.setInnerPeer({peerId, threadId: targetThreadId})
        });
        return;
      }
      if(e.ctrlKey || e.metaKey) {
        this.openDialogInNewTab(elem);
        cancelEvent(e);
        return;
      }
      if(autonomous) {
        const sameElement = lastActiveListElement === elem;
        if(lastActiveListElement && !sameElement) {
          this.setDialogActiveStatus(lastActiveListElement, false);
        }
        if(elem) {
          this.setDialogActiveStatus(elem, true);
          lastActiveListElement = elem;
          this.lastActiveElements.add(elem);
        }
      } else if(elem) {
        // Optimistically highlight the clicked chat row on mousedown (0ms visual feedback)
        // instead of waiting for async setPeer -> peer_changed.
        for(const prevEl of this.lastActiveElements) {
          if(prevEl !== elem) {
            this.setDialogActiveStatus(prevEl, false);
          }
        }
        this.lastActiveElements.clear();
        this.setDialogActiveStatus(elem, true);
        this.lastActiveElements.add(elem);
      }
      if(
        (!threadId && !monoforumParentPeerId || lastMsgId) &&
        this.xd.sortedList.list === list &&
        this.xd !== this.xds[FOLDER_ID_ARCHIVE]
      ) {
        this.toggleForumTab();
      }
      openChat();
    }, {capture: true});
    // cancel link click
    // ! do not change it to attachClickEvent
    list.addEventListener('click', (e) => {
      if(isDialogListAction(e.target)) {
        return;
      }
      if(e.button === 0) {
        cancelEvent(e);
      }
      if(!willOpenStory || isOpeningStoriesDisabled()) {
        return;
      }
      const callback = getOpenStoryCallback(e.target);
      callback?.();
    }, {capture: true});
    if(withContext) {
      this.contextMenu.attach(list);
    }
    if(withArchiveContext) {
      createArchiveDialogContextMenu({
        element: list
      });
    }
  },

  createChatList(options = {}) {
    const list = document.createElement('ul');
    list.classList.add('chatlist');
    if(options.new) {
      list.classList.add('chatlist-new');
    }
    if(options.dialogSize) {
      list.classList.add('chatlist-' + options.dialogSize);
    }
    return list;
  }
};
