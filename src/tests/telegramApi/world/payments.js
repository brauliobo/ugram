import {peerKey, peerUser} from './entities';
import {canAdminister} from './groups';

const BASE_PIXEL_WEBP = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const fromBase64 = (data) => Uint8Array.from(atob(data), (char) => char.charCodeAt(0));

function starsAmount(amount) {
  return {_: 'starsAmount', amount: Number(amount), nanos: 0};
}

function tonAmount(amount) {
  return {_: 'starsTonAmount', amount: String(amount)};
}

function makeSticker(world, emoji) {
  return world.files.sticker(emoji);
}

function makePhoto(world) {
  return {
    _: 'photo',
    pFlags: {},
    id: world.nextUid++,
    access_hash: '1',
    file_reference: new Uint8Array([1, 2, 3]),
    date: world.now,
    sizes: [
      {_: 'photoStrippedSize', type: 'i', bytes: new Uint8Array([1, 10, 10, 0])},
      {_: 'photoCachedSize', type: 'm', w: 100, h: 100, bytes: fromBase64(BASE_PIXEL_WEBP)}
    ],
    dc_id: 2
  };
}

function ledgerPeer(target) {
  return typeof target === 'object' ? target : peerUser(target);
}

export class PaymentsWorld {
  ledgers = new Map();
  revenues = new Map();
  invoices = new Map();
  slugs = new Map();
  forms = new Map();
  receipts = new Map();
  paidMedia = new Map();
  boosts = new Map();
  myBoostSlotsByUser = new Map();
  giveaways = new Map();
  giftCodes = new Map();
  nextId = 1;

  constructor(world) {
    this.world = world;
    this.topupOptions = [
      {stars: 100, amount: 199, currency: 'USD', storeProduct: 'stars.100', extended: false},
      {stars: 500, amount: 999, currency: 'USD', storeProduct: 'stars.500', extended: false},
      {stars: 1000, amount: 1999, currency: 'USD', storeProduct: 'stars.1000', extended: true}
    ];
    this.starsGiftOptions = [
      {stars: 100, amount: 199, currency: 'USD', storeProduct: 'gift.100', extended: false},
      {stars: 250, amount: 499, currency: 'USD', storeProduct: 'gift.250', extended: false}
    ];
    this.premiumGiftCodeOptions = [
      {users: 1, months: 3, currency: 'USD', amount: 1199},
      {users: 1, months: 3, currency: 'XTR', amount: 1000},
      {users: 1, months: 6, currency: 'USD', amount: 1999},
      {users: 1, months: 6, currency: 'XTR', amount: 1700},
      {users: 1, months: 12, currency: 'USD', amount: 2999},
      {users: 1, months: 12, currency: 'XTR', amount: 2500},
      {users: 5, months: 3, currency: 'USD', amount: 5499},
      {users: 5, months: 12, currency: 'USD', amount: 13999},
      {users: 10, months: 3, currency: 'USD', amount: 9999},
      {users: 10, months: 12, currency: 'USD', amount: 24999}
    ];
    this.starsGiveawayOptions = [
      {
        stars: 1000,
        yearlyBoosts: 4,
        currency: 'USD',
        amount: 1999,
        default: true,
        winners: [
          {users: 5, perUserStars: 200, default: true},
          {users: 10, perUserStars: 100}
        ]
      },
      {
        stars: 2500,
        yearlyBoosts: 10,
        currency: 'USD',
        amount: 4499,
        extended: true,
        winners: [
          {users: 5, perUserStars: 500, default: true},
          {users: 25, perUserStars: 100}
        ]
      }
    ];
    this.starGifts = [
      {
        id: '1001',
        title: 'Sweet Rose',
        stars: 25,
        convertStars: 21,
        limited: false,
        sticker: makeSticker(world, '🌹')
      },
      {
        id: '1002',
        title: 'Heart Locket',
        stars: 50,
        convertStars: 42,
        upgradeStars: 25,
        limited: true,
        availabilityTotal: 100,
        availabilityRemains: 10,
        sticker: makeSticker(world, '💝')
      },
      {
        id: '1003',
        title: 'Plush Pepe',
        stars: 500,
        convertStars: 425,
        limited: true,
        soldOut: true,
        availabilityTotal: 100,
        availabilityRemains: 0,
        sticker: makeSticker(world, '🐸')
      }
    ];
  }

