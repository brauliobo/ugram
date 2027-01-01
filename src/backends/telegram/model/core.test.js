import {describe, expect, it} from 'vitest';
import {
  DialogKind,
  DocumentKind,
  EntityKind,
  ExtendedMediaKind,
  FileLocationKind,
  FolderKind,
  MediaKind,
  MessageActionKind,
  MessageKind,
  PeerFullKind,
  PeerKind,
  PeerRefKind,
  PeerStatusKind,
  PhotoSizeKind,
  ReplyHeaderKind,
  RichBlockKind,
  RichListItemKind,
  RichTextKind,
  StatsKind,
  TypingActionKind,
  WebPageKind
} from '@backend/model/kinds.js';
import {
  canPinMessagePeer,
  isAnyGroupPeer,
  isBotPeer,
  isBroadcastGroupPeer,
  isBroadcastPeer,
  isChannelPeer,
  isForumPeer,
  isLikeGroupPeer,
  isMegagroupPeer,
  isMonoforumPeer,
  isPremiumRequiredFromPeer,
  readNoForwards,
  readStarsAmount
} from '@stores/peerFlags';
import {getMediaPreviewLabel} from '@helpers/mediaPreviewLabel';
import model from './index.js';

describe('telegram model: peer', () => {
  it('handles null, undefined, and empty constructors', () => {
    for(const empty of [undefined, null, {_: 'userEmpty'}, {_: 'chatEmpty'}]) {
      expect(model.peer.kind(empty)).toBe(PeerKind.EMPTY);
      expect(model.peer.isEmpty(empty)).toBe(true);
      expect(model.peer.isUser(empty)).toBe(false);
      expect(model.peer.isChannel(empty)).toBe(false);
      expect(model.peer.isAnyGroup(empty)).toBe(false);
      expect(model.peer.isBot(empty)).toBe(false);
    }
  });

  it('classifies exclusive peer kinds and forbidden peers', () => {
    expect(model.peer.kind({_: 'user', id: 1})).toBe(PeerKind.USER);
    expect(model.peer.kind({_: 'chat', id: 2})).toBe(PeerKind.GROUP);
    expect(model.peer.kind({_: 'chatForbidden', id: 2})).toBe(PeerKind.GROUP);
    expect(model.peer.kind({_: 'channel', id: 3})).toBe(PeerKind.CHANNEL);
    expect(model.peer.kind({_: 'channelForbidden', id: 3})).toBe(PeerKind.CHANNEL);
    expect(model.peer.kind({_: 'community', id: 4})).toBe(PeerKind.COMMUNITY);
    expect(model.peer.kind({_: 'communityForbidden', id: 4})).toBe(PeerKind.COMMUNITY);

    expect(model.peer.isForbidden({_: 'chatForbidden'})).toBe(true);
    expect(model.peer.isForbidden({_: 'channelForbidden'})).toBe(true);
    expect(model.peer.isForbidden({_: 'communityForbidden'})).toBe(true);
    expect(model.peer.isForbidden({_: 'channel'})).toBe(false);
  });

  it('matches src/stores/peerFlags.js parity across peer shapes', () => {
    const samples = [
      undefined,
      {_: 'user', id: 1, pFlags: {bot: true, contact_require_premium: true}},
      {_: 'chat', id: 2, pFlags: {noforwards: true}},
      {_: 'channel', id: 3, pFlags: {broadcast: true, signature_profiles: true}},
      {_: 'channel', id: 4, pFlags: {megagroup: true, forum: true, gigagroup: true}},
      {_: 'channel', id: 5, pFlags: {monoforum: true}},
      {_: 'channelForbidden', id: 6, pFlags: {}},
      {_: 'community', id: 7, pFlags: {}},
      {_: 'communityForbidden', id: 8, pFlags: {}}
    ];
    for(const p of samples) {
      expect(model.peer.isChannel(p)).toBe(isChannelPeer(p));
      expect(model.peer.isMegagroup(p)).toBe(isMegagroupPeer(p));
      expect(model.peer.isBroadcastChannel(p)).toBe(isBroadcastPeer(p));
      expect(model.peer.isBroadcastGroup(p)).toBe(isBroadcastGroupPeer(p));
      expect(model.peer.isBot(p)).toBe(isBotPeer(p));
      expect(model.peer.isForum(p)).toBe(isForumPeer(p));
      expect(model.peer.isMonoforum(p)).toBe(isMonoforumPeer(p));
      expect(model.peer.isAnyGroup(p)).toBe(isAnyGroupPeer(p));
      expect(model.peer.isLikeGroup(p)).toBe(isLikeGroupPeer(p));
      expect(model.peer.canPinMessage(p)).toBe(canPinMessagePeer(p));
      expect(model.peer.hasNoForwards(p, undefined)).toBe(readNoForwards(p, undefined));
      expect(model.peer.isPremiumRequired(p, undefined, false)).toBe(isPremiumRequiredFromPeer(p, undefined, false));
      expect(model.peer.paidMessagesStars(p, {_: 'userFull', send_paid_messages_stars: '15'})).toBe(readStarsAmount(p, {_: 'userFull', send_paid_messages_stars: '15'}));
    }
  });

  it('distinguishes isBroadcast (pFlags.broadcast) from isBroadcastChannel (non-megagroup channel)', () => {
    const monoforum = {_: 'channel', id: 5, pFlags: {monoforum: true}};
    const megagroup = {_: 'channel', id: 4, pFlags: {megagroup: true}};
    const broadcast = {_: 'channel', id: 3, pFlags: {broadcast: true}};
    const forbidden = {_: 'channelForbidden', id: 6, pFlags: {}};
    const forbiddenBroadcast = {_: 'channelForbidden', id: 7, pFlags: {broadcast: true}};
    const basicChat = {_: 'chat', id: 2, pFlags: {}};

    expect(model.peer.isBroadcast(monoforum)).toBe(false);
    expect(model.peer.isBroadcastChannel(monoforum)).toBe(true);

    expect(model.peer.isBroadcast(megagroup)).toBe(false);
    expect(model.peer.isBroadcastChannel(megagroup)).toBe(false);

    expect(model.peer.isBroadcast(broadcast)).toBe(true);
    expect(model.peer.isBroadcastChannel(broadcast)).toBe(true);

    expect(model.peer.isBroadcast(forbidden)).toBe(false);
    expect(model.peer.isBroadcastChannel(forbidden)).toBe(true);

    expect(model.peer.isBroadcast(forbiddenBroadcast)).toBe(true);
    expect(model.peer.isBroadcastChannel(forbiddenBroadcast)).toBe(true);

    expect(model.peer.isBroadcast(basicChat)).toBe(false);
    expect(model.peer.isBroadcastChannel(basicChat)).toBe(false);
  });

  it('maps ref, full, status, and stats kinds', () => {
    expect(model.peer.refKind({_: 'peerUser'})).toBe(PeerRefKind.USER);
    expect(model.peer.refKind({_: 'peerChannel'})).toBe(PeerRefKind.CHANNEL);
    expect(model.peer.refKind(undefined)).toBe(PeerRefKind.EMPTY);
    expect(model.peer.fullKind({_: 'channelFull'})).toBe(PeerFullKind.CHANNEL);
    expect(model.peer.fullKind({_: 'communityFull'})).toBe(PeerFullKind.COMMUNITY);
    expect(model.peer.statusKind({status: {_: 'userStatusOnline'}})).toBe(PeerStatusKind.ONLINE);
    expect(model.peer.statusKind(undefined)).toBe(PeerStatusKind.EMPTY);
    expect(model.peer.statsKind({_: 'stats.broadcastStats'})).toBe(StatsKind.BROADCAST);
    expect(model.peer.statsKind({_: 'statsGraphAsync'})).toBe(StatsKind.GRAPH_ASYNC);
  });
});

