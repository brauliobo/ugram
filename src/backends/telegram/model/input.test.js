import {describe, expect, it} from 'vitest';
import {
  CollectibleKind,
  GroupCallRefKind,
  InputMediaKind,
  InvoiceKind,
  NotifyScopeKind,
  ParticipantsFilterKind,
  PaymentCredentialsKind,
  PeerFromMessageKind,
  PrivacyKeyKind,
  PrivacyRuleInputKind,
  ReplyTargetKind,
  SearchFilterKind,
  StickerSetRefKind,
  StorePaymentKind,
  WebFileKind
} from '@backend/model/input.js';
import {CurrencyAmountKind, TypingActionKind} from '@backend/model/kinds.js';
import {toTelegramSearchFilter} from './input/search.js';
import {toTelegramPrivacyKey} from './input/privacy.js';
import model from './index.js';

describe('telegram model: input builders', () => {
  it('builds search filters', () => {
    expect(model.input.searchFilter(SearchFilterKind.EMPTY)).toEqual({_: 'inputMessagesFilterEmpty'});
    expect(model.input.searchFilter(SearchFilterKind.PHOTOS)).toEqual({_: 'inputMessagesFilterPhotos'});
    expect(model.input.searchFilter(SearchFilterKind.PHONE_CALLS, {missed: true})).toEqual({
      _: 'inputMessagesFilterPhoneCalls',
      pFlags: {missed: true}
    });
    expect(() => model.input.searchFilter('bogus')).toThrow();
    expect(toTelegramSearchFilter(SearchFilterKind.PHOTOS)).toBe('inputMessagesFilterPhotos');
    expect(() => toTelegramSearchFilter(SearchFilterKind.UNKNOWN)).toThrow();
    expect(() => toTelegramSearchFilter('toString')).toThrow();
    expect(() => toTelegramSearchFilter(undefined)).toThrow();
  });

  it('builds store payments, invoices, and payment credentials', () => {
    const purpose = model.input.storePayment({
      kind: StorePaymentKind.STARS_TOPUP,
      stars: 100,
      currency: 'USD',
      amount: 199
    });
    expect(purpose).toEqual({
      _: 'inputStorePaymentStarsTopup',
      stars: 100,
      currency: 'USD',
      amount: 199
    });

    const inv = model.input.invoice({kind: InvoiceKind.STARS, purpose});
    expect(inv).toEqual({_: 'inputInvoiceStars', purpose});

    const giftInv = model.input.invoice({
      kind: InvoiceKind.STAR_GIFT,
      peer: {_: 'inputPeerSelf'},
      giftId: '42',
      hideName: true
    });
    expect(giftInv._).toBe('inputInvoiceStarGift');
    expect(giftInv.pFlags.hide_name).toBe(true);

    const peerGiftCode = model.input.storePayment({
      kind: StorePaymentKind.PREMIUM_GIFT_CODE,
      peerIds: [101, 102],
      currency: 'USD',
      amount: 499
    });
    expect(peerGiftCode).toEqual({
      _: 'inputStorePaymentPremiumGiftCode',
      users: [101, 102],
      currency: 'USD',
      amount: 499
    });

    const starsGift = model.input.storePayment({
      kind: StorePaymentKind.STARS_GIFT,
      peerId: 101,
      stars: 50,
      currency: 'USD',
      amount: 100
    });
    expect(starsGift.user_id).toBe(101);

    const premiumStarsInv = model.input.invoice({
      kind: InvoiceKind.PREMIUM_GIFT_STARS,
      peerId: 101,
      months: 3
    });
    expect(premiumStarsInv.user_id).toBe(101);

    const creds = model.input.paymentCredentials({
      kind: PaymentCredentialsKind.NEW,
      data: {id: 'tok_1', type: 'card'},
      save: true
    });
    expect(creds._).toBe('inputPaymentCredentials');
    expect(creds.data).toEqual({_: 'dataJSON', data: '{"id":"tok_1","type":"card"}'});
    expect(creds.pFlags.save).toBe(true);
  });

  it('builds privacy keys and rules', () => {
    expect(model.input.privacyKey(PrivacyKeyKind.PHONE_NUMBER)).toEqual({_: 'inputPrivacyKeyPhoneNumber'});
    expect(toTelegramPrivacyKey(PrivacyKeyKind.PHONE_NUMBER)).toBe('inputPrivacyKeyPhoneNumber');
    expect(() => toTelegramPrivacyKey('bogus')).toThrow();
    expect(() => toTelegramPrivacyKey('toString')).toThrow();
    expect(model.input.privacyRule(PrivacyRuleInputKind.ALLOW_ALL)).toEqual({_: 'inputPrivacyValueAllowAll'});
    expect(model.input.privacyRule({kind: PrivacyRuleInputKind.ALLOW_USERS, peerIds: [101]})).toEqual({
      _: 'inputPrivacyValueAllowUsers',
      users: [101]
    });
  });

  it('builds media and reply target inputs without exposing access hashes to UI', () => {
    const doc = {_: 'document', id: '9', access_hash: 'secret_hash', file_reference: new Uint8Array([1])};
    const mediaDoc = model.input.media({kind: InputMediaKind.DOCUMENT, document: doc, spoiler: true});
    expect(mediaDoc._).toBe('inputMediaDocument');
    expect(mediaDoc.id).toEqual({
      _: 'inputDocument',
      id: '9',
      access_hash: 'secret_hash',
      file_reference: new Uint8Array([1])
    });

    const webPage = model.input.media({kind: InputMediaKind.WEB_PAGE, url: 'https://example.com', forceLargeMedia: true});
    expect(webPage).toEqual({
      _: 'inputMediaWebPage',
      pFlags: {force_large_media: true, force_small_media: undefined, optional: true},
      url: 'https://example.com'
    });

    const reply = model.input.replyTarget({
      kind: ReplyTargetKind.MESSAGE,
      replyToMsgId: 77,
      topMsgId: 10,
      quote: {text: 'hi', entities: [], offset: 0}
    });
    expect(reply).toEqual({
      _: 'inputReplyToMessage',
      reply_to_msg_id: 77,
      top_msg_id: 10,
      quote_text: 'hi',
      quote_entities: [],
      quote_offset: 0
    });
  });

  it('builds group call refs, geo points, web file locations, collectibles, notify, sticker sets, and peer refs', () => {
    const call = {_: 'groupCall', id: '5', access_hash: 'call_hash'};
    expect(model.input.groupCallRef({kind: GroupCallRefKind.CALL, call})).toEqual({
      _: 'inputGroupCall',
      id: '5',
      access_hash: 'call_hash'
    });
    expect(model.input.groupCallRef({kind: GroupCallRefKind.SLUG, slug: 'abc'})).toEqual({
      _: 'inputGroupCallSlug',
      slug: 'abc'
    });

    expect(model.input.geoPoint({lat: 1.5, long: 2.5})).toEqual({
      _: 'inputGeoPoint',
      lat: 1.5,
      long: 2.5
    });

    expect(model.input.webFileLocation({
      kind: WebFileKind.GEO_POINT,
      geo: {lat: 1, long: 2, access_hash: 'geo_hash'},
      width: 300,
      height: 200,
      zoom: 15,
      scale: 2
    })).toEqual({
      _: 'inputWebFileGeoPointLocation',
      access_hash: 'geo_hash',
      geo_point: {_: 'inputGeoPoint', lat: 1, long: 2},
      w: 300,
      h: 200,
      zoom: 15,
      scale: 2
    });

    expect(model.input.collectible({kind: CollectibleKind.PHONE, phone: '12345'})).toEqual({
      _: 'inputCollectiblePhone',
      phone: '+12345'
    });

    expect(model.input.notifyScope(NotifyScopeKind.USERS)).toEqual({_: 'inputNotifyUsers'});
    expect(model.input.notifySettings({silent: true, muteUntil: 0})).toEqual({
      _: 'inputPeerNotifySettings',
      silent: true,
      mute_until: 0
    });

    expect(model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: {id: '1', access_hash: 's_hash'}})).toEqual({
      _: 'inputStickerSetID',
      id: '1',
      access_hash: 's_hash'
    });

    expect(model.input.emojiStatusCollectible({id: '99'})).toEqual({
      _: 'inputEmojiStatusCollectible',
      collectible_id: '99'
    });

    expect(model.input.peerFromMessage({
      kind: PeerFromMessageKind.USER,
      peer: {_: 'inputPeerChannel', channel_id: 1, access_hash: 'h'},
      msgId: 10,
      userId: 20
    })).toEqual({
      _: 'inputUserFromMessage',
      peer: {_: 'inputPeerChannel', channel_id: 1, access_hash: 'h'},
      msg_id: 10,
      user_id: 20
    });

    expect(model.input.emptyPeer()).toEqual({_: 'inputPeerEmpty'});
    expect(model.input.participantsFilter(ParticipantsFilterKind.ADMINS)).toEqual({_: 'channelParticipantsAdmins'});
    expect(model.input.participantsFilter(ParticipantsFilterKind.SEARCH, 'bob')).toEqual({_: 'channelParticipantsSearch', q: 'bob'});

    expect(model.input.paymentRequestedInfo({
      shippingAddress: {
        streetLine1: '1 Main',
        streetLine2: 'Apt 2',
        city: 'NYC',
        state: 'NY',
        countryIso2: 'US',
        postCode: '10001'
      },
      name: 'Ada',
      email: 'ada@example.com',
      phone: '12345'
    })).toEqual({
      _: 'paymentRequestedInfo',
      shipping_address: {
        _: 'postAddress',
        street_line1: '1 Main',
        street_line2: 'Apt 2',
        city: 'NYC',
        state: 'NY',
        country_iso2: 'US',
        post_code: '10001'
      },
      name: 'Ada',
      email: 'ada@example.com',
      phone: '12345'
    });

    expect(model.input.paymentRequestedInfo({})).toEqual({
      _: 'paymentRequestedInfo',
      shipping_address: undefined,
      name: undefined,
      email: undefined,
      phone: undefined
    });

    expect(model.input.currencyAmount({kind: CurrencyAmountKind.TON, amount: '500000000'})).toEqual({
      _: 'starsTonAmount',
      amount: '500000000'
    });
    expect(model.input.currencyAmount({kind: CurrencyAmountKind.STARS, amount: 42})).toEqual({
      _: 'starsAmount',
      amount: 42,
      nanos: 0
    });

    const paid = model.input.reaction({kind: 'paid'});
    expect(paid).toEqual({_: 'reactionPaid'});
    expect(model.input.reaction({kind: 'custom_emoji', documentId: '123'})).toEqual({
      _: 'reactionCustomEmoji',
      document_id: '123'
    });
    expect(model.input.reaction({kind: 'emoji', emoticon: '❤'})).toEqual({
      _: 'reactionEmoji',
      emoticon: '❤'
    });
    expect(model.input.reaction({kind: 'empty'})).toEqual({_: 'reactionEmpty'});
    expect(model.input.reactionCount({reaction: paid, count: 0})).toEqual({
      _: 'reactionCount',
      reaction: {_: 'reactionPaid'},
      count: 0
    });
    expect(model.input.document({id: '1', access_hash: 'h', file_reference: [1]})).toEqual({
      _: 'inputDocument',
      id: '1',
      access_hash: 'h',
      file_reference: [1]
    });
    expect(model.input.chatBannedRights()).toEqual({
      _: 'chatBannedRights',
      pFlags: {},
      until_date: 0
    });
    expect(model.input.emojiStatus({documentId: '5', until: 100})).toEqual({
      _: 'emojiStatus',
      document_id: '5',
      until: 100
    });
    expect(model.input.emojiStatus({documentId: '5'})).toEqual({
      _: 'emojiStatus',
      document_id: '5'
    });
    expect(model.input.stickerSetRef({kind: StickerSetRefKind.DEFAULT_TOPIC_ICONS})).toEqual({
      _: 'inputStickerSetEmojiDefaultTopicIcons'
    });
    expect(model.input.typingAction(TypingActionKind.EMOJI_INTERACTION, {
      messageId: 42,
      emoticon: '🎉',
      interaction: {_: 'dataJSON', data: '{}'}
    })).toEqual({
      _: 'sendMessageEmojiInteraction',
      msg_id: 42,
      emoticon: '🎉',
      interaction: {_: 'dataJSON', data: '{}'}
    });
    expect(model.input.typingAction(TypingActionKind.EMOJI_INTERACTION_SEEN, {
      emoticon: '🎉'
    })).toEqual({
      _: 'sendMessageEmojiInteractionSeen',
      emoticon: '🎉'
    });
  });
});