  ledger(target) {
    const key = peerKey(ledgerPeer(target));
    let state = this.ledgers.get(key);
    if(!state) {
      state = {
        starsBalance: 0,
        tonBalance: 0n,
        starsTransactions: [],
        tonTransactions: [],
        subscriptions: [],
        issuers: new Map(),
        savedInfo: undefined,
        savedCredentials: [],
        savedGifts: []
      };
      this.ledgers.set(key, state);
    }
    return state;
  }

  revenue(peer) {
    const key = peerKey(peer);
    let state = this.revenues.get(key);
    if(!state) {
      state = {
        stars: {currentBalance: 0, availableBalance: 0, overallRevenue: 0, withdrawalEnabled: true, nextWithdrawalAt: 0, usdRate: 0.013},
        ton: {currentBalance: 0n, availableBalance: 0n, overallRevenue: 0n, withdrawalEnabled: true, nextWithdrawalAt: 0, usdRate: 5.0},
        connectedBots: [],
        suggestedBots: []
      };
      this.revenues.set(key, state);
    }
    return state;
  }

  creditStars(target, amount, {title, description, peer = {_: 'starsTransactionPeerPremiumBot'}, gift, reaction, msgId, notify = true} = {}) {
    const targetPeer = ledgerPeer(target);
    const state = this.ledger(targetPeer);
    state.starsBalance += Number(amount);
    const tx = {
      id: `stx_${this.nextId++}`,
      amount: Number(amount),
      date: ++this.world.now,
      peer,
      title,
      description,
      gift,
      reaction,
      msgId
    };
    state.starsTransactions.unshift(tx);
    if(notify && targetPeer._ === 'peerUser') {
      this.world.publish(targetPeer.user_id, {_: 'updateStarsBalance', balance: starsAmount(state.starsBalance)});
    }
    return tx;
  }

  debitStars(target, amount, {title, description, peer = {_: 'starsTransactionPeerPremiumBot'}, gift, reaction, msgId, notify = true} = {}, error) {
    const targetPeer = ledgerPeer(target);
    const state = this.ledger(targetPeer);
    if(state.starsBalance < Number(amount)) {
      throw error('BALANCE_TOO_LOW');
    }
    state.starsBalance -= Number(amount);
    const tx = {
      id: `stx_${this.nextId++}`,
      amount: -Number(amount),
      date: ++this.world.now,
      peer,
      title,
      description,
      gift,
      reaction,
      msgId
    };
    state.starsTransactions.unshift(tx);
    if(notify && targetPeer._ === 'peerUser') {
      this.world.publish(targetPeer.user_id, {_: 'updateStarsBalance', balance: starsAmount(state.starsBalance)});
    }
    return tx;
  }

  creditTon(target, nanoton, {title, description, peer = {_: 'starsTransactionPeerFragment'}, notify = true} = {}) {
    const targetPeer = ledgerPeer(target);
    const state = this.ledger(targetPeer);
    const delta = BigInt(nanoton);
    state.tonBalance += delta;
    const tx = {
      id: `ttx_${this.nextId++}`,
      amount: delta,
      date: ++this.world.now,
      peer,
      title,
      description
    };
    state.tonTransactions.unshift(tx);
    if(notify && targetPeer._ === 'peerUser') {
      this.world.publish(targetPeer.user_id, {_: 'updateStarsBalance', balance: tonAmount(state.tonBalance)});
    }
    return tx;
  }

  setRevenue(peer, {ton = false, currentBalance = 0, availableBalance = 0, overallRevenue = 0, withdrawalEnabled = true, nextWithdrawalAt = 0, usdRate} = {}) {
    const rev = this.revenue(peer);
    const bucket = ton ? rev.ton : rev.stars;
    bucket.currentBalance = ton ? BigInt(currentBalance) : Number(currentBalance);
    bucket.availableBalance = ton ? BigInt(availableBalance) : Number(availableBalance);
    bucket.overallRevenue = ton ? BigInt(overallRevenue) : Number(overallRevenue);
    bucket.withdrawalEnabled = withdrawalEnabled;
    bucket.nextWithdrawalAt = nextWithdrawalAt;
    if(usdRate !== undefined) bucket.usdRate = usdRate;
    return bucket;
  }

