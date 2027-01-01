import {describe, expect, it} from 'vitest';
import {
  AdminLogActionKind,
  AttachMenuPeerKind,
  AuthResultKind,
  AuthStateKind,
  BaseThemeKind,
  CallDiscardReason,
  CallKind,
  ChatInviteKind,
  ChatReactionsKind,
  ChatRight,
  ChatThemeKind,
  ContactRequirementKind,
  CurrencyAmountKind,
  EntityKind,
  GiftKind,
  GroupCallKind,
  InlineQueryPeerKind,
  InlineResultKind,
  JoinChatBotResultKind,
  KeyboardButtonKind,
  KeyboardMarkupKind,
  LoginTokenKind,
  NotificationSoundKind,
  PaidReactionPrivacyKind,
  ParticipantRole,
  PaymentFormKind,
  PaymentReceiptKind,
  PaymentResultKind,
  PrivacyRuleKind,
  ReactionKind,
  RequestPeerKind,
  ResetPasswordResultKind,
  RichBlockKind,
  RichListItemKind,
  RichTextKind,
  SentCodeDeliveryKind,
  SentCodeKind,
  StoryKind,
  TransactionPeerKind,
  WallpaperKind
} from '@backend/model/kinds.js';
import {SearchFilterKind} from '@backend/model/input.js';
import model from './index.js';

describe('telegram model: reaction & participant', () => {
  it('maps reactions and equality', () => {
    expect(model.reaction.kind(undefined)).toBe(ReactionKind.EMPTY);
    expect(model.reaction.isSet({_: 'reactionEmpty'})).toBe(false);
    expect(model.reaction.kind({_: 'reactionEmoji', emoticon: '👍'})).toBe(ReactionKind.EMOJI);
    expect(model.reaction.kind({_: 'reactionCustomEmoji', document_id: '1'})).toBe(ReactionKind.CUSTOM_EMOJI);
    expect(model.reaction.kind({_: 'reactionPaid'})).toBe(ReactionKind.PAID);
    expect(model.reaction.chatReactionsKind({_: 'chatReactionsAll'})).toBe(ChatReactionsKind.ALL);
    expect(model.reaction.paidPrivacyKind({_: 'paidReactionPrivacyAnonymous'})).toBe(PaidReactionPrivacyKind.ANONYMOUS);
    expect(model.reaction.equals({_: 'reactionEmoji', emoticon: '👍'}, {_: 'reactionEmoji', emoticon: '👍'})).toBe(true);
    expect(model.reaction.equals({_: 'reactionEmoji', emoticon: '👍'}, {_: 'reactionEmoji', emoticon: '❤️'})).toBe(false);
  });

  it('maps participants and admin log actions', () => {
    expect(model.participant.role(undefined)).toBe(ParticipantRole.EMPTY);
    expect(model.participant.role({_: 'channelParticipantCreator'})).toBe(ParticipantRole.CREATOR);
    expect(model.participant.isCreator({_: 'chatParticipantCreator'})).toBe(true);
    expect(model.participant.isAdmin({_: 'channelParticipantAdmin'})).toBe(true);
    expect(model.participant.isBanned({_: 'channelParticipantBanned', pFlags: {left: true}})).toBe(true);
    expect(model.participant.isBanned({_: 'channelParticipantBanned'})).toBe(false);
    expect(model.participant.isParticipantsForbidden({_: 'chatParticipantsForbidden'})).toBe(true);
    expect(model.participant.adminLogActionKind({action: {_: 'channelAdminLogEventActionEditMessage'}})).toBe(AdminLogActionKind.EDIT_MESSAGE);
  });
});

