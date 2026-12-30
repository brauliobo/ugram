import {readFileSync} from 'node:fs';
import path from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof globalThis.Worker === 'undefined') {
    globalThis.Worker = class MockWorker {
      addEventListener() {}
      removeEventListener() {}
      postMessage() {}
      terminate() {}
    };
  }
  if(typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
});

vi.mock('@components/sidebarRight', () => ({
  RIGHT_COLUMN_ACTIVE_CLASSNAME: 'is-right-column-shown',
  default: {
    getTab: () => undefined,
    replaceSharedMediaTab: vi.fn(),
    sidebarEl: document.createElement('div')
  }
}));

import '@helpers/peerIdPolyfill';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {ApiManagerProxy} from '@lib/apiManagerProxy';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {reconcileDialogList} from '@stores/dialogs';
import {REPLIES_HIDDEN_CHANNEL_ID, REPLIES_PEER_ID} from '@appManagers/constants';
import {AnimationIntersector} from '@components/animationIntersector';
import animationIntersector from '@components/animationIntersector';
import Chat from '@components/chat/chat';
import {ChatType} from '@components/chat/chatType';
import {APP_TABS, AppImManager, MAX_CACHED_CHATS} from '@lib/appImManager';
import LruCache from '@helpers/lruCache';
import {renderEmojis, emojiRenderers} from '@lib/customEmoji/renderer/state';
import {CustomEmojiRendererElement} from '@lib/customEmoji/renderer';
import StickersTabCategory, {EmoticonsTabStyles} from '@components/emoticonsDropdown/category';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import SortedUserList from '@components/sortedUserList';
import {getMiddleware} from '@helpers/middleware';
import BubbleGroups, {BubbleGroup} from '@components/chat/bubbleGroups';
import {MessageRender} from '@components/chat/messageRender';
import Scrollable from '@components/scrollable';
import ScrollSaver from '@helpers/scrollSaver';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

const ROOT = path.resolve(process.cwd());

function createProxyHarness(mirrors = {}) {
  const proxy = Object.create(ApiManagerProxy.prototype);
  proxy.mirrors = {
    state: {},
    peers: {},
    dialogs: {},
    messages: {},
    ...mirrors
  };
  proxy.customEmojiDocCache = new Map();
  return proxy;
}