  addSuggestedAffiliate(peer, bot, {commissionPermille = 150, durationMonths = 12, dailyRevenueStars = 40} = {}) {
    const rev = this.revenue(peer);
    rev.suggestedBots.push({
      botId: bot.id,
      commissionPermille,
      durationMonths,
      dailyRevenueStars
    });
  }

  addConnectedAffiliate(peer, bot, {commissionPermille = 150, durationMonths = 12, participants = 4, revenue = 120, url} = {}) {
    const rev = this.revenue(peer);
    const entry = {
      botId: bot.id,
      url: url || `https://t.me/${bot.username || `bot${bot.id}`}?start=_tgr_ref${this.nextId++}`,
      date: ++this.world.now,
      commissionPermille,
      durationMonths,
      participants,
      revenue,
      revoked: false
    };
    rev.connectedBots.push(entry);
    return entry;
  }

  setSavedCredentials(userId, {id = 'card_1', title = 'Mastercard *1234', savedInfo} = {}) {
    const state = this.ledger(userId);
    state.savedCredentials = [{_: 'paymentSavedCredentialsCard', id, title}];
    if(savedInfo) state.savedInfo = savedInfo;
  }

  createInvoiceEntry(botId, {
    title,
    description,
    currency = 'USD',
    prices,
    test = true,
    shippingAddressRequested = false,
    nameRequested = false,
    phoneRequested = false,
    emailRequested = false,
    flexible = false,
    recurring = false,
    maxTipAmount,
    suggestedTipAmounts,
    termsUrl,
    providerId,
    nativeProvider,
    url = 'about:blank'
  }) {
    return {
      botId,
      providerId: providerId ?? botId,
      title,
      description,
      nativeProvider,
      url,
      invoice: {
        _: 'invoice',
        pFlags: {
          ...(test && {test: true}),
          ...(nameRequested && {name_requested: true}),
          ...(phoneRequested && {phone_requested: true}),
          ...(emailRequested && {email_requested: true}),
          ...(shippingAddressRequested && {shipping_address_requested: true}),
          ...(flexible && {flexible: true}),
          ...(recurring && {recurring: true})
        },
        currency,
        prices: prices.map((price) => ({_: 'labeledPrice', label: price.label, amount: Number(price.amount)})),
        ...(maxTipAmount !== undefined && {max_tip_amount: Number(maxTipAmount)}),
        ...(suggestedTipAmounts && {suggested_tip_amounts: suggestedTipAmounts.map(Number)}),
        ...(termsUrl && {terms_url: termsUrl})
      },
      shippingOptions: shippingAddressRequested ? [
        {_: 'shippingOption', id: 'standard', title: 'Standard Shipping', prices: [{_: 'labeledPrice', label: 'Standard', amount: 200}]},
        {_: 'shippingOption', id: 'express', title: 'Express Shipping', prices: [{_: 'labeledPrice', label: 'Express', amount: 500}]}
      ] : []
    };
  }

  addInvoiceSlug(slug, botId, options) {
    const entry = this.createInvoiceEntry(botId, options);
    this.slugs.set(slug, entry);
    return entry;
  }

  addInvoiceMessage(botId, peer, options) {
    const entry = this.createInvoiceEntry(botId, options);
    const {currency, prices, pFlags} = entry.invoice;
    const totalAmount = prices.reduce((sum, item) => sum + item.amount, 0);
    const media = {
      _: 'messageMediaInvoice',
      pFlags: {
        ...(pFlags.shipping_address_requested && {shipping_address_requested: true}),
        ...(pFlags.test && {test: true})
      },
      title: entry.title,
      description: entry.description,
      currency,
      total_amount: totalAmount,
      start_param: `inv_${this.nextId++}`
    };
    const replyMarkup = {
      _: 'replyInlineMarkup',
      rows: [{
        _: 'keyboardButtonRow',
        buttons: [{_: 'keyboardButtonBuy', text: options.buttonText ?? 'Pay'}]
      }]
    };
    const sent = this.world.send(botId, peer, {media, replyMarkup});
    this.invoices.set(sent.message.uid, {
      ...entry,
      peer: peer._ === 'peerUser' ? peerUser(botId) : peer
    });
    return sent.message;
  }