describe('telegram model: privacy & story', () => {
  it('maps privacy rules and settings', () => {
    expect(model.privacy.ruleKind({_: 'privacyValueAllowAll'})).toBe(PrivacyRuleKind.ALLOW_ALL);
    expect(model.privacy.ruleKind({_: 'privacyValueDisallowAll'})).toBe(PrivacyRuleKind.DISALLOW_ALL);
    expect(model.privacy.ruleKind(undefined)).toBe(PrivacyRuleKind.UNKNOWN);
    expect(model.privacy.contactRequirementKind({_: 'requirementToContactPremium'})).toBe(ContactRequirementKind.PREMIUM);
    expect(model.privacy.contactRequirementKind({_: 'requirementToContactPaidMessages'})).toBe(ContactRequirementKind.PAID_MESSAGES);
    expect(model.privacy.isHideReadMarks({pFlags: {hide_read_marks: true}})).toBe(true);
    expect(model.privacy.isHideReadMarks(undefined)).toBe(false);
  });

  it('maps stories and flags', () => {
    expect(model.story.kind(undefined)).toBe(StoryKind.EMPTY);
    expect(model.story.kind({_: 'storyItem'})).toBe(StoryKind.ITEM);
    expect(model.story.kind({_: 'storyItemDeleted'})).toBe(StoryKind.DELETED);
    expect(model.story.kind({_: 'storyItemSkipped'})).toBe(StoryKind.SKIPPED);
    expect(model.story.isNoForwards({pFlags: {noforwards: true}})).toBe(true);
    expect(model.story.hasMore({pFlags: {has_more: true}})).toBe(true);
  });
});

describe('telegram model: gift & payment', () => {
  it('maps gifts and giveaway items', () => {
    expect(model.gift.kind(undefined)).toBe(GiftKind.EMPTY);
    expect(model.gift.kind({_: 'starGift'})).toBe(GiftKind.REGULAR);
    expect(model.gift.kind({_: 'starGiftUnique'})).toBe(GiftKind.UNIQUE);
    expect(model.gift.isUnique({_: 'starGiftUnique'})).toBe(true);
    expect(model.gift.isAuction({pFlags: {auction: true}})).toBe(true);
    expect(model.gift.isPrepaidStarsGiveaway({_: 'prepaidStarsGiveaway'})).toBe(true);
  });

  it('maps payment amounts, forms, receipts, and results', () => {
    expect(model.payment.amountKind({_: 'starsAmount'})).toBe(CurrencyAmountKind.STARS);
    expect(model.payment.amountKind({_: 'starsTonAmount'})).toBe(CurrencyAmountKind.TON);
    expect(model.payment.formKind({_: 'payments.paymentFormStars'})).toBe(PaymentFormKind.STARS);
    expect(model.payment.formKind({_: 'payments.paymentFormStarGift'})).toBe(PaymentFormKind.STAR_GIFT);
    expect(model.payment.receiptKind({_: 'payments.paymentReceiptStars'})).toBe(PaymentReceiptKind.STARS);
    expect(model.payment.resultKind({_: 'payments.paymentResult'})).toBe(PaymentResultKind.COMPLETED);
    expect(model.payment.isInvoiceTest({pFlags: {test: true}})).toBe(true);
    expect(model.payment.isDataJson({_: 'dataJSON'})).toBe(true);
    expect(model.payment.subscriptionUntil({_: 'starsSubscription', until_date: 1700})).toBe(1700);
    expect(model.payment.subscriptionUntil(undefined)).toBeUndefined();
    expect(model.payment.transactionSubscriptionPeriod({_: 'starsTransaction', subscription_period: 2592000})).toBe(2592000);
    expect(model.payment.transactionSubscriptionPeriod(undefined)).toBeUndefined();
    const tx = model.payment.buildGiftStarsTransaction({date: 100, id: '1', isPrize: false, peerUserId: 42, stars: 50});
    expect(tx._).toBe('starsTransaction');
    expect(tx.pFlags.gift).toBe(true);
    expect(tx.peer).toEqual({_: 'starsTransactionPeer', peer: {_: 'peerUser', user_id: 42}});
  });
});

