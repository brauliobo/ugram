import {describe, expect, it} from 'vitest';
import model from '@/backends/telegram/model/index.js';
import {
  CollectibleKind,
  CurrencyAmountKind,
  InputMediaKind,
  InvoiceKind,
  ParticipantsFilterKind,
  PaymentCredentialsKind,
  PrivacyRuleInputKind,
  ReactionKind,
  StorePaymentKind
} from '@backend/model';

describe('popup payment/gift/giveaway/checklist/poll payload deep-equality', () => {
  it('builds inputPaymentCredentialsSaved deep-equal to prior inline shape', () => {
    const built = model.input.paymentCredentials({
      kind: PaymentCredentialsKind.SAVED,
      id: 'cred_1',
      tmpPassword: new Uint8Array([1, 2, 3])
    });
    expect(built).toStrictEqual({
      _: 'inputPaymentCredentialsSaved',
      id: 'cred_1',
      tmp_password: new Uint8Array([1, 2, 3])
    });
  });

  it('builds inputPaymentCredentials (new card) deep-equal with save true and save false', () => {
    const withSave = model.input.paymentCredentials({
      kind: PaymentCredentialsKind.NEW,
      data: {type: 'card', token: 'tok_123'},
      save: true
    });
    expect(withSave).toStrictEqual({
      _: 'inputPaymentCredentials',
      pFlags: {save: true},
      data: {_: 'dataJSON', data: JSON.stringify({type: 'card', token: 'tok_123'})}
    });

    const withoutSave = model.input.paymentCredentials({
      kind: PaymentCredentialsKind.NEW,
      data: {type: 'card', id: 'tok_456'},
      save: false
    });
    expect(withoutSave).toStrictEqual({
      _: 'inputPaymentCredentials',
      pFlags: {save: undefined},
      data: {_: 'dataJSON', data: JSON.stringify({type: 'card', id: 'tok_456'})}
    });
  });

  it('builds paymentRequestedInfo deep-equal with and without optional shipping address', () => {
    const full = model.input.paymentRequestedInfo({
      shippingAddress: {
        streetLine1: '1 Main',
        streetLine2: '',
        city: 'NYC',
        state: 'NY',
        countryIso2: 'US',
        postCode: '10001'
      },
      name: 'Ada',
      email: 'ada@example.com',
      phone: '+15551234567'
    });
    expect(full).toStrictEqual({
      _: 'paymentRequestedInfo',
      shipping_address: {
        _: 'postAddress',
        street_line1: '1 Main',
        street_line2: '',
        city: 'NYC',
        state: 'NY',
        country_iso2: 'US',
        post_code: '10001'
      },
      name: 'Ada',
      email: 'ada@example.com',
      phone: '+15551234567'
    });

    const minimal = model.input.paymentRequestedInfo({
      shippingAddress: undefined,
      name: undefined,
      email: 'ada@example.com',
      phone: undefined
    });
    expect(minimal).toStrictEqual({
      _: 'paymentRequestedInfo',
      shipping_address: undefined,
      name: undefined,
      email: 'ada@example.com',
      phone: undefined
    });
  });

  it('builds inputInvoiceStars with stars gift and stars topup purposes deep-equal', () => {
    const userRef = {_: 'inputUser', user_id: 42, access_hash: 'h'};
    const giftPurpose = model.input.storePayment({
      kind: StorePaymentKind.STARS_GIFT,
      amount: 199,
      currency: 'USD',
      stars: 100,
      user: userRef
    });
    expect(giftPurpose).toStrictEqual({
      _: 'inputStorePaymentStarsGift',
      user_id: userRef,
      stars: 100,
      currency: 'USD',
      amount: 199
    });
    expect(model.input.invoice({kind: InvoiceKind.STARS, purpose: giftPurpose})).toStrictEqual({
      _: 'inputInvoiceStars',
      purpose: giftPurpose
    });

    const topupPurpose = model.input.storePayment({
      kind: StorePaymentKind.STARS_TOPUP,
      amount: 499,
      currency: 'USD',
      stars: 250
    });
    expect(topupPurpose).toStrictEqual({
      _: 'inputStorePaymentStarsTopup',
      stars: 250,
      currency: 'USD',
      amount: 499
    });
    expect(model.input.invoice({kind: InvoiceKind.STARS, purpose: topupPurpose})).toStrictEqual({
      _: 'inputInvoiceStars',
      purpose: topupPurpose
    });
  });

  it('builds starsAmount and starsTonAmount deep-equal', () => {
    expect(model.input.currencyAmount({kind: CurrencyAmountKind.TON, amount: '1000000000'})).toStrictEqual({
      _: 'starsTonAmount',
      amount: '1000000000'
    });
    expect(model.input.currencyAmount({kind: CurrencyAmountKind.STARS, amount: 500, nanos: 0})).toStrictEqual({
      _: 'starsAmount',
      amount: 500,
      nanos: 0
    });
  });

  it('builds inputInvoiceStarGiftResale deep-equal with ton true and false', () => {
    const toPeer = {_: 'inputPeerUser', user_id: 7, access_hash: 'h'};
    expect(model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_RESALE,
      ton: true,
      slug: 'PlushPepe-1',
      toPeer
    })).toStrictEqual({
      _: 'inputInvoiceStarGiftResale',
      pFlags: {ton: true},
      slug: 'PlushPepe-1',
      to_id: toPeer
    });
    expect(model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_RESALE,
      ton: false,
      slug: 'PlushPepe-1',
      toPeer
    })).toStrictEqual({
      _: 'inputInvoiceStarGiftResale',
      pFlags: {ton: undefined},
      slug: 'PlushPepe-1',
      to_id: toPeer
    });
  });

  it('builds inputInvoiceStarGift, inputInvoicePremiumGiftStars, and inputInvoicePremiumGiftCode deep-equal', () => {
    const peer = {_: 'inputPeerUser', user_id: 9, access_hash: 'h'};
    const inputUser = {_: 'inputUser', user_id: 9, access_hash: 'h'};
    const text = model.input.textWithEntities('Happy birthday!', []);
    expect(text).toStrictEqual({_: 'textWithEntities', text: 'Happy birthday!', entities: []});

    expect(model.input.invoice({
      kind: InvoiceKind.STAR_GIFT,
      hideName: false,
      includeUpgrade: true,
      message: undefined,
      peer,
      giftId: '101'
    })).toStrictEqual({
      _: 'inputInvoiceStarGift',
      pFlags: {include_upgrade: true},
      peer,
      gift_id: '101',
      message: undefined
    });

    expect(model.input.invoice({
      kind: InvoiceKind.PREMIUM_GIFT_STARS,
      user: inputUser,
      months: 3,
      message: text
    })).toStrictEqual({
      _: 'inputInvoicePremiumGiftStars',
      user_id: inputUser,
      months: 3,
      message: text
    });

    const option = {_: 'premiumGiftCodeOption', months: 3, currency: 'USD', amount: 1199};
    const sendGiftPurpose = model.input.storePayment({
      kind: StorePaymentKind.PREMIUM_GIFT_CODE,
      users: [inputUser],
      currency: 'USD',
      amount: 1199,
      message: undefined
    });
    expect(sendGiftPurpose).toStrictEqual({
      _: 'inputStorePaymentPremiumGiftCode',
      users: [inputUser],
      currency: 'USD',
      amount: 1199,
      message: undefined
    });
    expect(model.input.invoice({
      kind: InvoiceKind.PREMIUM_GIFT_CODE,
      purpose: sendGiftPurpose,
      option
    })).toStrictEqual({
      _: 'inputInvoicePremiumGiftCode',
      purpose: sendGiftPurpose,
      option
    });

    const giftPremiumPurpose = model.input.storePayment({
      kind: StorePaymentKind.PREMIUM_GIFT_CODE,
      amount: 1199,
      currency: 'USD',
      users: [inputUser]
    });
    expect(giftPremiumPurpose).toStrictEqual({
      _: 'inputStorePaymentPremiumGiftCode',
      users: [inputUser],
      currency: 'USD',
      amount: 1199
    });
  });

  it('builds transfer, auction bid, upgrade, collectible, and emojiStatusCollectible payloads deep-equal', () => {
    const savedGiftInput = {_: 'inputSavedStarGiftUser', msg_id: 55};
    const toPeer = {_: 'inputPeerUser', user_id: 12, access_hash: 'h'};

    expect(model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_TRANSFER,
      savedGiftInput,
      toPeer
    })).toStrictEqual({
      _: 'inputInvoiceStarGiftTransfer',
      stargift: savedGiftInput,
      to_id: toPeer
    });

    expect(model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_AUCTION_BID,
      hideName: false,
      updateBid: true,
      giftId: '777',
      bidAmount: '250'
    })).toStrictEqual({
      _: 'inputInvoiceStarGiftAuctionBid',
      pFlags: {hide_name: undefined, update_bid: true},
      gift_id: '777',
      bid_amount: '250'
    });

    expect(model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_PREPAID_UPGRADE,
      hash: 'prepaid_hash',
      peer: toPeer
    })).toStrictEqual({
      _: 'inputInvoiceStarGiftPrepaidUpgrade',
      peer: toPeer,
      hash: 'prepaid_hash'
    });

    expect(model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_UPGRADE,
      savedGiftInput,
      keepOriginalDetails: false
    })).toStrictEqual({
      _: 'inputInvoiceStarGiftUpgrade',
      pFlags: {keep_original_details: undefined},
      stargift: savedGiftInput
    });

    expect(model.input.emojiStatusCollectible({id: '9001'})).toStrictEqual({
      _: 'inputEmojiStatusCollectible',
      collectible_id: '9001'
    });

    expect(model.input.collectible({kind: CollectibleKind.USERNAME, username: 'alice'})).toStrictEqual({
      _: 'inputCollectibleUsername',
      username: 'alice'
    });
    expect(model.input.collectible({kind: CollectibleKind.PHONE, phone: '8881234'})).toStrictEqual({
      _: 'inputCollectiblePhone',
      phone: '+8881234'
    });
  });

  it('builds giveaway store payments and invoices matching da7f214d9 wire fields', () => {
    const boostPeer = {_: 'inputPeerChannel', channel_id: 100, access_hash: 'h'};
    const extraPeer = {_: 'inputPeerChannel', channel_id: 200, access_hash: 'h2'};

    const starsPurpose = model.input.storePayment({
      kind: StorePaymentKind.STARS_GIVEAWAY,
      onlyNewSubscribers: false,
      winnersAreVisible: true,
      boostPeer,
      randomId: '12345',
      untilDate: 1700000000,
      additionalPeers: [extraPeer],
      countriesIso2: ['US'],
      prizeDescription: 'Bonus',
      stars: 1000,
      currency: 'USD',
      amount: 1999,
      users: 10
    });
    expect(starsPurpose).toStrictEqual({
      _: 'inputStorePaymentStarsGiveaway',
      pFlags: {only_new_subscribers: undefined, winners_are_visible: true},
      stars: 1000,
      boost_peer: boostPeer,
      additional_peers: [extraPeer],
      countries_iso2: ['US'],
      prize_description: 'Bonus',
      random_id: '12345',
      until_date: 1700000000,
      currency: 'USD',
      amount: 1999,
      users: 10
    });
    expect(model.input.invoice({kind: InvoiceKind.STARS, purpose: starsPurpose})).toStrictEqual({
      _: 'inputInvoiceStars',
      purpose: starsPurpose
    });

    const premiumPurpose = model.input.storePayment({
      kind: StorePaymentKind.PREMIUM_GIVEAWAY,
      onlyNewSubscribers: true,
      winnersAreVisible: false,
      boostPeer,
      randomId: '99999',
      untilDate: 1700000000,
      additionalPeers: undefined,
      countriesIso2: undefined,
      prizeDescription: undefined,
      currency: 'USD',
      amount: 2999
    });
    expect(premiumPurpose).toStrictEqual({
      _: 'inputStorePaymentPremiumGiveaway',
      pFlags: {only_new_subscribers: true, winners_are_visible: undefined},
      boost_peer: boostPeer,
      additional_peers: undefined,
      countries_iso2: undefined,
      prize_description: undefined,
      random_id: '99999',
      until_date: 1700000000,
      currency: 'USD',
      amount: 2999
    });
    const option = {_: 'premiumGiftCodeOption', months: 3, users: 10, currency: 'USD', amount: 2999};
    expect(model.input.invoice({kind: InvoiceKind.PREMIUM_GIFT_CODE, purpose: premiumPurpose, option})).toStrictEqual({
      _: 'inputInvoicePremiumGiftCode',
      purpose: premiumPurpose,
      option
    });
  });

  it('builds checklist todoItem, inputMediaTodo, and paid reaction deep-equal', () => {
    expect(model.input.todoItem({id: 3, text: 'Buy milk'})).toStrictEqual({
      _: 'todoItem',
      id: 3,
      title: {_: 'textWithEntities', text: 'Buy milk', entities: []}
    });

    expect(model.input.media({
      kind: InputMediaKind.TODO,
      othersCanAppend: true,
      othersCanComplete: false,
      title: 'Groceries',
      tasks: [{id: 1, text: 'Eggs'}, {id: 2, text: 'Bread'}]
    })).toStrictEqual({
      _: 'inputMediaTodo',
      todo: {
        _: 'todoList',
        pFlags: {others_can_append: true, others_can_complete: undefined},
        title: {_: 'textWithEntities', text: 'Groceries', entities: []},
        list: [
          {_: 'todoItem', id: 1, title: {_: 'textWithEntities', text: 'Eggs', entities: []}},
          {_: 'todoItem', id: 2, title: {_: 'textWithEntities', text: 'Bread', entities: []}}
        ]
      }
    });

    expect(model.input.reaction({kind: ReactionKind.PAID})).toStrictEqual({_: 'reactionPaid'});
  });

  it('preserves noncontact_peers_paid_stars and disallowed_gifts while clearing hide_read_marks in globalPrivacySettings', () => {
    const disallowedGifts = {_: 'disallowedGiftsSettings', pFlags: {disallow_unlimited_stargifts: true}};
    const original = {
      _: 'globalPrivacySettings',
      pFlags: {
        archive_and_mute_new_noncontact_peers: true,
        keep_archived_unmuted: true,
        hide_read_marks: true,
        display_gifts_button: true
      },
      noncontact_peers_paid_stars: 50,
      disallowed_gifts: disallowedGifts
    };
    const draft = model.privacy.toGlobalPrivacyDraft(original);
    const rebuilt = model.input.globalPrivacySettings({...draft, hideReadMarks: false});
    expect(rebuilt).toStrictEqual({
      _: 'globalPrivacySettings',
      pFlags: {
        archive_and_mute_new_noncontact_peers: true,
        keep_archived_unmuted: true,
        keep_archived_folders: undefined,
        hide_read_marks: undefined,
        new_noncontact_peers_require_premium: undefined,
        display_gifts_button: true
      },
      noncontact_peers_paid_stars: 50,
      disallowed_gifts: disallowedGifts
    });
    expect(model.privacy.toGlobalPrivacyDraft(rebuilt)).toStrictEqual({
      ...draft,
      hideReadMarks: false
    });
  });

  it('builds birthday, emailVerificationCode, privacyRule, and participantsFilter payloads deep-equal', () => {
    expect(model.input.birthday({day: 15, month: 6, year: undefined})).toStrictEqual({
      _: 'birthday',
      day: 15,
      month: 6,
      year: undefined
    });
    expect(model.input.birthday({day: 15, month: 6, year: 1995})).toStrictEqual({
      _: 'birthday',
      day: 15,
      month: 6,
      year: 1995
    });
    expect(model.input.emailVerificationCode('123456')).toStrictEqual({
      _: 'emailVerificationCode',
      code: '123456'
    });
    expect(model.input.privacyRule(PrivacyRuleInputKind.ALLOW_ALL)).toStrictEqual({
      _: 'inputPrivacyValueAllowAll'
    });
    expect(model.input.participantsFilter(ParticipantsFilterKind.SEARCH, 'alice')).toStrictEqual({
      _: 'channelParticipantsSearch',
      q: 'alice'
    });
    expect(model.input.participantsFilter(ParticipantsFilterKind.ADMINS)).toStrictEqual({
      _: 'channelParticipantsAdmins'
    });
  });
});