  addPaidMediaMessage(senderId, peer, {starsAmount: stars, text = '', w = 100, h = 100} = {}) {
    const media = {
      _: 'messageMediaPaidMedia',
      stars_amount: Number(stars),
      extended_media: [{
        _: 'messageExtendedMediaPreview',
        pFlags: {},
        w,
        h
      }]
    };
    const sent = this.world.send(senderId, peer, {text, media});
    this.paidMedia.set(sent.message.uid, {
      senderId,
      peer: peer._ === 'peerUser' ? peerUser(senderId) : peer,
      stars: Number(stars),
      unlockedMedia: {_: 'messageMediaPhoto', pFlags: {}, photo: makePhoto(this.world)}
    });
    return sent.message;
  }

  ensureRevenueAccess(peer, me, error) {
    if(peer._ === 'peerChannel') {
      const chat = this.world.chats.get(peer.channel_id);
      if(!chat || (!canAdminister(chat, me, 'post_messages') && chat.creatorId !== me)) {
        throw error('CHAT_ADMIN_REQUIRED');
      }
      return;
    }
    if(peer.user_id !== me) {
      throw error('PEER_ID_INVALID');
    }
  }

  channelBoosts(peer) {
    const key = peerKey(peer);
    let state = this.boosts.get(key);
    if(!state) {
      const channelId = peer.channel_id ?? peer.chat_id ?? peer;
      const chat = this.world.chats.get(channelId);
      const slug = chat?.username || `c/${channelId}`;
      state = {
        level: 0,
        boosts: 0,
        currentLevelBoosts: 0,
        nextLevelBoosts: 4,
        boostUrl: `https://t.me/boost/${slug}`,
        boosters: [],
        prepaidGiveaways: []
      };
      this.boosts.set(key, state);
    }
    return state;
  }

  myBoostSlots(userId) {
    let slots = this.myBoostSlotsByUser.get(userId);
    if(!slots) {
      const now = this.world.now;
      slots = [
        {slot: 1, peer: undefined, date: now - 3600, expires: now + 30 * 86400},
        {slot: 2, peer: undefined, date: now - 3600, expires: now + 30 * 86400}
      ];
      this.myBoostSlotsByUser.set(userId, slots);
    }
    return slots;
  }

  addPrepaidGiveaway(peer, {id = String(this.nextId++), months = 3, quantity = 5, stars, boosts} = {}) {
    const state = this.channelBoosts(peer);
    const entry = {
      id: String(id),
      quantity,
      date: ++this.world.now,
      ...(stars ? {stars, boosts: boosts ?? 4} : {months})
    };
    state.prepaidGiveaways.push(entry);
    return entry;
  }

  addGiftCode(slug, {viaGiveaway = true, fromPeer, giveawayMsgId, toId, days = 90, usedDate} = {}) {
    const entry = {
      slug,
      viaGiveaway,
      fromPeer,
      giveawayMsgId,
      toId,
      date: ++this.world.now,
      days,
      usedDate
    };
    this.giftCodes.set(slug, entry);
    return entry;
  }

  addGiveawayMessage(senderId, peer, {
    channels = [peer.channel_id],
    quantity = 5,
    months = 3,
    stars,
    onlyNewSubscribers = false,
    winnersAreVisible = true,
    countries = [],
    prizeDescription,
    untilDate = this.world.now + 3 * 86400,
    participating = true
  } = {}) {
    const media = {
      _: 'messageMediaGiveaway',
      pFlags: {
        ...(onlyNewSubscribers && {only_new_subscribers: true}),
        ...(winnersAreVisible && {winners_are_visible: true})
      },
      channels,
      ...(countries.length && {countries_iso2: countries}),
      ...(prizeDescription && {prize_description: prizeDescription}),
      quantity,
      ...(months && !stars && {months}),
      ...(stars && {stars: Number(stars)}),
      until_date: untilDate
    };
    const sent = this.world.send(senderId, peer, {media});
    this.giveaways.set(sent.message.uid, {
      kind: 'active',
      startDate: this.world.now - 60,
      participating
    });
    return sent;
  }