describe('telegram model: call, keyboard, auth', () => {
  it('maps calls and group calls', () => {
    expect(model.call.kind(undefined)).toBe(CallKind.EMPTY);
    expect(model.call.kind({_: 'phoneCallRequested'})).toBe(CallKind.REQUESTED);
    expect(model.call.kind({_: 'phoneCall'})).toBe(CallKind.ACTIVE);
    expect(model.call.discardReason({_: 'phoneCallDiscardReasonMissed'})).toBe(CallDiscardReason.MISSED);
    expect(model.call.groupCallKind({_: 'groupCall'})).toBe(GroupCallKind.ACTIVE);
    expect(model.call.groupCallKind({_: 'groupCallDiscarded'})).toBe(GroupCallKind.DISCARDED);
    expect(model.call.isRtmpStream({pFlags: {rtmp_stream: true}})).toBe(true);
    expect(model.call.isWebrtcConnection({_: 'phoneConnectionWebrtc'})).toBe(true);
  });

  it('maps keyboards, buttons, and inline results', () => {
    expect(model.keyboard.markupKind({_: 'replyInlineMarkup'})).toBe(KeyboardMarkupKind.INLINE);
    expect(model.keyboard.markupKind({_: 'replyKeyboardHide'})).toBe(KeyboardMarkupKind.HIDE);
    expect(model.keyboard.markupKind(undefined)).toBe(KeyboardMarkupKind.NONE);
    expect(model.keyboard.buttonKind({_: 'keyboardButtonCallback'})).toBe(KeyboardButtonKind.CALLBACK);
    expect(model.keyboard.buttonKind({_: 'keyboardButtonCopy'})).toBe(KeyboardButtonKind.COPY);
    expect(model.keyboard.requestPeerKind({_: 'requestPeerTypeBroadcast'})).toBe(RequestPeerKind.BROADCAST);
    expect(model.keyboard.inlineResultKind({_: 'botInlineMediaResult'})).toBe(InlineResultKind.MEDIA);
    expect(model.keyboard.isButtonDanger({style: {pFlags: {bg_danger: true}}})).toBe(true);
  });

  it('maps auth states, results, tokens, codes, and reset password', () => {
    expect(model.auth.stateKind({_: 'authStatePassword'})).toBe(AuthStateKind.PASSWORD);
    expect(model.auth.resultKind({_: 'auth.authorizationSignUpRequired'})).toBe(AuthResultKind.SIGN_UP_REQUIRED);
    expect(model.auth.loginTokenKind({_: 'auth.loginTokenMigrateTo'})).toBe(LoginTokenKind.MIGRATE);
    expect(model.auth.sentCodeKind({_: 'auth.sentCodeSuccess'})).toBe(SentCodeKind.SUCCESS);
    expect(model.auth.sentCodeDeliveryKind({_: 'auth.sentCodeTypeSms'})).toBe(SentCodeDeliveryKind.SMS);
    expect(model.auth.resetPasswordResultKind({_: 'account.resetPasswordOk'})).toBe(ResetPasswordResultKind.OK);
    expect(model.auth.hasPassword({pFlags: {has_password: true}})).toBe(true);
    expect(model.auth.isCountryHidden({pFlags: {hidden: true}})).toBe(true);
    expect(model.auth.isCountryHidden({pFlags: {}})).toBe(false);
    expect(model.auth.stateKind({_: 'authStateSignedIn'})).toBe(AuthStateKind.SIGNED_IN);
    expect(model.auth.createState(AuthStateKind.SIGNED_IN)).toEqual({_: 'authStateSignedIn'});
    expect(model.auth.createState(AuthStateKind.SIGN_UP, {authCode: {phone_number: '+1'}})).toEqual({
      _: 'authStateSignUp',
      authCode: {phone_number: '+1'}
    });
    expect(model.auth.createSentCode({
      typeKind: SentCodeDeliveryKind.SMS,
      typeFields: {length: 6},
      phoneCodeHash: 'h',
      phoneNumber: '+1'
    })).toEqual({
      _: 'auth.sentCode',
      type: {_: 'auth.sentCodeTypeSms', length: 6},
      phone_code_hash: 'h',
      phone_number: '+1'
    });
    expect(model.auth.sentCodeTypeName({_: 'auth.sentCodeTypeSms'})).toBe('auth.sentCodeTypeSms');
    expect(model.auth.resultTypeName({_: 'auth.authorization'})).toBe('auth.authorization');
    expect(model.auth.mapAuthCodeError({type: 'SESSION_PASSWORD_NEEDED'}).kind).toBe('passwordNeeded');
    expect(model.call.isCallActive({pFlags: {call_active: true}})).toBe(true);
    expect(model.call.cloneGroupCall({id: 1, pFlags: {messages_enabled: true}})).toEqual({id: 1, pFlags: {messages_enabled: true}});
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerFragment'})).toBe(TransactionPeerKind.FRAGMENT);
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerPremiumBot'})).toBe(TransactionPeerKind.PREMIUM_BOT);
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerAppStore'})).toBe(TransactionPeerKind.APP_STORE);
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerPlayMarket'})).toBe(TransactionPeerKind.PLAY_MARKET);
    expect(model.payment.transactionPeerKind(undefined)).toBe(TransactionPeerKind.UNKNOWN);
    expect(model.payment.formatStarsAmount({_: 'starsAmount', amount: 10, nanos: 5e8})).toBe(10.5);
    expect(model.gift.collectibleName({title: 'Plush Pepe', num: 42})).toContain('Plush Pepe');
    expect(model.gift.isSaved({pFlags: {}})).toBe(true);
    expect(model.gift.isSaved({})).toBe(false);
    expect(model.gift.sendPolicy({raw: {_: 'starGift', pFlags: {}}}, {_: 'disallowedGiftsSettings', pFlags: {disallow_unlimited_stargifts: true}}).allowed).toBe(false);
    expect(model.gift.sendPolicy({raw: {_: 'starGift', pFlags: {}}}, {_: 'disallowedGiftsSettings', pFlags: {}}).allowed).toBe(true);
  });
});