describe('telegram model: message', () => {
  it('handles empty, service, and regular messages', () => {
    expect(model.message.kind(undefined)).toBe(MessageKind.EMPTY);
    expect(model.message.isEmpty({_: 'messageEmpty'})).toBe(true);
    expect(model.message.kind({_: 'message'})).toBe(MessageKind.REGULAR);
    expect(model.message.isRegular({_: 'message'})).toBe(true);
    expect(model.message.kind({_: 'messageService'})).toBe(MessageKind.SERVICE);
    expect(model.message.isService({_: 'messageService'})).toBe(true);
  });

  it('maps actions, reply headers, typing actions, and flags', () => {
    const svc = {_: 'messageService', action: {_: 'messageActionPhoneCall', pFlags: {video: true, missed: true}}};
    expect(model.message.actionKind(svc)).toBe(MessageActionKind.PHONE_CALL);
    expect(model.message.isActionVideo(svc.action)).toBe(true);
    expect(model.message.isActionMissed(svc.action)).toBe(true);
    expect(model.message.actionKind(undefined)).toBe(MessageActionKind.UNKNOWN);

    expect(model.message.replyHeaderKind({_: 'messageReplyHeader'})).toBe(ReplyHeaderKind.MESSAGE);
    expect(model.message.replyHeaderKind({_: 'messageReplyStoryHeader'})).toBe(ReplyHeaderKind.STORY);
    expect(model.message.replyHeaderKind(undefined)).toBe(ReplyHeaderKind.NONE);

    expect(model.message.typingActionKind({_: 'sendMessageTypingAction'})).toBe(TypingActionKind.TYPING);
    expect(model.message.typingActionKind({_: 'sendMessageUploadPhotoAction'})).toBe(TypingActionKind.UPLOAD_PHOTO);

    const msg = {_: 'message', pFlags: {out: true, pinned: true, sponsored: true, noforwards: true}};
    expect(model.message.isOut(msg)).toBe(true);
    expect(model.message.isPinned(msg)).toBe(true);
    expect(model.message.isSponsored(msg)).toBe(true);
    expect(model.message.isNoForwards(msg)).toBe(true);
    expect(model.message.isScheduled(msg)).toBe(false);
    expect(model.message.isClientOnly({_: 'message', pFlags: {local: true}})).toBe(true);
    expect(model.message.isClientOnly({_: 'message', pFlags: {is_outgoing: true}})).toBe(false);
    expect(model.message.isPending({_: 'message', pFlags: {is_outgoing: true}})).toBe(true);
    expect(model.message.isPending({_: 'message', pFlags: {currentlyTyping: true}})).toBe(true);
    expect(model.message.isPending({_: 'message', pFlags: {local: true}})).toBe(false);

    expect(model.message.actionKind({_: 'messageActionHistoryClear'})).toBe(MessageActionKind.HISTORY_CLEAR);
    expect(model.message.isMentionUnread({_: 'message', pFlags: {mentioned: true, media_unread: true}})).toBe(true);
    expect(model.message.isMentionUnread({_: 'message', pFlags: {}})).toBe(false);
    expect(model.message.unreadReactions({_: 'message', reactions: {recent_reactions: [{pFlags: {unread: true}}]}})).toHaveLength(1);
    expect(model.message.unreadReactions({_: 'message'})).toBeUndefined();
    expect(model.message.mediaDuration({_: 'message', media: {_: 'messageMediaDocument', document: {_: 'document', type: 'video', duration: 15}}})).toBe(15);
    expect(model.message.isOutAlwaysRead({_: 'user', pFlags: {bot: true}}, {_: 'message', pFlags: {out: true}}, 1)).toBe(true);
    expect(model.message.isSensitive({_: 'message', restriction_reason: [{reason: 'sensitive', platform: 'all', text: 'x'}]})).toBe(true);
    expect(model.message.isSensitive({_: 'message'})).toBe(false);

    const localSvc = model.message.buildLocal({service: true, id: 0, mid: 0, peerId: 1});
    expect(localSvc).toEqual({_: 'messageService', date: 0, id: 0, mid: 0, peerId: 1, peer_id: {_: 'peerUser', user_id: 1}, pFlags: {local: true}});

    const chatLocal = model.message.buildLocal({id: 1, mid: 1, peerId: -5, peerEntity: {_: 'chat', id: 5}, text: 'hi'});
    expect(chatLocal.peer_id).toEqual({_: 'peerChat', chat_id: 5});

    expect(() => model.message.buildLocal({id: 1, mid: 1, peerId: -5, text: 'hi'})).toThrow(/peerEntity/);

    const sponsored = model.message.buildLocal({
      id: -10,
      mid: -10,
      peerId: -9,
      peerEntity: {_: 'channel', id: 9},
      sponsored: true,
      fromUserId: 0,
      sponsoredMessage: {message: 'Ad', entities: [], media: {photo: {_: 'photo', id: '1'}}}
    });
    expect(sponsored._).toBe('message');
    expect(sponsored.pFlags).toEqual({local: true, sponsored: true, invert_media: true});
    expect(sponsored.from_id).toEqual({_: 'peerUser', user_id: 0});
    expect(sponsored.media._).toBe('messageMediaWebPage');
    expect(sponsored.media.pFlags.force_large_media).toBe(true);
    expect(sponsored.media.webpage._).toBe('webPage');
    expect(sponsored.media.webpage.photo).toEqual({_: 'photo', id: '1'});

    expect(model.message.isForwardOfForward({_: 'message', fwd_from: {saved_from_id: {_: 'peerUser', user_id: 1}, from_id: {_: 'peerUser', user_id: 2}}})).toBe(true);
    expect(model.message.isUnreadByReadCursor(10, 15)).toBe(true);
    expect(model.message.canSeeMedia({_: 'message', media: {_: 'messageMediaPhoto', photo: {_: 'photo'}}})).toBe(true);
    expect(model.message.buildCallMedia({_: 'messageActionPhoneCall'})).toEqual({_: 'messageMediaCall', action: {_: 'messageActionPhoneCall'}});
    expect(model.message.buildDocumentMedia({_: 'document', id: '1'})).toEqual({_: 'messageMediaDocument', document: {_: 'document', id: '1'}, pFlags: {}});
    const preview = model.message.buildWebPagePreview({_: 'message', pFlags: {out: true}}, {_: 'messageMediaWebPage', webpage: {_: 'webPage', url: 'https://t.me'}});
    expect(preview.message).toBe('https://t.me');
    expect(preview.entities).toEqual([{_: 'messageEntityUrl', offset: 0, length: 12}]);
    expect(model.media.isNoPremium({pFlags: {nopremium: true}})).toBe(true);
    expect(model.media.createPlaceholderPhoto(180, 320).sizes[0]).toMatchObject({_: 'photoSize', w: 180, h: 320});
    expect(typeof model.peer.colorIndex({_: 'user', id: 1})).toBe('number');
  });
});

