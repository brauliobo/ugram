import {describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    });
  }
});

import backend from '@backend';
import {
  EntityKind,
  InputMediaKind,
  ParticipantsFilterKind,
  ReactionKind,
  ReplyTargetKind,
  SearchFilterKind,
  TypingActionKind,
  WebFileKind
} from '@backend/model';
import ReplyKeyboard from '@components/chat/replyKeyboard';
import {draftAndStateMethods} from '@components/chat/input/draftsAndState';

describe('W2b mutation-free entity handling', () => {
  it('tracks used force-reply markups in UI WeakSet without mutating frozen entity', async() => {
    const frozenMarkup = Object.freeze({
      _: 'replyKeyboardForceReply',
      mid: 42,
      pFlags: Object.freeze({})
    });
    const initMessageReply = vi.fn();
    const kb = Object.create(ReplyKeyboard.prototype);
    kb.peerId = 123;
    kb.ephemeralMode = false;
    kb.chatInput = {
      chat: {historyStorageNoThreadId: {replyMarkup: frozenMarkup}},
      initMessageReply
    };

    await kb.checkForceReply();
    expect(initMessageReply).toHaveBeenCalledTimes(1);
    expect(initMessageReply).toHaveBeenCalledWith({replyToMsgId: 42});
    expect(frozenMarkup.pFlags.used).toBeUndefined();

    // Second call with the same markup must not re-trigger reply
    await kb.checkForceReply();
    expect(initMessageReply).toHaveBeenCalledTimes(1);
  });

  it('skips force-reply when hidden or already marked used by backend', async() => {
    const initMessageReply = vi.fn();
    const kb = Object.create(ReplyKeyboard.prototype);
    kb.peerId = 123;
    kb.ephemeralMode = false;
    kb.chatInput = {
      chat: {
        historyStorageNoThreadId: {
          replyMarkup: Object.freeze({_: 'replyKeyboardForceReply', mid: 99, pFlags: Object.freeze({hidden: true})})
        }
      },
      initMessageReply
    };

    await kb.checkForceReply();
    expect(initMessageReply).not.toHaveBeenCalled();

    kb.chatInput.chat.historyStorageNoThreadId.replyMarkup = Object.freeze({
      _: 'replyKeyboardForceReply',
      mid: 100,
      pFlags: Object.freeze({used: true})
    });
    await kb.checkForceReply();
    expect(initMessageReply).not.toHaveBeenCalled();
  });

  it('builds draft without no_webpage when ignoreNoWebpage is set instead of mutating pFlags', () => {
    const inputEl = document.createElement('div');
    inputEl.textContent = 'hello world';
    const ctx = {
      messageInputField: {input: inputEl},
      replyToMsgId: 77,
      willSendWebPage: Object.freeze({_: 'webPage', url: 'https://example.com', pFlags: Object.freeze({has_large_media: true})}),
      webPageOptions: {largeMedia: true},
      noWebPage: true,
      invertMedia: true,
      chat: {isBotforum: false, threadId: 10},
      getReplyTo: () => ({
        replyToMsgId: 77,
        replyToPeerId: 5,
        replyToQuote: {text: 'q', entities: [], offset: 1}
      }),
      effect: () => 'eff_1'
    };

    const withNoWebpage = draftAndStateMethods.getCurrentInputAsDraft.call(ctx, true);
    expect(withNoWebpage._).toBe('draftMessage');
    expect(withNoWebpage.pFlags.no_webpage).toBe(true);
    expect(withNoWebpage.pFlags.invert_media).toBe(true);
    expect(withNoWebpage.reply_to).toEqual({
      _: 'inputReplyToMessage',
      reply_to_msg_id: 77,
      top_msg_id: 10,
      reply_to_peer_id: 5,
      quote_text: 'q',
      quote_entities: [],
      quote_offset: 1
    });
    expect(withNoWebpage.media).toEqual({
      _: 'inputMediaWebPage',
      pFlags: {force_large_media: true, force_small_media: undefined, optional: true},
      url: 'https://example.com'
    });
    expect(withNoWebpage.effect).toBe('eff_1');

    const withoutNoWebpage = draftAndStateMethods.getCurrentInputAsDraft.call(ctx, true, {ignoreNoWebpage: true});
    expect(withoutNoWebpage._).toBe('draftMessage');
    expect('no_webpage' in withoutNoWebpage.pFlags).toBe(false);
    expect(withoutNoWebpage.pFlags.invert_media).toBe(true);
  });
});