describe('telegram model: poll, notification, chatInvite, wallpaper', () => {
  it('maps polls, notifications, invites, and wallpapers', () => {
    expect(model.poll.isQuiz({pFlags: {quiz: true}})).toBe(true);
    expect(model.poll.isClosed(undefined)).toBe(false);
    expect(model.poll.isPollAnswer({_: 'pollAnswer'})).toBe(true);
    expect(model.poll.isRegularPollMessage({_: 'message', mid: 1, pFlags: {}}, true)).toBe(true);
    expect(model.poll.buildPollMedia({pFlags: {}}, {id: '1'}, {total_voters: 0})._).toBe('messageMediaPoll');
    expect(model.participant.rightsFlags({pFlags: {send_messages: true}})).toEqual({[ChatRight.SEND_MESSAGES]: true});
    expect(model.participant.removeChatBannedRights(undefined, {pFlags: {}})).toEqual({pFlags: {}});
    expect(model.participant.adminLogActionKind({_: 'channelAdminLogEventActionChangeTitle'})).toBe(AdminLogActionKind.CHANGE_TITLE);
    expect(model.participant.adminLogActionKind({_: 'channelAdminLogEventActionToggleForum'})).toBe(AdminLogActionKind.TOGGLE_FORUM);
    expect(model.participant.adminLogActionKind({_: 'channelAdminLogEventActionDeleteMessage'})).toBe(AdminLogActionKind.DELETE_MESSAGE);
    expect(model.peer.attachMenuPeerKind({_: 'attachMenuPeerTypeBroadcast'})).toBe(AttachMenuPeerKind.BROADCAST);
    expect(model.peer.attachMenuPeerKind(undefined)).toBe(AttachMenuPeerKind.UNKNOWN);
    expect(model.keyboard.inlineQueryPeerKind({_: 'inlineQueryPeerTypeMegagroup'})).toBe(InlineQueryPeerKind.MEGAGROUP);
    expect(model.keyboard.inlineQueryPeerKind(undefined)).toBe(InlineQueryPeerKind.UNKNOWN);
    expect(model.message.searchFilterType({_: 'inputMessagesFilterPhotos'})).toBe('inputMessagesFilterPhotos');
    expect(model.message.searchFilterType(undefined)).toBe('inputMessagesFilterEmpty');
    expect(model.message.filterMessages([{_: 'message', mid: 1, peerId: 1, media: {_: 'messageMediaPhoto'}}], SearchFilterKind.PHOTOS)).toHaveLength(1);
    expect(() => model.message.filterMessages([], 'bogus')).toThrow();
    expect(model.media.stickerSetRefKey({_: 'inputStickerSetAnimatedEmoji'})).toBe('inputStickerSetAnimatedEmoji');
    expect(model.media.stickerSetRefKey({_: 'inputStickerSetID', id: '42'})).toBe('42');

    expect(model.notification.soundKind({_: 'notificationSoundDefault'})).toBe(NotificationSoundKind.DEFAULT);
    expect(model.notification.soundKind({_: 'notificationSoundRingtone'})).toBe(NotificationSoundKind.RINGTONE);
    expect(model.notification.isMuted({_: 'peerNotifySettings', silent: true})).toBe(true);
    expect(model.notification.isMuted(undefined)).toBe(false);
    expect(model.notification.notifySettings({_: 'updateNotifySettings', notify_settings: {_: 'peerNotifySettings', silent: true}})).toEqual({_: 'peerNotifySettings', silent: true});

    expect(model.chatInvite.kind({_: 'chatInvitePeek'})).toBe(ChatInviteKind.PEEK);
    expect(model.chatInvite.joinBotResultKind({_: 'joinChatBotResultApproved'})).toBe(JoinChatBotResultKind.APPROVED);
    expect(model.chatInvite.isRevoked({pFlags: {revoked: true}})).toBe(true);

    expect(model.wallpaper.kind({_: 'wallPaper'})).toBe(WallpaperKind.FILE);
    expect(model.wallpaper.kind({_: 'wallPaperNoFile'})).toBe(WallpaperKind.SOLID);
    expect(model.wallpaper.baseThemeKind({_: 'baseThemeNight'})).toBe(BaseThemeKind.NIGHT);
    expect(model.wallpaper.chatThemeKind({_: 'chatThemeUniqueGift'})).toBe(ChatThemeKind.UNIQUE_GIFT);
    expect(model.wallpaper.isBlur({settings: {pFlags: {blur: true}}})).toBe(true);
    expect(model.reaction.isEffectPremiumRequired({pFlags: {premium_required: true}})).toBe(true);
    expect(model.reaction.isEffectPremiumRequired({})).toBe(false);
    expect(model.media.isStickerSetIdRef({_: 'inputStickerSetID', id: '1'})).toBe(true);
    expect(model.media.isStickerSetIdRef({_: 'inputStickerSetEmpty'})).toBe(false);
  });
});