describe('telegram model: media', () => {
  it('handles empty, unsupported, documents, webpages, and sizes', () => {
    expect(model.media.kind(undefined)).toBe(MediaKind.EMPTY);
    expect(model.media.isEmpty({_: 'messageMediaEmpty'})).toBe(true);
    expect(model.media.isUnsupported({_: 'messageMediaUnsupported'})).toBe(true);
    expect(model.media.kind({_: 'messageMediaPhoto'})).toBe(MediaKind.PHOTO);

    const voiceDoc = {_: 'document', attributes: [{_: 'documentAttributeAudio', duration: 12, pFlags: {voice: true}}]};
    expect(model.media.documentKind(voiceDoc)).toBe(DocumentKind.VOICE);
    expect(model.media.isVoice({_: 'messageMediaDocument', pFlags: {voice: true}, document: voiceDoc})).toBe(true);
    expect(model.media.duration(voiceDoc)).toBe(12);

    const roundDoc = {_: 'document', attributes: [{_: 'documentAttributeVideo', w: 240, h: 240, pFlags: {round_message: true}}]};
    expect(model.media.documentKind(roundDoc)).toBe(DocumentKind.ROUND_VIDEO);
    expect(model.media.isRound({_: 'messageMediaDocument', pFlags: {round: true}, document: roundDoc})).toBe(true);
    expect(model.media.dimensions(roundDoc)).toEqual({w: 240, h: 240});

    // Attribute-order independence: GIF / video sticker / custom emoji with video attribute first
    expect(model.media.documentKind({
      _: 'document',
      attributes: [{_: 'documentAttributeVideo', w: 320, h: 240}, {_: 'documentAttributeAnimated'}]
    })).toBe(DocumentKind.ANIMATED);
    expect(model.media.documentKind({
      _: 'document',
      attributes: [{_: 'documentAttributeVideo', w: 512, h: 512}, {_: 'documentAttributeSticker'}]
    })).toBe(DocumentKind.STICKER);
    expect(model.media.documentKind({
      _: 'document',
      attributes: [{_: 'documentAttributeVideo', w: 100, h: 100}, {_: 'documentAttributeCustomEmoji'}]
    })).toBe(DocumentKind.CUSTOM_EMOJI);

    expect(model.media.webPageKind({_: 'webPage'})).toBe(WebPageKind.LOADED);
    expect(model.media.photoSizeKind({_: 'photoSizeProgressive'})).toBe(PhotoSizeKind.PROGRESSIVE);
    expect(model.media.fileLocationKind({_: 'inputDocumentFileLocation'})).toBe(FileLocationKind.DOCUMENT);
    expect(model.media.extendedMediaKind({_: 'messageExtendedMediaPreview'})).toBe(ExtendedMediaKind.PREVIEW);
  });

  it('matches src/helpers/mediaPreviewLabel.js parity', () => {
    const samples = [
      undefined,
      {_: 'messageMediaEmpty'},
      {_: 'messageMediaPhoto'},
      {_: 'messageMediaDocument', document: {_: 'document', attributes: [{_: 'documentAttributeSticker'}]}},
      {_: 'messageMediaDocument', document: {_: 'document', attributes: [{_: 'documentAttributeFilename', file_name: 'report.pdf'}]}},
      {_: 'messageMediaPoll', poll: {question: {text: 'Lunch?'}}},
      {_: 'messageMediaDice', emoticon: '🎲'},
      {_: 'messageMediaGeo'}
    ];
    for(const m of samples) {
      expect(model.media.previewLabel(m)).toBe(getMediaPreviewLabel(m));
    }
  });
});

