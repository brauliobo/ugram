import {describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  window.matchMedia = () => ({matches: false});
});

import {NULL_PEER_ID, REPLIES_PEER_ID} from '@appManagers/constants';
import {MessageActionKind, SearchFilterKind} from '@backend/model';
import backend from '@backend';
import {BubbleGroup} from '@components/chat/bubbleGroups';
import {BubblesHistoryLoaderMixin} from '@components/chat/bubbles/historyLoader';
import {BubblesPlaceholdersAndLocalMixin} from '@components/chat/bubbles/placeholdersAndLocal';
import {BubblesRenderServiceMixin} from '@components/chat/bubbles/renderService';
import {IGNORE_ACTIONS, PHOTO_BUBBLE_ACTIONS, SERVICE_AS_REGULAR, serviceMessageActionsWithReply} from '@components/chat/bubbles/shared';

describe('W2a backend.model branch coverage', () => {
  describe('service message kinds', () => {
    it('keys IGNORE_ACTIONS, PHOTO_BUBBLE_ACTIONS, and serviceMessageActionsWithReply by neutral MessageActionKind', () => {
      expect(IGNORE_ACTIONS.get(MessageActionKind.HISTORY_CLEAR)).toBe(true);
      expect(IGNORE_ACTIONS.get(MessageActionKind.CONTACT_SIGN_UP)).toBe(true);
      const chatCreateFn = IGNORE_ACTIONS.get(MessageActionKind.CHAT_CREATE);
      expect(typeof chatCreateFn).toBe('function');
      expect(chatCreateFn({_: 'messageService', pFlags: {out: true}})).toBe(true);
      expect(chatCreateFn({_: 'messageService', pFlags: {}})).toBe(false);

      expect(PHOTO_BUBBLE_ACTIONS[MessageActionKind.SUGGEST_PROFILE_PHOTO]).toEqual({
        filter: SearchFilterKind.PHOTO_VIDEO,
        useSearch: false,
        suggest: true
      });
      expect(PHOTO_BUBBLE_ACTIONS[MessageActionKind.CHAT_EDIT_PHOTO]).toEqual({
        filter: SearchFilterKind.CHAT_PHOTOS
      });
      expect(serviceMessageActionsWithReply).toContain(MessageActionKind.TODO_COMPLETIONS);
      expect(serviceMessageActionsWithReply).toContain(MessageActionKind.POLL_APPEND_ANSWER);
      expect(SERVICE_AS_REGULAR.has(MessageActionKind.PHONE_CALL) || SERVICE_AS_REGULAR.size === 0).toBe(true);
    });

    it('skips ignored service actions in renderServiceMessageBranch', async() => {
      const bubble = document.createElement('div');
      const bubbleContainer = document.createElement('div');
      const resultClear = await BubblesRenderServiceMixin.renderServiceMessageBranch.call({}, {
        bubble,
        bubbleContainer,
        bubbleShell: {showService: vi.fn()},
        contentWrapper: document.createElement('div'),
        loadPromises: [],
        message: {_: 'messageService', action: {_: 'messageActionHistoryClear'}, pFlags: {}}
      });
      expect(resultClear).toBe('skip');

      const resultOwnCreate = await BubblesRenderServiceMixin.renderServiceMessageBranch.call({}, {
        bubble,
        bubbleContainer,
        bubbleShell: {showService: vi.fn()},
        contentWrapper: document.createElement('div'),
        loadPromises: [],
        message: {_: 'messageService', action: {_: 'messageActionChatCreate'}, pFlags: {out: true}}
      });
      expect(resultOwnCreate).toBe('skip');
    });
  });

  describe('sponsored and synthetic local messages', () => {
    it('builds sponsored local message with exact TL shape via backend.model.message.buildLocal', async() => {
      const savedSpy = vi.spyOn(backend.messages, 'saveMessages').mockImplementation(async(msgs) => msgs);
      const resolveSpy = vi.spyOn(backend.peers, 'resolveOutputPeer').mockResolvedValue({_: 'peerChannel', channel_id: 77});

      const ctx = {
        peerId: -77,
        chat: {type: 'chat'},
        sponsoredMessagesMids: [],
        generateLocalMessageId: BubblesPlaceholdersAndLocalMixin.generateLocalMessageId,
        generateLocalFirstMessage: BubblesPlaceholdersAndLocalMixin.generateLocalFirstMessage,
        generateSponsoredMessage: BubblesPlaceholdersAndLocalMixin.generateSponsoredMessage
      };

      const sponsoredMessage = {
        message: 'Check this out',
        entities: [{_: 'messageEntityBold', offset: 0, length: 5}],
        media: {photo: {_: 'photo', id: 'p1'}}
      };
      const msg = await ctx.generateSponsoredMessage(sponsoredMessage, 2);

      expect(msg._).toBe('message');
      expect(msg.id).toBe(-3);
      expect(msg.mid).toBe(-3);
      expect(msg.pFlags).toEqual({local: true, sponsored: true, invert_media: true});
      expect(msg.from_id).toEqual({_: 'peerUser', user_id: NULL_PEER_ID});
      expect(msg.sponsoredMessage).toBe(sponsoredMessage);
      expect(msg.media._).toBe('messageMediaWebPage');
      expect(msg.media.pFlags.force_large_media).toBe(true);
      expect(msg.media.webpage._).toBe('webPage');
      expect(msg.media.webpage.pFlags.has_large_media).toBe(true);
      expect(msg.media.webpage.photo).toEqual({_: 'photo', id: 'p1'});
      expect(ctx.sponsoredMessagesMids).toHaveLength(1);

      // Without media, optional flags stay undefined
      const plainSponsored = await ctx.generateSponsoredMessage({message: 'Text only', entities: []}, 3);
      expect(plainSponsored.media.pFlags.force_large_media).toBeUndefined();
      expect(plainSponsored.media.webpage.pFlags.has_large_media).toBeUndefined();

      savedSpy.mockRestore();
      resolveSpy.mockRestore();
    });

    it('builds bot description local message with photo/document media', () => {
      const doc = {_: 'document', id: 'd1'};
      const photo = {_: 'photo', id: 'p2'};
      const withDoc = backend.model.message.buildLocal({
        id: 0,
        mid: 0,
        peer: {_: 'peerUser', user_id: 9},
        text: 'Bot bio',
        mediaDocument: doc
      });
      expect(withDoc.media).toEqual({_: 'messageMediaDocument', document: doc, pFlags: {}});
      expect(withDoc.message).toBe('Bot bio');

      const withBoth = backend.model.message.buildLocal({
        id: 0,
        mid: 0,
        peer: {_: 'peerUser', user_id: 9},
        text: 'Bot bio',
        mediaDocument: doc,
        mediaPhoto: photo
      });
      expect(withBoth.media).toEqual({_: 'messageMediaPhoto', photo, pFlags: {}});
    });
  });

  describe('forwards from hidden users and channels', () => {
    it('resolves NULL_PEER_ID + peerTitle for forwards from hidden users', () => {
      const group = Object.create(BubbleGroup.prototype);
      group.chat = {peerId: REPLIES_PEER_ID};

      const hiddenForward = {
        _: 'message',
        fromId: NULL_PEER_ID,
        fwdFromId: undefined,
        fwd_from: {_: 'messageFwdHeader', from_name: 'Hidden Alice'}
      };
      expect(group.getAvatarOptions(hiddenForward)).toEqual({
        peerId: NULL_PEER_ID,
        peerTitle: 'Hidden Alice'
      });
    });

    it('resolves fwdFromId when forwarded from a channel', () => {
      const group = Object.create(BubbleGroup.prototype);
      group.chat = {peerId: -100};

      const channelForward = {
        _: 'message',
        fromId: -555,
        fwdFromId: -555,
        from_id: {_: 'peerChannel', channel_id: 555},
        fwd_from: {_: 'messageFwdHeader', from_id: {_: 'peerChannel', channel_id: 555}}
      };
      expect(group.getAvatarOptions(channelForward)).toEqual({
        peerId: -555,
        peerTitle: undefined
      });
    });
  });

  describe('historyLoader routing for client-only vs pending vs normal messages', () => {
    it('routes sponsored and bot description to processLocalMessageRender, and outgoing/streaming/normal to safeRenderMessage', async() => {
      const localCalls = [];
      const regularCalls = [];
      const ctx = {
        log: {bindPrefix: () => () => {}},
        chatInner: document.createElement('div'),
        scrollable: {loadedAll: {top: true, bottom: true}, container: document.createElement('div')},
        chat: {type: 'chat', getMessage: (id) => id},
        getMiddleware: () => () => true,
        processLocalMessageRender: (msg) => {
          localCalls.push(msg);
          return Promise.resolve();
        },
        safeRenderMessage: ({message}) => {
          regularCalls.push(message);
          return Promise.resolve();
        },
        renderMessagesQueue: () => {},
        onPerformHistoryResultEnd: () => {}
      };

      const sponsored = backend.model.message.buildLocal({
        id: -1, mid: -1, peer: {_: 'peerChannel', channel_id: 1}, sponsored: true, fromUserId: NULL_PEER_ID,
        sponsoredMessage: {message: 'Ad', entities: []}
      });
      const botBio = backend.model.message.buildLocal({
        id: 0, mid: 0, peer: {_: 'peerUser', user_id: 2}, text: 'Bot description'
      });
      const outgoingSending = {_: 'message', id: 10, mid: 10.1, message: 'sending...', pFlags: {out: true, is_outgoing: true}};
      const streamingBot = {_: 'message', id: 11, mid: 11, message: 'streaming...', pFlags: {currentlyTyping: true}};
      const normalMsg = {_: 'message', id: 12, mid: 12, message: 'hello', pFlags: {}};

      await BubblesHistoryLoaderMixin.performHistoryResult.call(ctx, {
        history: [sponsored, botBio, outgoingSending, streamingBot, normalMsg],
        isEnd: {top: false, bottom: false}
      }, false);

      expect(localCalls).toEqual([sponsored, botBio]);
      expect(regularCalls).toEqual([outgoingSending, streamingBot, normalMsg]);
    });
  });
});