describe('telegram model: entity & richDocument builders and readers', () => {
  it('reads and builds entities and textWithEntities', () => {
    expect(model.entity.kind({_: 'messageEntityBankCard'})).toBe(EntityKind.BANK_CARD);
    expect(model.entity.kind({_: 'messageEntityImage'})).toBe(EntityKind.IMAGE);
    expect(model.entity.kind({_: 'inputMessageEntityMentionName'})).toBe(EntityKind.MENTION_NAME);

    const dateA = model.entity.create(EntityKind.FORMATTED_DATE, {offset: 0, length: 4, date: 10, pFlags: {short_date: true}});
    const dateB = model.entity.create(EntityKind.FORMATTED_DATE, {offset: 4, length: 4, date: 10, pFlags: {short_date: true}});
    const dateC = model.entity.create(EntityKind.FORMATTED_DATE, {offset: 8, length: 4, date: 10, pFlags: {}});
    expect(dateA._).toBe('messageEntityFormattedDate');
    expect(model.entity.hasDateFormat(dateA)).toBe(true);
    expect(model.entity.hasDateFormat(dateC)).toBe(false);
    expect(model.entity.dateFormatFlags(dateA)).toEqual({short_date: true});
    expect(model.entity.sameDateFormat(dateA, dateB)).toBe(true);
    expect(model.entity.sameDateFormat(dateA, dateC)).toBe(false);

    expect(model.entity.isInPassMap({[EntityKind.TEXT_URL]: true}, {_: 'messageEntityTextUrl'}, EntityKind.TEXT_URL)).toBe(true);
    expect(model.entity.isInPassMap({messageEntityBotCommand: true}, {_: 'messageEntityBotCommand'}, EntityKind.BOT_COMMAND)).toBe(true);
    expect(model.entity.isInPassMap({}, {_: 'messageEntityBold'}, EntityKind.BOLD)).toBe(false);

    expect(model.entity.createTextWithEntities('hi', [dateA])).toEqual({
      _: 'textWithEntities',
      text: 'hi',
      entities: [dateA]
    });
  });

  it('reads and builds richDocument texts, blocks, list items, tables, pages, and audio messages', () => {
    expect(model.richDocument.blockKind({_: 'pageBlockUnsupported'})).toBe(RichBlockKind.UNSUPPORTED);
    expect(model.richDocument.blockTypeName({_: 'pageBlockFuture'})).toBe('pageBlockFuture');
    expect(model.richDocument.blockTypeName(undefined)).toBe('unknown');
    expect(model.richDocument.isPart({pFlags: {part: true}})).toBe(true);
    expect(model.richDocument.isPart({pFlags: {}})).toBe(false);
    expect(model.richDocument.dateFormatFlags({pFlags: {relative: true}})).toEqual({relative: true});

    const plain = model.richDocument.createText(RichTextKind.PLAIN, {text: 'hello'});
    expect(plain).toEqual({_: 'textPlain', text: 'hello'});
    expect(model.richDocument.createText(RichTextKind.EMPTY)).toEqual({_: 'textEmpty'});

    const tableBlock = model.richDocument.createBlock(RichBlockKind.TABLE, {
      flags: {bordered: true},
      title: model.richDocument.createText(RichTextKind.EMPTY),
      rows: [model.richDocument.createTableRow([
        model.richDocument.createTableCell({text: plain, header: true, align: 'center'})
      ])]
    });
    expect(tableBlock._).toBe('pageBlockTable');
    expect(tableBlock.pFlags).toEqual({bordered: true});
    expect(tableBlock.rows[0]._).toBe('pageTableRow');
    expect(tableBlock.rows[0].cells[0]).toEqual({
      _: 'pageTableCell',
      pFlags: {header: true, align_center: true},
      text: plain
    });

    const li = model.richDocument.createListItem(RichListItemKind.TEXT, {text: plain, checkbox: true, checked: true});
    expect(li).toEqual({_: 'pageListItemText', pFlags: {checkbox: true, checked: true}, text: plain});
    const liBlocks = model.richDocument.createListItem(RichListItemKind.BLOCKS, {copyFlagsFrom: li, blocks: []});
    expect(liBlocks).toEqual({_: 'pageListItemBlocks', pFlags: {checkbox: true, checked: true}, blocks: []});

    const page = model.richDocument.createPage({rtl: true, part: false, url: 'https://a.co', blocks: [], views: 0});
    expect(page).toEqual({_: 'page', pFlags: {rtl: true, part: false}, url: 'https://a.co', blocks: [], photos: [], documents: [], views: 0});

    const doc = {_: 'document', id: '42'};
    const audioMsg = model.richDocument.createAudioMessage({id: '42', document: doc, peerId: 0});
    expect(audioMsg._).toBe('message');
    expect(audioMsg.media._).toBe('messageMediaDocument');
    expect(audioMsg.media.document).toBe(doc);
    expect(audioMsg.mid).toBe(42);
  });

  it('covers W3 media, peer, message, call, gift, payment and wallpaper helpers', () => {
    expect(model.peer.groupStickerSet({stickerset: {id: '1'}, emojiset: {id: '2'}}, false)).toEqual({id: '1'});
    expect(model.peer.groupStickerSet({stickerset: {id: '1'}, emojiset: {id: '2'}}, true)).toEqual({id: '2'});
    expect(model.peer.participantsCount({participants_count: 15})).toBe(15);
    expect(model.peer.isColorCollectible({_: 'peerColorCollectible'})).toBe(true);
    expect(model.peer.isColorCollectible({_: 'peerColor'})).toBe(false);
    expect(model.peer.avatarColor({id: 1})).toBeTypeOf('string');
    expect(Array.isArray(model.peer.colors({id: 1}))).toBe(true);

    expect(model.participant.canEditAdmin({pFlags: {creator: true}}, {_: 'channelParticipantAdmin'}, 1)).toBe(true);

    const customEmojiDoc = {
      _: 'document',
      id: '7',
      attributes: [{_: 'documentAttributeCustomEmoji', stickerset: {_: 'inputStickerSetID', id: '9'}, pFlags: {text_color: true}}]
    };
    expect(model.media.customEmojiStickerSet(customEmojiDoc)).toEqual({_: 'inputStickerSetID', id: '9'});
    expect(model.media.isCustomEmojiTextColor(customEmojiDoc)).toBe(true);
    expect(model.media.isWebDocument({_: 'webDocument'})).toBe(true);
    expect(model.media.isWebFileLocation({_: 'inputWebFileGeoPointLocation'})).toBe(true);
    expect(model.media.musicAttribute({
      _: 'document',
      attributes: [{_: 'documentAttributeAudio', title: 'Track', performer: 'Artist', pFlags: {}}]
    })?.title).toBe('Track');
    expect(model.media.createPhotoSize({w: 10, h: 20, size: 30, type: 'y'})).toEqual({
      _: 'photoSize',
      w: 10,
      h: 20,
      size: 30,
      type: 'y'
    });
    expect(model.media.createPlaceholderDocument('99')).toEqual({_: 'document', id: '99', attributes: []});
    expect(model.media.stickerEffectThumb({video_thumbs: [{type: 'f'}]})).toEqual({type: 'f'});

    expect(model.message.searchFilterKind({_: 'inputMessagesFilterChatPhotos'})).toBe('chat_photos');
    expect(model.message.searchFilterKind({_: 'inputMessagesFilterDocument'})).toBe('document');
    expect(model.message.canSaveMedia({pFlags: {}}, false)).toBe(true);
    expect(model.message.senderPeerIdOrName({fromId: 42})).toEqual({peerId: 42});

    expect(model.call.isInputGroupCall({_: 'inputGroupCall', access_hash: 'abc'})).toBe(true);
    expect(model.call.inputGroupCallAccessHash({_: 'inputGroupCall', access_hash: 'abc'})).toBe('abc');

    expect(model.gift.messageTextDetails({peerId: 1, fromId: 1, pFlags: {out: true}}, {pFlags: {}}, 1)).toEqual({
      direction: 'self',
      fromId: 1
    });
    expect(model.payment.createDataJson('{"a":1}')).toEqual({_: 'dataJSON', data: '{"a":1}'});
    expect(model.wallpaper.createSyntheticTheme({id: '1', settings: []})).toEqual({
      _: 'theme',
      id: '1',
      access_hash: '',
      slug: '',
      title: '',
      pFlags: {},
      settings: []
    });

    const mentionEntity = model.entity.create(EntityKind.MENTION_NAME, {offset: 0, length: 3, mentionPeerId: 42});
    expect(mentionEntity).toEqual({_: 'messageEntityMentionName', offset: 0, length: 3, user_id: 42});
    expect(model.entity.mentionPeerId(mentionEntity)).toBe(42);
    expect(model.entity.mentionPeerId(undefined)).toBeUndefined();

    expect(model.richDocument.createText(RichTextKind.URL, {
      text: model.richDocument.createText(RichTextKind.PLAIN, {text: 'x'}),
      url: 'https://example.com',
      webPageId: 0
    })).toEqual({
      _: 'textUrl',
      text: {_: 'textPlain', text: 'x'},
      url: 'https://example.com',
      webpage_id: 0
    });

    expect(model.peer.photoId({_: 'userProfilePhoto', photo_id: '77'})).toBe('77');
    expect(model.peer.photoId(undefined)).toBeUndefined();
    expect(model.peer.businessScheduleDetails({_: 'businessAwayMessageScheduleCustom', start_date: 1, end_date: 2})).toEqual({
      startDate: 1,
      endDate: 2
    });
    expect(model.peer.channelLocationDetails({
      _: 'channelLocation',
      address: 'Main',
      geo_point: {_: 'geoPoint', lat: 1.5, long: 2.5}
    })).toEqual({address: 'Main', point: {latitude: 1.5, longitude: 2.5}});

    expect(model.participant.updateDetails({
      _: 'updateChannelParticipant',
      channel_id: 10,
      user_id: 20,
      prev_participant: {_: 'channelParticipant'},
      new_participant: {_: 'channelParticipantBanned'}
    })).toEqual({
      chatPeerId: -10,
      userPeerId: 20,
      previous: {_: 'channelParticipant'},
      next: {_: 'channelParticipantBanned'}
    });

    expect(model.gift.checkedCodeDetails({
      _: 'payments.checkedGiftCode',
      from_id: {_: 'peerChannel', channel_id: 5},
      to_id: {_: 'peerUser', user_id: 6},
      used_date: 100
    })).toEqual({fromPeerId: -5, toPeerId: 6, usedAt: 100});

    expect(model.call.messageSenderPeerId({_: 'groupCallMessage', from_id: {_: 'peerUser', user_id: 8}})).toBe(8);
    expect(model.call.messageSenderPeerId(undefined)).toBeUndefined();
    expect(model.auth.sessionDetails({bot_id: 11, pFlags: {}})?.botPeerId).toBe(11);
    expect(model.auth.resetPasswordDetails({_: 'account.resetPasswordRequestedWait', until_date: 500})).toEqual({
      untilDate: 500,
      retryDate: undefined
    });
    expect(model.auth.sentCodeDetails({_: 'account.sentEmailCode', email_pattern: 'a@b.com', length: 6})?.emailPattern).toBe('a@b.com');
    expect(model.participant.bannedUntil({_: 'chatBannedRights', until_date: 999, pFlags: {}})).toBe(999);
    expect(model.participant.bannedUntil(undefined)).toBeUndefined();
    expect(model.peer.primaryInvite({_: 'channelFull', exported_invite: {_: 'chatInviteExported', link: 'https://t.me/+a'}})).toEqual({
      _: 'chatInviteExported',
      link: 'https://t.me/+a'
    });
    expect(model.chatInvite.importerPeerId({_: 'chatInviteImporter', user_id: 33})).toBe(33);
    expect(model.chatInvite.importerPeerId(undefined)).toBeUndefined();
    expect(model.peer.isRegularUser({_: 'user', pFlags: {}})).toBe(true);
    expect(model.peer.isRegularUser({_: 'user', pFlags: {bot: true}})).toBe(false);
    expect(model.peer.isRegularUser({_: 'chat', pFlags: {}})).toBe(false);
    expect(model.peer.statusSortKey({_: 'userStatusOnline', expires: 1234})).toBe(1234);
    expect(model.peer.statusSortKey({status: {_: 'userStatusOffline', was_online: 500}})).toBe(500);
    expect(model.peer.statusSortKey({status: {_: 'userStatusRecently'}})).toBe(3);
  });
});