describe('telegram model: dialog, entity, richDocument', () => {
  it('maps dialog and folder kinds and flags', () => {
    expect(model.dialog.kind(undefined)).toBe(DialogKind.EMPTY);
    expect(model.dialog.kind({_: 'dialog'})).toBe(DialogKind.DIALOG);
    expect(model.dialog.kind({_: 'forumTopic'})).toBe(DialogKind.FORUM_TOPIC);
    expect(model.dialog.kind({_: 'forumTopicDeleted'})).toBe(DialogKind.FORUM_TOPIC_DELETED);
    expect(model.dialog.kind({_: 'monoForumDialog'})).toBe(DialogKind.MONOFORUM_DIALOG);
    expect(model.dialog.folderKind({_: 'dialogFilterChatlist'})).toBe(FolderKind.CHATLIST);
    expect(model.dialog.isPinned({pFlags: {pinned: true}})).toBe(true);
    expect(model.dialog.isDraft({_: 'draftMessage'})).toBe(true);
  });

  it('maps text formatting entities and date flags', () => {
    expect(model.entity.kind(undefined)).toBe(EntityKind.UNKNOWN);
    expect(model.entity.kind({_: 'messageEntityBold'})).toBe(EntityKind.BOLD);
    expect(model.entity.kind({_: 'messageEntityCustomEmoji'})).toBe(EntityKind.CUSTOM_EMOJI);
    expect(model.entity.isRelativeDate({_: 'messageEntityFormattedDate', pFlags: {relative: true}})).toBe(true);
    expect(model.entity.isShortDate(undefined)).toBe(false);
  });

  it('maps richDocument blocks, texts, list items, and flags', () => {
    expect(model.richDocument.blockKind({_: 'pageBlockTitle'})).toBe(RichBlockKind.TITLE);
    expect(model.richDocument.blockKind({_: 'pageBlockThinking'})).toBe(RichBlockKind.THINKING);
    expect(model.richDocument.blockKind(undefined)).toBe(RichBlockKind.UNKNOWN);
    expect(model.richDocument.textKind({_: 'textBold'})).toBe(RichTextKind.BOLD);
    expect(model.richDocument.textKind({_: 'textEmpty'})).toBe(RichTextKind.EMPTY);
    expect(model.richDocument.listItemKind({_: 'pageListItemBlocks'})).toBe(RichListItemKind.BLOCKS);
    expect(model.richDocument.isListItemCheckbox({pFlags: {checkbox: true}})).toBe(true);
    expect(model.richDocument.isListItemChecked({pFlags: {checked: true}})).toBe(true);
  });

  it('maps peer noforwards-peer, clear/report/addBot helpers, and message sensitive/filter checks', () => {
    expect(model.peer.isNoForwardsPeerEnabled({pFlags: {noforwards_peer_enabled: true}})).toBe(true);
    expect(model.peer.isNoForwardsPeerEnabled({pFlags: {noforwards_my_enabled: true}})).toBe(false);
    expect(model.peer.canClearHistory({_: 'user', id: 1})).toBe(true);
    expect(model.peer.canClearHistory(undefined)).toBe(false);
    expect(model.peer.canReportBot(1, {_: 'user', id: 1, pFlags: {bot: true}})).toBe(true);
    expect(model.peer.canReportBot(1, {_: 'user', id: 1, pFlags: {}})).toBe(false);
    expect(model.peer.addBotToChatAction(undefined)).toBeUndefined();
    expect(model.message.isSensitive({_: 'message', restriction_reason: [{reason: 'sensitive', text: 'x'}]})).toBe(true);
    expect(model.message.isSensitive({_: 'message'})).toBe(false);
    expect(model.message.isEmptySearchFilter({_: 'inputMessagesFilterEmpty'})).toBe(true);
    expect(model.message.isEmptySearchFilter(undefined)).toBe(true);
    expect(model.message.isEmptySearchFilter({_: 'inputMessagesFilterPhotos'})).toBe(false);
    expect(model.message.isOwn({_: 'message', fromId: 42}, 42)).toBe(true);
    expect(model.message.createHistoryStorage('123_history').key).toBe('123_history');
    expect(model.dialog.getIndexKey(0)).toBe('index_0');
    expect(model.dialog.getIndex({index_0: 123}, 'index_0')).toBe(123);
  });
});