describe('W2b Input* payload parity and model helpers', () => {
  it('produces exact Telegram Input* payloads through backend.model.input', () => {
    expect(backend.model.input.typingAction(TypingActionKind.CANCEL)).toEqual({_: 'sendMessageCancelAction'});
    expect(backend.model.input.typingAction(TypingActionKind.TYPING)).toEqual({_: 'sendMessageTypingAction'});
    expect(backend.model.input.searchFilter(SearchFilterKind.EMPTY)).toEqual({_: 'inputMessagesFilterEmpty'});
    expect(backend.model.input.searchFilter(SearchFilterKind.PINNED)).toEqual({_: 'inputMessagesFilterPinned'});
    expect(backend.model.input.participantsFilter(ParticipantsFilterKind.SEARCH, 'bob')).toEqual({
      _: 'channelParticipantsSearch',
      q: 'bob'
    });
    expect(backend.model.input.participantsFilter(ParticipantsFilterKind.RECENT)).toEqual({
      _: 'channelParticipantsRecent'
    });
    expect(backend.model.input.textWithEntities('hi', [])).toEqual({
      _: 'textWithEntities',
      text: 'hi',
      entities: []
    });
    expect(backend.model.input.webFileLocation({
      kind: WebFileKind.URL,
      webDocument: {url: 'https://cdn.example/a.jpg', access_hash: 'h1'}
    })).toEqual({
      _: 'inputWebFileLocation',
      url: 'https://cdn.example/a.jpg',
      access_hash: 'h1'
    });
    expect(backend.model.input.media({
      kind: InputMediaKind.TODO,
      othersCanAppend: true,
      othersCanComplete: false,
      title: 'Checklist',
      titleEntities: [],
      tasks: [{id: 1, text: 'Task A', entities: []}]
    })).toEqual({
      _: 'inputMediaTodo',
      todo: {
        _: 'todoList',
        pFlags: {others_can_append: true, others_can_complete: undefined},
        title: {_: 'textWithEntities', text: 'Checklist', entities: []},
        list: [{_: 'todoItem', id: 1, title: {_: 'textWithEntities', text: 'Task A', entities: []}}]
      }
    });
    expect(backend.model.input.replyTarget({
      kind: ReplyTargetKind.MESSAGE,
      replyToMsgId: 55
    })).toEqual({
      _: 'inputReplyToMessage',
      reply_to_msg_id: 55
    });
    expect(backend.model.input.reaction({kind: ReactionKind.PAID})).toEqual({_: 'reactionPaid'});
    expect(backend.model.input.reaction({kind: ReactionKind.EMOJI, emoticon: '👍'})).toEqual({
      _: 'reactionEmoji',
      emoticon: '👍'
    });
    expect(backend.model.input.reaction({kind: ReactionKind.CUSTOM_EMOJI, documentId: '777'})).toEqual({
      _: 'reactionCustomEmoji',
      document_id: '777'
    });
    expect(backend.model.input.reactionCount({
      reaction: backend.model.input.reaction({kind: ReactionKind.PAID}),
      count: 0
    })).toEqual({
      _: 'reactionCount',
      reaction: {_: 'reactionPaid'},
      count: 0
    });
    expect(backend.model.entity.create(EntityKind.MENTION_NAME, {length: 3, offset: 0, user_id: 9})).toEqual({
      _: 'messageEntityMentionName',
      length: 3,
      offset: 0,
      user_id: 9
    });
    expect(backend.model.entity.create(EntityKind.CUSTOM_EMOJI, {document_id: '55', length: 2, offset: 0})).toEqual({
      _: 'messageEntityCustomEmoji',
      document_id: '55',
      length: 2,
      offset: 0
    });
  });

  it('covers added W2b model predicates with strict booleans', () => {
    expect(backend.model.peer.hasSettingFlag({pFlags: {add_contact: true}}, 'add_contact')).toBe(true);
    expect(backend.model.peer.hasSettingFlag({pFlags: {}}, 'add_contact')).toBe(false);
    expect(backend.model.peer.hasSettingFlag(undefined, 'add_contact')).toBe(false);
    expect(backend.model.peer.areAllGiftsDisallowed({
      disallowed_gifts: {
        pFlags: {
          disallow_unlimited_stargifts: true,
          disallow_limited_stargifts: true,
          disallow_unique_stargifts: true,
          disallow_premium_gifts: true,
          disallow_stargifts_from_channels: true
        }
      }
    })).toBe(true);
    expect(backend.model.peer.areAllGiftsDisallowed({disallowed_gifts: {pFlags: {disallow_premium_gifts: true}}})).toBe(false);
    expect(backend.model.media.isInputWebPage({_: 'inputMediaWebPage', url: 'https://a.test'})).toBe(true);
    expect(backend.model.media.isInputWebPage({_: 'messageMediaWebPage'})).toBe(false);
    expect(backend.model.media.audioAttribute({
      _: 'document',
      attributes: [{_: 'documentAttributeAudio', duration: 12, pFlags: {voice: true}}]
    })).toEqual({_: 'documentAttributeAudio', duration: 12, pFlags: {voice: true}});
    expect(backend.model.message.createReplyMediaStub({_: 'messageMediaPhoto'})).toEqual({
      _: 'message',
      pFlags: {},
      id: 0,
      date: 0,
      message: '',
      peer_id: undefined,
      media: {_: 'messageMediaPhoto'}
    });
    expect(backend.model.dialog.draftsAreEqual(
      backend.model.input.draft({date: 1, message: 'a'}),
      backend.model.input.draft({date: 2, message: 'a'})
    )).toBe(true);
  });

  it('covers N1 Telegram ID, storage key, config limit, command, and poll restriction helpers', () => {
    expect(backend.model.message.clearId(100, false)).toBe(100);
    expect(backend.model.message.isTempId(10.5)).toBe(true);
    expect(backend.model.message.isTempId(10)).toBe(false);
    expect(backend.model.message.historyStorageType({peerId: 1})).toBe('history');
    expect(backend.model.message.historyStorageKey({type: 'history', peerId: 1})).toBe('history_1');
    expect(backend.model.dialog.key({_: 'forumTopic', id: 7})).toBe(7);
    expect(backend.model.peer.appConfigLimit({recommended_channels_limit_default: 10}, 'recommendedChannels', false)).toBe(10);
    expect(backend.model.keyboard.inlineQueryId('q1', 'r2')).toBe('q1_r2');
    expect(backend.model.keyboard.resolveEphemeralCommand('hello', [])).toEqual({state: 'none'});
    expect(backend.model.poll.parseVoteRestrictionError('POLL_SUBSCRIBERS_ONLY')).toBe('subscribersOnly');
    expect(backend.model.poll.isExpiringVoteRestriction('subscribersOnly')).toBe(true);
    expect(backend.model.poll.isExpiringVoteRestriction('countries')).toBe(false);
    expect(backend.model.poll.voteRestrictionExpiryMs()).toBe(10 * 60 * 1000);
    expect(backend.model.poll.isVoteRestrictionActive({restriction: 'countries', updatedAt: 0}, Date.now())).toBe(true);
    expect(backend.model.poll.activeVoteRestriction({
      restriction: 'countries',
      hasVoted: false,
      closed: false,
      creator: false,
      isRegularMessage: true
    })).toBe('countries');
  });
});