  addGiveawayResultsMessage(senderId, channel, {
    launchMsgId,
    winners,
    unclaimedCount = 0,
    months = 3,
    stars,
    prizeDescription,
    giftCodeSlug = `gift_${this.nextId++}`,
    untilDate = this.world.now - 60,
    winnerId
  } = {}) {
    const winnerIds = winners.map((u) => typeof u === 'object' ? u.id : u);
    const media = {
      _: 'messageMediaGiveawayResults',
      pFlags: {},
      channel_id: channel.id,
      launch_msg_id: launchMsgId,
      winners_count: winnerIds.length,
      unclaimed_count: unclaimedCount,
      winners: winnerIds,
      ...(months && !stars && {months}),
      ...(stars && {stars: Number(stars)}),
      ...(prizeDescription && {prize_description: prizeDescription}),
      until_date: untilDate
    };
    const sent = this.world.send(senderId, channel.peer, {media});
    this.giveaways.set(sent.message.uid, {
      kind: 'results',
      startDate: untilDate - 3600,
      finishDate: untilDate,
      winnersCount: winnerIds.length,
      activatedCount: 0,
      winnerIds: new Set(winnerId !== undefined ? [winnerId] : winnerIds),
      giftCodeSlug
    });
    if(giftCodeSlug) {
      this.addGiftCode(giftCodeSlug, {
        viaGiveaway: true,
        fromPeer: channel.peer,
        giveawayMsgId: launchMsgId,
        toId: winnerId ?? winnerIds[0],
        days: (months || 3) * 30
      });
    }
    return sent;
  }
}

export function paymentsWorld(world) {
  let instance = world._payments;
  if(!instance) {
    instance = new PaymentsWorld(world);
    world._payments = instance;
  }
  return instance;
}

export function transactionView(tx, ton = false) {
  return {
    _: 'starsTransaction',
    pFlags: {
      ...(tx.refund && {refund: true}),
      ...(tx.pending && {pending: true}),
      ...(tx.failed && {failed: true}),
      ...(tx.gift && {gift: true}),
      ...(tx.reaction && {reaction: true})
    },
    id: tx.id,
    amount: ton ? tonAmount(tx.amount) : starsAmount(tx.amount),
    date: tx.date,
    peer: tx.peer,
    ...(tx.title && {title: tx.title}),
    ...(tx.description && {description: tx.description}),
    ...(tx.msgId && {msg_id: tx.msgId}),
    ...(tx.subscriptionPeriod && {subscription_period: tx.subscriptionPeriod})
  };
}

export function starGiftView(gift) {
  return {
    _: 'starGift',
    pFlags: {
      ...(gift.limited && {limited: true}),
      ...(gift.soldOut && {sold_out: true}),
      ...(gift.birthday && {birthday: true}),
      ...(gift.requirePremium && {require_premium: true})
    },
    id: gift.id,
    sticker: gift.sticker,
    stars: gift.stars,
    convert_stars: gift.convertStars,
    ...(gift.limited && {
      availability_remains: gift.availabilityRemains,
      availability_total: gift.availabilityTotal
    }),
    ...(gift.soldOut && {
      first_sale_date: gift.firstSaleDate ?? 1700000000,
      last_sale_date: gift.lastSaleDate ?? 1700001000
    }),
    ...(gift.resaleCount && {availability_resale: gift.resaleCount, resell_min_stars: gift.floorPrice}),
    ...(gift.upgradeStars !== undefined && {upgrade_stars: gift.upgradeStars}),
    ...(gift.title && {title: gift.title})
  };
}

export function peerUsersFor(world, me, peer) {
  const ids = peer._ === 'peerUser' ? [me, peer.user_id] : [me];
  return [...new Set(ids)].map((id) => world.userView(me, id));
}

export {peerUser, starsAmount, tonAmount};