describe('Live-profiled runtime performance optimizations', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('1. Idle CPU & compositor layer fixes (CSS & warm chat parking)', () => {
    it('gates voice-recording-dot recordBlink animation to active unpaused recording only', () => {
      const scss = readFileSync(path.join(ROOT, 'src/scss/partials/_voiceRecordingPanel.scss'), 'utf8');
      const dotBlockMatch = scss.match(/&-dot\s*\{[\s\S]*?\n\s*\}/);
      expect(dotBlockMatch).toBeTruthy();
      expect(dotBlockMatch[0]).not.toContain('recordBlink');

      const recordingBlockStart = scss.indexOf('.chat-input.is-recording');
      expect(recordingBlockStart).toBeGreaterThan(-1);
      const recordingBlock = scss.slice(recordingBlockStart);
      expect(recordingBlock).toContain('&:not(.voice-recording-panel--paused) .voice-recording-dot');
      expect(recordingBlock).toContain('animation: recordBlink var(--ds-duration-long) infinite;');
    });

    it('hides warm-parked chats from compositor layerization via content-visibility: hidden', () => {
      const scss = readFileSync(path.join(ROOT, 'src/scss/partials/chat/_layout.scss'), 'utf8');
      expect(scss).toContain('&.is-warm-parked');
      expect(scss).toContain('content-visibility: hidden;');
      expect(scss).toContain('visibility: hidden;');
    });

    it('parks warm chats with is-warm-parked, preserves scroll position, and toggles animation group', () => {
      const toggleGroupSpy = vi.spyOn(animationIntersector, 'toggleIntersectionGroup').mockImplementation(() => {});
      const checkAnimSpy = vi.spyOn(animationIntersector, 'checkAnimations').mockImplementation(() => {});

      const manager = Object.create(AppImManager.prototype);
      manager.chats = [];
      manager.chatsContainer = document.createElement('div');
      manager.chatPositions = {};
      manager.tabId = APP_TABS.CHAT;
      manager.prevTab = undefined;
      manager.managers = {
        apiFileManager: {setQueueId: vi.fn()}
      };
      manager.dispatchEvent = vi.fn();
      manager.saveChatPosition = vi.fn();
      manager.selectTab = vi.fn();
      manager.warmChats = new LruCache({
        maxSize: MAX_CACHED_CHATS,
        onEvict: (_key, warmChat) => manager.destroyWarmChatInstance(warmChat)
      });

      const makeChat = (peerId, scrollPos) => {
        const container = document.createElement('div');
        container.className = 'chat tabs-tab active';
        manager.chatsContainer.append(container);
        const setScrollPositionSilently = vi.fn();
        return {
          peerId,
          type: ChatType.Chat,
          inited: true,
          animationGroup: `chat-${peerId}`,
          container,
          bubbles: {
            lazyLoadQueue: {queueId: peerId},
            scrollable: {
              scrollPosition: scrollPos,
              setScrollPositionSilently,
              onScroll: vi.fn()
            }
          },
          topbar: {pinnedMessage: {setCorrectIndex: vi.fn()}},
          publishBackground: vi.fn(() => Promise.resolve()),
          beforeDestroy: vi.fn(),
          destroy: vi.fn()
        };
      };

      const chatA = makeChat(11, 420);
      const chatB = makeChat(22, 100);
      manager.chats.push(chatB);
      manager.prevTab = chatB.container;

      expect(manager.parkWarmChat(chatA)).toBe(true);
      expect(chatA.container.classList.contains('is-warm-parked')).toBe(true);
      expect(chatA.container.classList.contains('active')).toBe(false);
      expect(chatA._warmScrollTop).toBe(420);
      expect(toggleGroupSpy).toHaveBeenCalledWith('chat-11', true);
      expect(checkAnimSpy).toHaveBeenCalledWith(true, 'chat-11');

      manager.activateWarmChat(chatA, chatB, false);
      expect(chatA.container.classList.contains('is-warm-parked')).toBe(false);
      expect(chatA.container.classList.contains('active')).toBe(true);
      expect(chatA.bubbles.scrollable.setScrollPositionSilently).toHaveBeenCalledWith(420);
      expect(toggleGroupSpy).toHaveBeenCalledWith('chat-11', false);
      expect(chatB.container.classList.contains('is-warm-parked')).toBe(true);
    });
  });

  describe('2. AnimationIntersector & Chat.destroy() detached DOM leak fixes', () => {
    it('destroyGroup removes locked and controlled items, pauses playing videos, and clears group locks', () => {
      const intersector = new AnimationIntersector();
      const video = document.createElement('video');
      Object.defineProperty(video, 'paused', {value: false, configurable: true});
      video.pause = vi.fn();
      const lottie = {paused: false, pause: vi.fn(), remove: vi.fn()};
      const lottieEl = document.createElement('div');

      intersector.addAnimation({
        animation: video,
        group: 'chat-999',
        observeElement: video,
        controlled: true,
        locked: true,
        type: 'video'
      });
      intersector.addAnimation({
        animation: lottie,
        group: 'chat-999',
        observeElement: lottieEl,
        controlled: false,
        locked: true,
        type: 'lottie'
      });
      intersector.lockGroup('chat-999');
      intersector.lockIntersectionGroup('chat-999');
      intersector.setOverrideIdleGroup('chat-999', true);

      expect(intersector.byGroups['chat-999']).toHaveLength(2);

      intersector.destroyGroup('chat-999');

      expect(intersector.byGroups['chat-999']).toBeUndefined();
      expect(intersector.byPlayer.size).toBe(0);
      expect(intersector.byElement.size).toBe(0);
      expect(intersector.lockedGroups['chat-999']).toBeUndefined();
      expect(intersector.intersectionLockedGroups['chat-999']).toBeUndefined();
      expect(intersector.overrideIdleGroups.has('chat-999')).toBe(false);
      expect(video.pause).toHaveBeenCalledTimes(1);
      expect(lottie.remove).toHaveBeenCalledTimes(1);
    });

    it('Chat.destroy calls animationIntersector.destroyGroup and destroys middlewareHelper', () => {
      const destroyGroupSpy = vi.spyOn(animationIntersector, 'destroyGroup').mockImplementation(() => {});
      const fakeChat = Object.create(Chat.prototype);
      fakeChat.animationGroup = 'chat-destroy-test';
      fakeChat.middlewareHelper = {destroy: vi.fn()};
      fakeChat.destroyMiddlewareHelper = {destroy: vi.fn()};
      fakeChat.destroySharedMediaTab = vi.fn();
      fakeChat.changeHistoryStorageKey = vi.fn();
      fakeChat.container = document.createElement('div');

      Chat.prototype.destroy.call(fakeChat);

      expect(destroyGroupSpy).toHaveBeenCalledWith('chat-destroy-test');
      expect(fakeChat.middlewareHelper.destroy).toHaveBeenCalledTimes(1);
      expect(fakeChat.destroyMiddlewareHelper.destroy).toHaveBeenCalledTimes(1);
    });
  });

  describe('3. CustomEmojiRenderer dirty-tracked offsets & detached cleanup', () => {
    it('skips getOffsets() while idle for offscreen renderers and re-reads after scroll or markOffsetsDirty', () => {
      const scrollable = document.createElement('div');
      scrollable.className = 'scrollable';
      const getOffsets = vi.fn(() => new Map());
      const diffOffsets = vi.fn(() => []);
      const renderer = {
        isConnected: true,
        offscreen: true,
        ignoreSettingDimensions: false,
        offsetsDirty: true,
        scrollListenElement: scrollable,
        rendererId: 1,
        playersSynced: new Map([[new Set(), {paused: false}]]),
        checkForAnyFrame: () => true,
        updateSuspended: vi.fn(),
        getOffsets,
        diffOffsets
      };

      const set = new Set([renderer]);
      // First tick: dirty -> reads offsets once and marks clean
      expect(renderEmojis(set)).toBe(true);
      expect(getOffsets).toHaveBeenCalledTimes(1);
      expect(renderer.offsetsDirty).toBe(false);

      // Next 10 idle ticks -> 0 getOffsets() / getBoundingClientRect() calls!
      for(let i = 0; i < 10; ++i) {
        expect(renderEmojis(set)).toBe(true);
      }
      expect(getOffsets).toHaveBeenCalledTimes(1);

      // Marking dirty (scroll / resize / intersection) triggers exactly 1 fresh read
      renderer.offsetsDirty = true;
      expect(renderEmojis(set)).toBe(true);
      expect(getOffsets).toHaveBeenCalledTimes(2);
      expect(renderer.offsetsDirty).toBe(false);
    });

    it('cleans up autoDestroyOnDisconnect renderers when removed from DOM, but survives synchronous DOM moves', async() => {
      const hostA = document.createElement('div');
      const hostB = document.createElement('div');
      document.body.append(hostA, hostB);

      const renderer = new CustomEmojiRendererElement();
      renderer.autoDestroyOnDisconnect = true;
      renderer.destroy = vi.fn(CustomEmojiRendererElement.prototype.destroy.bind(renderer));

      hostA.append(renderer);
      expect(emojiRenderers.has(renderer)).toBe(true);

      // Synchronous move from hostA -> hostB must NOT destroy the renderer
      hostB.append(renderer);
      await Promise.resolve();
      expect(renderer.destroyed).toBeFalsy();
      expect(emojiRenderers.has(renderer)).toBe(true);

      // Real removal from DOM immediately detaches from emojiRenderers and destroys on microtask
      renderer.remove();
      expect(emojiRenderers.has(renderer)).toBe(false);
      await Promise.resolve();
      expect(renderer.destroyed).toBe(true);

      hostA.remove();
      hostB.remove();
    });

    it('preserves middleware-owned renderers across virtual-list unmount and remount so topic icons stay alive', async() => {
      const host = document.createElement('div');
      document.body.append(host);

      const renderer = new CustomEmojiRendererElement();
      renderer.autoDestroyOnDisconnect = false;
      renderer.forceRender = vi.fn();

      host.append(renderer);
      expect(emojiRenderers.has(renderer)).toBe(true);

      // Virtual-list unmounts row asynchronously
      renderer.remove();
      expect(emojiRenderers.has(renderer)).toBe(false);
      await Promise.resolve();
      expect(renderer.destroyed).toBeFalsy();

      // Virtual-list remounts cached row -> renderer re-registers and stays alive
      host.append(renderer);
      expect(emojiRenderers.has(renderer)).toBe(true);
      expect(renderer.destroyed).toBeFalsy();

      renderer.destroy();
      host.remove();
    });
  });

  describe('4. ApiManagerProxy hot-path RPC short-circuits & deduplication', () => {
    it('resolves getUserStatusForSort, getUserStatus, hasRights, getAnyDialog, getMessageByPeer, and getMessageWithCommentReplies with 0 worker RPCs', async() => {
      const superInvokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockResolvedValue('worker-fallback');
      const accountNumber = getCurrentAccount();
      const userOnlineId = 1001;
      const userRecentlyId = 1002;
      const botId = 1003;
      const chatPeerId = (-2001).toPeerId(true);

      const channelMid = 0x100000000 + 55;
      const dialog = {_: 'dialog', peerId: chatPeerId, unread_count: 2};
      const mirroredMessage = {_: 'message', id: 55, mid: channelMid, peerId: chatPeerId, message: 'hi'};

      const proxy = createProxyHarness({
        peers: {
          [userOnlineId]: {
            _: 'user',
            id: userOnlineId,
            pFlags: {contact: true},
            status: {_: 'userStatusOnline', expires: 1700000000}
          },
          [userRecentlyId]: {
            _: 'user',
            id: userRecentlyId,
            pFlags: {},
            status: {_: 'userStatusRecently'}
          },
          [botId]: {
            _: 'user',
            id: botId,
            pFlags: {bot: true}
          },
          [chatPeerId]: {
            _: 'channel',
            id: 2001,
            pFlags: {megagroup: true, creator: true}
          }
        },
        dialogs: {
          [chatPeerId]: dialog
        },
        messages: {
          [`${chatPeerId}_history`]: {
            [channelMid]: mirroredMessage
          }
        }
      });

      expect(await proxy.invoke('manager', {name: 'appUsersManager', method: 'getUserStatusForSort', args: [userOnlineId], accountNumber}, false)).toBe(1700000000);
      expect(await proxy.invoke('manager', {name: 'appUsersManager', method: 'getUserStatusForSort', args: [userRecentlyId], accountNumber}, false)).toBe(3);
      expect(await proxy.invoke('manager', {name: 'appUsersManager', method: 'getUserStatusForSort', args: [{_: 'userStatusLastMonth'}], accountNumber}, false)).toBe(1);
      expect(await proxy.invoke('manager', {name: 'appUsersManager', method: 'getUserStatus', args: [userOnlineId], accountNumber}, false)).toEqual({_: 'userStatusOnline', expires: 1700000000});
      expect(await proxy.invoke('manager', {name: 'appUsersManager', method: 'getUserStatus', args: [botId], accountNumber}, false)).toBe(false);
      expect(await proxy.invoke('manager', {name: 'appChatsManager', method: 'hasRights', args: [2001, 'send_messages'], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'isContact', args: [userOnlineId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'isContact', args: [chatPeerId], accountNumber}, false)).toBe(false);
      expect(await proxy.invoke('manager', {name: 'appUsersManager', method: 'isContact', args: [botId], accountNumber}, false)).toBe(false);
      expect(await proxy.invoke('manager', {name: 'dialogsStorage', method: 'getAnyDialog', args: [chatPeerId], accountNumber}, false)).toEqual(dialog);
      expect(await proxy.invoke('manager', {name: 'appMessagesManager', method: 'getMessageByPeer', args: [chatPeerId, channelMid], accountNumber}, false)).toEqual(mirroredMessage);

      // Forum topic getAnyDialog from mirrored store
      const topic = {_: 'forumTopic', id: 9, peerId: chatPeerId, title: 'General'};
      reconcileDialogList('topics', `${chatPeerId}_9`, topic);
      expect(await proxy.invoke('manager', {name: 'dialogsStorage', method: 'getAnyDialog', args: [chatPeerId, 9], accountNumber}, false)).toEqual(topic);
      reconcileDialogList('topics', `${chatPeerId}_9`, undefined);

      // getMessageWithCommentReplies for non-grouped messages
      const commentMsg = {
        _: 'message',
        id: 70,
        peerId: chatPeerId,
        replies: {_: 'messageReplies', pFlags: {comments: true}, channel_id: 9999}
      };
      const hiddenCommentMsg = {
        _: 'message',
        id: 71,
        peerId: chatPeerId,
        replies: {_: 'messageReplies', pFlags: {comments: true}, channel_id: REPLIES_HIDDEN_CHANNEL_ID}
      };
      const repliesPeerMsg = {_: 'message', id: 72, peerId: REPLIES_PEER_ID};
      expect(await proxy.invoke('manager', {name: 'appMessagesManager', method: 'getMessageWithCommentReplies', args: [commentMsg], accountNumber}, false)).toBe(commentMsg);
      expect(await proxy.invoke('manager', {name: 'appMessagesManager', method: 'getMessageWithCommentReplies', args: [hiddenCommentMsg], accountNumber}, false)).toBeUndefined();
      expect(await proxy.invoke('manager', {name: 'appMessagesManager', method: 'getMessageWithCommentReplies', args: [repliesPeerMsg], accountNumber}, false)).toBe(repliesPeerMsg);

      expect(superInvokeSpy).not.toHaveBeenCalled();

      // Grouped message must fall through to worker
      const groupedMsg = {_: 'message', id: 73, peerId: chatPeerId, grouped_id: '12345'};
      expect(await proxy.invoke('manager', {name: 'appMessagesManager', method: 'getMessageWithCommentReplies', args: [groupedMsg], accountNumber}, false)).toBe('worker-fallback');
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);
    });

    it('deduplicates concurrent profile/settings/draft/stories/customEmoji/fullChat RPCs and invalidates cleanly', async() => {
      let resolveStories;
      let resolveProfile;
      let resolveEmoji;
      let resolveFullChat;
      const superInvokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockImplementation((_t, payload) => {
        if(payload.method === 'getPeerStoriesSegments') {
          return new Promise((r) => {
            resolveStories = r;
          });
        }
        if(payload.method === 'getProfileByPeerId') {
          return new Promise((r) => {
            resolveProfile = r;
          });
        }
        if(payload.method === 'getCustomEmojiDocument') {
          return new Promise((r) => {
            resolveEmoji = r;
          });
        }
        if(payload.method === 'getCachedFullChat') {
          return new Promise((r) => {
            resolveFullChat = r;
          });
        }
        return Promise.resolve('ok');
      });

      const accountNumber = getCurrentAccount();
      const proxy = createProxyHarness();

      // 20 concurrent getPeerStoriesSegments -> 1 worker RPC, then cached
      const storiesPs = Array.from({length: 20}, () =>
        proxy.invoke('manager', {name: 'appStoriesManager', method: 'getPeerStoriesSegments', args: [501], accountNumber}, false)
      );
      // 4 concurrent getProfileByPeerId -> 1 worker RPC
      const profilePs = Array.from({length: 4}, () =>
        proxy.invoke('manager', {name: 'appProfileManager', method: 'getProfileByPeerId', args: [501, false], accountNumber}, false)
      );
      // 5 concurrent getCustomEmojiDocument -> 1 worker RPC, then cached in customEmojiDocCache
      const emojiPs = Array.from({length: 5}, () =>
        proxy.invoke('manager', {name: 'appEmojiManager', method: 'getCustomEmojiDocument', args: ['90001'], accountNumber}, false)
      );
      // 10 concurrent getCachedFullChat -> 1 worker RPC, then cached
      const fullChatPs = Array.from({length: 10}, () =>
        proxy.invoke('manager', {name: 'appProfileManager', method: 'getCachedFullChat', args: [777], accountNumber}, false)
      );

      expect(superInvokeSpy).toHaveBeenCalledTimes(4);

      resolveStories([{length: 2, type: 'unread'}]);
      resolveProfile({_: 'userFull', id: 501});
      resolveEmoji({_: 'document', id: '90001'});
      resolveFullChat({_: 'channelFull', id: 777});

      const [storiesRes, profileRes, emojiRes, fullChatRes] = await Promise.all([
        Promise.all(storiesPs),
        Promise.all(profilePs),
        Promise.all(emojiPs),
        Promise.all(fullChatPs)
      ]);

      expect(storiesRes[0]).toEqual([{length: 2, type: 'unread'}]);
      expect(profileRes[0].id).toBe(501);
      expect(emojiRes[0].id).toBe('90001');
      expect(fullChatRes[0].id).toBe(777);

      // Cached hits require 0 worker RPCs
      await proxy.invoke('manager', {name: 'appStoriesManager', method: 'getPeerStoriesSegments', args: [501], accountNumber}, false);
      await proxy.invoke('manager', {name: 'appEmojiManager', method: 'getCustomEmojiDocument', args: ['90001'], accountNumber}, false);
      await proxy.invoke('manager', {name: 'appProfileManager', method: 'getCachedFullChat', args: [777], accountNumber}, false);
      expect(superInvokeSpy).toHaveBeenCalledTimes(4);

      // Invalidating stories for peer 501 triggers a fresh worker call
      superInvokeSpy.mockResolvedValueOnce([{length: 1, type: 'read'}]);
      proxy.invalidatePeerStoriesSegmentsCache(accountNumber, 501);
      const refreshedStories = await proxy.invoke('manager', {name: 'appStoriesManager', method: 'getPeerStoriesSegments', args: [501], accountNumber}, false);
      expect(refreshedStories).toEqual([{length: 1, type: 'read'}]);
      expect(superInvokeSpy).toHaveBeenCalledTimes(5);

      // Invalidating full peer for chat -777 triggers a fresh worker call
      superInvokeSpy.mockResolvedValueOnce({_: 'channelFull', id: 777, participants_count: 99});
      proxy.invalidateCachedFullPeerRpc(accountNumber, (777).toPeerId(true));
      const refreshedFull = await proxy.invoke('manager', {name: 'appProfileManager', method: 'getCachedFullChat', args: [777], accountNumber}, false);
      expect(refreshedFull.participants_count).toBe(99);
      expect(superInvokeSpy).toHaveBeenCalledTimes(6);
    });
  });

  describe('5. EmojiTab lazy category materialization & SortedUserList timer cleanup', () => {
    it('computes category height from pendingCount and materializes pendingUnified once on demand', () => {
      const category = new StickersTabCategory({
        id: 'Emoji.SmilesAndPeople',
        title: 'Smiles',
        overflowElement: document.createElement('div'),
        getContainerSize: () => ({width: 360, height: 400}),
        styles: EmoticonsTabStyles.Emoji,
        noMenuTab: true
      });
      category.pendingUnified = ['1f600', '1f601', '1f602', '1f603'];
      category.pendingCount = 4;

      category.setCategoryItemsHeight();
      expect(parseInt(category.elements.items.style.minHeight, 10)).toBeGreaterThan(0);

      const fakeTab = Object.create(EmojiTab.prototype);
      fakeTab.emojiVariants = {};
      fakeTab.activeElements = [];
      fakeTab.addEmojiToCategory = vi.fn(({category: cat, emoji}) => {
        cat.items.push({emoji: emoji.emoji, element: document.createElement('span')});
      });

      EmojiTab.prototype.materializeCategory.call(fakeTab, category);
      expect(fakeTab.addEmojiToCategory).toHaveBeenCalledTimes(4);
      expect(category.items).toHaveLength(4);
      expect(category.pendingUnified).toBeUndefined();
      expect(category.pendingCount).toBe(0);

      // Second call is a no-op
      EmojiTab.prototype.materializeCategory.call(fakeTab, category);
      expect(fakeTab.addEmojiToCategory).toHaveBeenCalledTimes(4);
    });

    it('clears SortedUserList SORT_INTERVAL timer when its middleware cleans up', () => {
      vi.useFakeTimers();
      const mwHelper = getMiddleware();
      const list = new SortedUserList({
        managers: {appUsersManager: {getUserStatusForSort: vi.fn()}},
        middleware: mwHelper.get()
      });
      const updateListSpy = vi.spyOn(list, 'updateList');

      mwHelper.destroy();
      vi.advanceTimersByTime(SortedUserList.SORT_INTERVAL * 3);
      expect(updateListSpy).not.toHaveBeenCalled();
    });
  });

  describe('6. Chat open, bubble groups, rich text & scroll hot-path optimizations', () => {
    it('batches updateGroupsClassNames once in BubbleGroups.mountUnmountGroups and updates first/last in O(1)', () => {
      const dateContainer = {container: document.createElement('div'), groupsLength: 0};
      const chat = {
        type: ChatType.Chat,
        peerId: 100,
        isOutMessage: () => false,
        bubbles: {
          getMiddleware: () => getMiddleware().get(),
          getDateContainerByTimestamp: () => dateContainer,
          deleteEmptyDateGroups: vi.fn()
        }
      };
      const groups = new BubbleGroups(chat);
      const updateSpy = vi.spyOn(groups, 'updateGroupsClassNames');

      const created = [];
      for(let i = 0; i < 10; ++i) {
        const group = new BubbleGroup(chat, groups, 1700000000000);
        const bubble = document.createElement('div');
        group.items.push({bubble, mid: i + 1, timestamp: 1700000000 + i, message: {_: 'message', mid: i + 1}});
        groups.groups.unshift(group);
        created.push(group);
      }

      groups.mountUnmountGroups(created);
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(groups.groups[0].container.classList.contains('bubbles-group-last')).toBe(true);
      expect(groups.groups[groups.groups.length - 1].container.classList.contains('bubbles-group-first')).toBe(true);
      expect(groups.groups[3].container.classList.contains('bubbles-group-first')).toBe(false);
      expect(groups.groups[3].container.classList.contains('bubbles-group-last')).toBe(false);

      // Adding a new newest group moves bubbles-group-last off the previous last group
      const prevLast = groups.groups[0];
      const newest = new BubbleGroup(chat, groups, 1700000000000);
      newest.items.push({bubble: document.createElement('div'), mid: 99, timestamp: 1700000099, message: {_: 'message', mid: 99}});
      groups.groups.unshift(newest);
      groups.mountUnmountGroups([newest]);

      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(prevLast.container.classList.contains('bubbles-group-last')).toBe(false);
      expect(newest.container.classList.contains('bubbles-group-last')).toBe(true);
    });

    it('Scrollable.setScrollPositionSilently suppresses the next scroll event without listener churn', () => {
      const container = document.createElement('div');
      let scrollTopValue = 0;
      Object.defineProperty(container, 'scrollTop', {
        get: () => scrollTopValue,
        set: (v) => {
          scrollTopValue = v;
        },
        configurable: true
      });
      const addSpy = vi.spyOn(container, 'addEventListener');
      const removeSpy = vi.spyOn(container, 'removeEventListener');

      const scrollable = new Scrollable(null, 'TEST', 300, undefined, container);
      const onScrollSpy = vi.spyOn(scrollable, 'onScroll');
      addSpy.mockClear();
      removeSpy.mockClear();

      scrollable.setScrollPositionSilently(250);
      expect(addSpy).not.toHaveBeenCalled();
      expect(removeSpy).not.toHaveBeenCalled();
      expect(scrollable.ignoringNextScroll).toBe(true);

      // First scroll event (from silent set) is ignored
      container.dispatchEvent(new Event('scroll'));
      expect(onScrollSpy).not.toHaveBeenCalled();
      expect(scrollable.ignoringNextScroll).toBe(false);

      // Subsequent real scroll event is processed normally
      container.dispatchEvent(new Event('scroll'));
      expect(onScrollSpy).toHaveBeenCalledTimes(1);

      scrollable.destroy();
    });

    it('ScrollSaver.findElements locates visible bubbles via binary search without scanning all off-screen bubbles', () => {
      const container = document.createElement('div');
      container.getBoundingClientRect = () => ({top: 1000, bottom: 1300, left: 0, right: 400, width: 400, height: 300});

      let rectReads = 0;
      for(let i = 0; i < 100; ++i) {
        const bubble = document.createElement('div');
        bubble.className = 'bubble';
        const top = i * 50;
        const bottom = top + 50;
        bubble.getBoundingClientRect = () => {
          ++rectReads;
          return {top, bottom, left: 0, right: 400, width: 400, height: 50};
        };
        container.append(bubble);
      }

      const saver = new ScrollSaver({container}, '.bubble', true);
      const found = saver.findElements();

      // Viewport [1000, 1300] intersects bubbles 20..25 (6 bubbles)
      expect(found).toHaveLength(6);
      // Binary search (~7 reads) + visible window (~6 reads) << 100 linear reads
      expect(rectReads).toBeLessThan(25);
    });

    it('wrapRichText preserves nested entities and skips fragment.normalize() for single-node fragments', () => {
      const single = wrapRichText('hello world');
      expect(single.textContent).toBe('hello world');
      expect(single.childNodes.length).toBe(1);

      const nested = wrapRichText('bold italic', {
        entities: [
          {_: 'messageEntityBold', offset: 0, length: 11},
          {_: 'messageEntityItalic', offset: 5, length: 6}
        ]
      });
      expect(nested.querySelector('strong')).toBeTruthy();
      expect(nested.querySelector('strong em')?.textContent).toBe('italic');
    });

    it('MessageRender.setTime defers tooltip date formatting until hover', () => {
      const timeSpan = MessageRender.setTime({
        chatType: ChatType.Chat,
        chat: {getPostAuthor: () => undefined, isAnyGroup: false},
        isOut: true,
        message: {
          _: 'message',
          peerId: 100,
          date: 1700000000,
          pFlags: {}
        }
      });

      const inner = timeSpan.querySelector('.time-inner');
      expect(inner).toBeTruthy();
      expect(inner.title).toBe('');

      inner.dispatchEvent(new MouseEvent('mouseenter'));
      expect(inner.title.length).toBeGreaterThan(0);
    });
  });
});
