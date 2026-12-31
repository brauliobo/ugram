import {describe, expect, it} from 'vitest';
import {
  AdminLogActionKind,
  AuthResultKind,
  AuthStateKind,
  BaseThemeKind,
  CallDiscardReason,
  CallKind,
  ChatInviteKind,
  ChatReactionsKind,
  ChatThemeKind,
  ContactRequirementKind,
  CurrencyAmountKind,
  GiftKind,
  GroupCallKind,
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
  SentCodeDeliveryKind,
  SentCodeKind,
  StoryKind,
  TransactionPeerKind,
  WallpaperKind
} from '@backend/model/kinds.js';
import model from './index.js';

describe('telegram model: reaction & participant', () => {
  it('maps reactions and equality', () => {
    expect(model.reaction.kind(undefined)).toBe(ReactionKind.EMPTY);
    expect(model.reaction.isEmpty({_: 'reactionEmpty'})).toBe(true);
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
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerFragment'})).toBe(TransactionPeerKind.FRAGMENT);
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerPremiumBot'})).toBe(TransactionPeerKind.PREMIUM_BOT);
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerAppStore'})).toBe(TransactionPeerKind.APP_STORE);
    expect(model.payment.transactionPeerKind({_: 'starsTransactionPeerPlayMarket'})).toBe(TransactionPeerKind.PLAY_MARKET);
    expect(model.payment.transactionPeerKind(undefined)).toBe(TransactionPeerKind.UNKNOWN);
    expect(model.payment.formatStarsAmount({_: 'starsAmount', amount: 10, nanos: 5e8})).toBe(10.5);
  });
});

describe('telegram model: poll, notification, chatInvite, wallpaper', () => {
  it('maps polls, notifications, invites, and wallpapers', () => {
    expect(model.poll.isQuiz({pFlags: {quiz: true}})).toBe(true);
    expect(model.poll.isClosed(undefined)).toBe(false);
    expect(model.poll.isPollAnswer({_: 'pollAnswer'})).toBe(true);

    expect(model.notification.soundKind({_: 'notificationSoundDefault'})).toBe(NotificationSoundKind.DEFAULT);
    expect(model.notification.soundKind({_: 'notificationSoundRingtone'})).toBe(NotificationSoundKind.RINGTONE);
    expect(model.notification.isMuted({_: 'peerNotifySettings', silent: true})).toBe(true);
    expect(model.notification.isMuted(undefined)).toBe(false);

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
