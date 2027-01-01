import {checkPassword} from '../world/srp';
import {unixTime} from '../world/login';
import {paymentsWorld, peerUser, peerUsersFor, starGiftView, starsAmount, tonAmount, transactionView} from '../world/payments';
import {getGiftPaymentForm, payGiftForm} from './gifts';

function checkoutInvoice(invoice, world, me, error) {
  const pw = paymentsWorld(world);
  if(invoice._ === 'inputInvoiceSlug') {
    const inv = pw.slugs.get(invoice.slug);
    if(!inv) throw error('INVOICE_INVALID');
    return {inv, slug: invoice.slug, peer: peerUser(inv.botId)};
  }
  const peer = world.peerFromInput(me, invoice.peer, error);
  const msg = world.message(me, peer, invoice.msg_id);
  if(!msg) throw error('MESSAGE_ID_INVALID');
  return {peer, msgId: msg.id, uid: msg.uid, inv: pw.invoices.get(msg.uid), pm: pw.paidMedia.get(msg.uid)};
}

function paginate(items, offset, limit) {
  const start = offset ? Number(offset) : 0;
  const slice = items.slice(start, start + limit);
  const nextOffset = start + slice.length < items.length ? String(start + slice.length) : undefined;
  return {slice, nextOffset};
}

function statsGraph() {
  return {_: 'statsGraph', pFlags: {}, json: {_: 'dataJSON', data: '{}'}};
}

function revenueStatusView(bucket, ton) {
  const wrap = ton ? tonAmount : starsAmount;
  return {
    _: 'starsRevenueStatus',
    pFlags: {...(bucket.withdrawalEnabled && {withdrawal_enabled: true})},
    current_balance: wrap(bucket.currentBalance),
    available_balance: wrap(bucket.availableBalance),
    overall_revenue: wrap(bucket.overallRevenue),
    ...(bucket.nextWithdrawalAt && {next_withdrawal_at: bucket.nextWithdrawalAt})
  };
}

function connectedBotView(bot) {
  return {
    _: 'connectedBotStarRef',
    pFlags: {...(bot.revoked && {revoked: true})},
    url: bot.url,
    date: bot.date,
    bot_id: bot.botId,
    commission_permille: bot.commissionPermille,
    ...(bot.durationMonths && {duration_months: bot.durationMonths}),
    participants: bot.participants,
    revenue: bot.revenue
  };
}

function connectedBotsResponse(world, me, rev) {
  const active = rev.connectedBots.filter((bot) => !bot.revoked);
  return {
    _: 'payments.connectedStarRefBots',
    count: active.length,
    connected_bots: active.map(connectedBotView),
    users: active.map((bot) => world.userView(me, bot.botId))
  };
}

function userIdOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error).user_id;
}

function starGiftOptionsSum(pw, invoice) {
  const gift = pw.starGifts.find((item) => String(item.id) === String(invoice.gift_id));
  if(!gift) return undefined;
  return gift.stars + (invoice.pFlags?.include_upgrade ? (gift.upgradeStars || 0) : 0);
}

export default {
  'payments.getPremiumGiftCodeOptions'(params, {world}) {
    return paymentsWorld(world).premiumGiftCodeOptions.map((option) => ({
      _: 'premiumGiftCodeOption',
      pFlags: {},
      users: option.users,
      months: option.months,
      currency: option.currency,
      amount: option.amount
    }));
  },

  'payments.getStarsGiveawayOptions'(params, {world}) {
    return paymentsWorld(world).starsGiveawayOptions.map((option) => ({
      _: 'starsGiveawayOption',
      pFlags: {
        ...(option.extended && {extended: true}),
        ...(option.default && {default: true})
      },
      stars: option.stars,
      yearly_boosts: option.yearlyBoosts,
      currency: option.currency,
      amount: option.amount,
      winners: option.winners.map((w) => ({
        _: 'starsGiveawayWinnersOption',
        pFlags: {...(w.default && {default: true})},
        users: w.users,
        per_user_stars: w.perUserStars
      }))
    }));
  },

  'payments.getGiveawayInfo'({peer, msg_id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const msg = world.message(me, target, msg_id);
    if(!msg) throw error('MESSAGE_ID_INVALID');
    const pw = paymentsWorld(world);
    const info = pw.giveaways.get(msg.uid);
    if(!info) throw error('MESSAGE_ID_INVALID');
    if(info.kind === 'results' || msg.media?._ === 'messageMediaGiveawayResults') {
      const winner = info.winnerIds?.has(me);
      return {
        _: 'payments.giveawayInfoResults',
        pFlags: {
          ...(winner && {winner: true}),
          ...(info.refunded && {refunded: true})
        },
        start_date: info.startDate,
        ...(winner && info.giftCodeSlug && {gift_code_slug: info.giftCodeSlug}),
        ...(winner && info.starsPrize !== undefined && {stars_prize: info.starsPrize}),
        finish_date: info.finishDate,
        winners_count: info.winnersCount,
        ...(info.activatedCount !== undefined && {activated_count: info.activatedCount})
      };
    }
    return {
      _: 'payments.giveawayInfo',
      pFlags: {
        ...(info.participating && {participating: true})
      },
      start_date: info.startDate
    };
  },

  'payments.launchPrepaidGiveaway'({peer, giveaway_id, purpose}, {world, me, server, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    const state = pw.channelBoosts(target);
    const idx = state.prepaidGiveaways.findIndex((g) => String(g.id) === String(giveaway_id));
    if(idx === -1) throw new Error('Cannot launch a giveaway missing from the prepaid list');
    const [prepaid] = state.prepaidGiveaways.splice(idx, 1);
    const channels = [target.channel_id, ...(purpose.additional_peers || []).map((p) => world.peerFromInput(me, p, error).channel_id)];
    const sent = pw.addGiveawayMessage(me, target, {
      channels,
      quantity: prepaid.quantity,
      months: prepaid.months,
      stars: prepaid.stars,
      onlyNewSubscribers: !!purpose.pFlags?.only_new_subscribers,
      winnersAreVisible: !!purpose.pFlags?.winners_are_visible,
      countries: purpose.countries_iso2 || [],
      prizeDescription: purpose.prize_description,
      untilDate: purpose.until_date
    });
    state.boosts += prepaid.boosts ?? prepaid.quantity * 4;
    if(state.nextLevelBoosts !== undefined && state.boosts >= state.nextLevelBoosts) {
      state.level += 1;
      state.currentLevelBoosts = state.nextLevelBoosts;
      state.nextLevelBoosts += 4;
    }
    return server.updates(me, [{_: 'updateNewChannelMessage', message: sent.message, pts: sent.pts, pts_count: 1}]);
  },

  'payments.checkGiftCode'({slug}, {world, me, error}) {
    const code = paymentsWorld(world).giftCodes.get(slug);
    if(!code) throw error('GIFT_SLUG_EXPIRED');
    return {
      _: 'payments.checkedGiftCode',
      pFlags: {...(code.viaGiveaway && {via_giveaway: true})},
      ...(code.fromPeer && {from_id: code.fromPeer}),
      ...(code.giveawayMsgId && {giveaway_msg_id: code.giveawayMsgId}),
      ...(code.toId !== undefined && {to_id: code.toId}),
      date: code.date,
      days: code.days,
      ...(code.usedDate && {used_date: code.usedDate}),
      ...world.peersIn(me, code.fromPeer)
    };
  },

  'payments.applyGiftCode'({slug}, {world, me, server, error}) {
    const code = paymentsWorld(world).giftCodes.get(slug);
    if(!code) throw error('GIFT_SLUG_EXPIRED');
    if(code.usedDate) throw error('GIFT_SLUG_EXPIRED');
    code.usedDate = ++world.now;
    world.users.get(me).premium = true;
    return server.updates(me, [{_: 'updateUser', user_id: me}]);
  },

  'payments.getStarsTopupOptions'(params, {world}) {
    return paymentsWorld(world).topupOptions.map((option) => ({
      _: 'starsTopupOption',
      pFlags: {...(option.extended && {extended: true})},
      stars: option.stars,
      store_product: option.storeProduct,
      currency: option.currency,
      amount: option.amount
    }));
  },

  'payments.getStarsGiftOptions'(params, {world}) {
    return paymentsWorld(world).starsGiftOptions.map((option) => ({
      _: 'starsGiftOption',
      pFlags: {...(option.extended && {extended: true})},
      stars: option.stars,
      store_product: option.storeProduct,
      currency: option.currency,
      amount: option.amount
    }));
  },

  'payments.getStarsStatus'({pFlags, peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const ton = !!pFlags?.ton;
    const ledger = paymentsWorld(world).ledger(target);
    return {
      _: 'payments.starsStatus',
      pFlags: {},
      balance: ton ? tonAmount(ledger.tonBalance) : starsAmount(ledger.starsBalance),
      chats: [],
      users: []
    };
  },

  'payments.getStarsSubscriptions'({peer, offset, pFlags}, {world, me, error}) {
    const ledger = paymentsWorld(world).ledger(world.peerFromInput(me, peer, error));
    const subscriptions = ledger.subscriptions.filter((item) => !pFlags?.missing_balance || item.pFlags.missing_balance);
    const {slice, nextOffset} = paginate(subscriptions, offset, 2);
    return {
      _: 'payments.starsStatus',
      balance: starsAmount(ledger.starsBalance),
      subscriptions: slice,
      subscriptions_next_offset: nextOffset,
      ...world.peersIn(me, slice)
    };
  },

  'payments.changeStarsSubscription'({peer, subscription_id, canceled}, {world, me, error}) {
    const ledger = paymentsWorld(world).ledger(world.peerFromInput(me, peer, error));
    const item = ledger.subscriptions.find((sub) => sub.id === subscription_id);
    if(!item || item.pFlags.bot_canceled || item.until_date <= unixTime()) return false;
    item.pFlags.canceled = canceled;
    return true;
  },

  'payments.fulfillStarsSubscription'({peer, subscription_id}, {world, me, error}) {
    const ledger = paymentsWorld(world).ledger(world.peerFromInput(me, peer, error));
    const item = ledger.subscriptions.find((sub) => sub.id === subscription_id);
    if(!item?.pFlags.can_refulfill || item.until_date <= unixTime()) return false;
    delete item.pFlags.can_refulfill;
    return true;
  },

  'payments.getStarsTransactions'({pFlags, peer, offset = '', limit = 30}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const ton = !!pFlags?.ton;
    const inbound = !!pFlags?.inbound;
    const outbound = !!pFlags?.outbound;
    const ascending = !!pFlags?.ascending;
    const ledger = paymentsWorld(world).ledger(target);
    let items = ton ? ledger.tonTransactions : ledger.starsTransactions;
    if(inbound && !outbound) {
      items = items.filter((item) => BigInt(item.amount) > 0n);
    } else if(outbound && !inbound) {
      items = items.filter((item) => BigInt(item.amount) < 0n);
    }
    if(ascending) {
      items = items.slice().reverse();
    }
    const {slice, nextOffset} = paginate(items, offset, limit);
    const history = slice.map((item) => transactionView(item, ton));
    return {
      _: 'payments.starsStatus',
      pFlags: {},
      balance: ton ? tonAmount(ledger.tonBalance) : starsAmount(ledger.starsBalance),
      history,
      ...(nextOffset && {next_offset: nextOffset}),
      ...world.peersIn(me, history)
    };
  },

  'payments.getStarsTransactionsByID'({pFlags, peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const ton = !!pFlags?.ton;
    const ledger = paymentsWorld(world).ledger(target);
    const ids = new Set(id.map((item) => item.id));
    const items = (ton ? ledger.tonTransactions : ledger.starsTransactions).filter((tx) => ids.has(tx.id));
    const history = items.map((tx) => transactionView(tx, ton));
    return {
      _: 'payments.starsStatus',
      pFlags: {},
      balance: ton ? tonAmount(ledger.tonBalance) : starsAmount(ledger.starsBalance),
      history,
      ...world.peersIn(me, history)
    };
  },

  'payments.getStarsRevenueStats'({pFlags, peer}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    const ton = !!pFlags?.ton;
    const rev = pw.revenue(target);
    const bucket = ton ? rev.ton : rev.stars;
    return {
      _: 'payments.starsRevenueStats',
      pFlags: {},
      revenue_graph: statsGraph(),
      status: revenueStatusView(bucket, ton),
      usd_rate: bucket.usdRate
    };
  },

  'payments.getStarsRevenueWithdrawalUrl'({pFlags, peer, amount, password}, {world, me, session, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    const ton = !!pFlags?.ton;
    const bucket = ton ? pw.revenue(target).ton : pw.revenue(target).stars;
    if(amount !== undefined && BigInt(amount) > BigInt(bucket.availableBalance)) {
      throw error('BALANCE_TOO_LOW');
    }
    if(password && password._ !== 'inputCheckPasswordEmpty') {
      const user = world.users.get(me);
      checkPassword(session, user.password, password, error);
    }
    return {_: 'payments.starsRevenueWithdrawalUrl', url: 'https://fragment.com/withdraw/test'};
  },

  'payments.getStarsRevenueAdsAccountUrl'({peer}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    return {_: 'payments.starsRevenueAdsAccountUrl', url: 'https://ads.telegram.org/account/test'};
  },

  'payments.getConnectedStarRefBots'({peer}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    return connectedBotsResponse(world, me, pw.revenue(target));
  },

  'payments.getConnectedStarRefBot'({peer, bot}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    const botId = userIdOf({world, me, error}, bot);
    const found = pw.revenue(target).connectedBots.filter((item) => item.botId === botId && !item.revoked);
    return {
      _: 'payments.connectedStarRefBots',
      count: found.length,
      connected_bots: found.map(connectedBotView),
      users: found.map((item) => world.userView(me, item.botId))
    };
  },

  'payments.getSuggestedStarRefBots'({pFlags, peer, offset = '', limit = 50}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    const rev = pw.revenue(target);
    const connectedIds = new Set(rev.connectedBots.filter((b) => !b.revoked).map((b) => b.botId));
    let list = rev.suggestedBots.filter((item) => !connectedIds.has(item.botId));
    if(pFlags?.order_by_revenue) {
      list = list.slice().sort((a, b) => b.dailyRevenueStars - a.dailyRevenueStars);
    }
    const {slice, nextOffset} = paginate(list, offset, limit);
    return {
      _: 'payments.suggestedStarRefBots',
      pFlags: {},
      count: list.length,
      suggested_bots: slice.map((item) => ({
        _: 'starRefProgram',
        pFlags: {},
        bot_id: item.botId,
        commission_permille: item.commissionPermille,
        duration_months: item.durationMonths,
        daily_revenue_per_user: starsAmount(item.dailyRevenueStars)
      })),
      users: slice.map((item) => world.userView(me, item.botId)),
      ...(nextOffset && {next_offset: nextOffset})
    };
  },

  'payments.connectStarRefBot'({peer, bot}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    const botId = userIdOf({world, me, error}, bot);
    const botUser = world.users.get(botId);
    if(!botUser?.bot) {
      throw error('BOT_INVALID');
    }
    const rev = pw.revenue(target);
    const program = rev.suggestedBots.find((item) => item.botId === botId);
    const existing = rev.connectedBots.find((item) => item.botId === botId);
    if(existing) {
      existing.revoked = false;
    } else {
      pw.addConnectedAffiliate(target, botUser, {
        commissionPermille: program?.commissionPermille ?? 150,
        durationMonths: program?.durationMonths ?? 12,
        participants: 0,
        revenue: 0
      });
    }
    return connectedBotsResponse(world, me, rev);
  },

  'payments.editConnectedStarRefBot'({pFlags, peer, link}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    pw.ensureRevenueAccess(target, me, error);
    const rev = pw.revenue(target);
    const entry = rev.connectedBots.find((item) => item.url === link && !item.revoked);
    if(!entry) {
      throw error('STARREF_HASH_EXPIRED');
    }
    if(pFlags?.revoked) {
      entry.revoked = true;
    }
    return connectedBotsResponse(world, me, rev);
  },

  'payments.getStarGifts'(params, {world}) {
    const pw = paymentsWorld(world);
    return {
      _: 'payments.starGifts',
      hash: 1,
      gifts: pw.starGifts.map(starGiftView),
      chats: [],
      users: []
    };
  },

  'payments.checkCanSendGift'({gift_id}, {world, error}) {
    const gift = paymentsWorld(world).starGifts.find((item) => String(item.id) === String(gift_id));
    if(!gift) {
      throw error('STARGIFT_INVALID');
    }
    if(gift.soldOut || gift.availabilityRemains === 0) {
      return {
        _: 'payments.checkCanSendGiftResultFail',
        reason: {_: 'textWithEntities', text: 'Sold out', entities: []}
      };
    }
    return {_: 'payments.checkCanSendGiftResultOk'};
  },

  'payments.getPaymentForm'({invoice}, {world, me, error, session}) {
    if(invoice._ === 'inputInvoicePremiumAuthCode') {
      const payment = session.loginPayment;
      const {purpose} = invoice;
      if(!payment || payment.hash !== purpose.phone_code_hash || String(payment.amount) !== String(purpose.amount)) {
        throw error('INVOICE_INVALID');
      }
      payment.formId = paymentsWorld(world).nextId++;
      return {
        _: 'payments.paymentForm', pFlags: {}, form_id: payment.formId,
        bot_id: payment.botId, provider_id: payment.botId, url: 'about:blank',
        title: 'SMS fee', description: 'Weekly subscription', users: [world.userView(payment.userId, payment.botId)],
        invoice: {_: 'invoice', pFlags: {}, currency: purpose.currency,
          prices: [{_: 'labeledPrice', label: 'Subscription', amount: payment.amount}]}
      };
    }
    const pw = paymentsWorld(world);
    const formId = pw.nextId++;
    const ledger = pw.ledger(me);

    if(invoice._ === 'inputInvoiceMessage' || invoice._ === 'inputInvoiceSlug') {
      const checkout = checkoutInvoice(invoice, world, me, error);
      const {pm, inv} = checkout;
      if(pm) {
        pw.forms.set(String(formId), {kind: 'paidMedia', ...checkout});
        return {
          _: 'payments.paymentFormStars',
          pFlags: {},
          form_id: formId,
          bot_id: pm.senderId,
          title: 'Paid Media',
          description: '',
          invoice: {
            _: 'invoice',
            pFlags: {},
            currency: 'XTR',
            prices: [{_: 'labeledPrice', label: 'Paid Media', amount: pm.stars}]
          },
          users: [world.userView(me, pm.senderId)]
        };
      }
      if(!inv) throw error('MESSAGE_ID_INVALID');
      pw.forms.set(String(formId), {kind: 'invoice', ...checkout});
      return {
        _: 'payments.paymentForm',
        pFlags: {can_save_credentials: true},
        form_id: formId,
        bot_id: inv.botId,
        title: inv.title,
        description: inv.description,
        invoice: inv.invoice,
        provider_id: inv.providerId,
        ...(inv.nativeProvider && {
          native_provider: inv.nativeProvider,
          native_params: {_: 'dataJSON', data: '{}'}
        }),
        url: inv.url,
        ...(ledger.savedInfo && {saved_info: ledger.savedInfo}),
        ...(ledger.savedCredentials.length && {saved_credentials: ledger.savedCredentials}),
        users: [world.userView(me, inv.botId)]
      };
    }

    if(invoice._ === 'inputInvoiceStars') {
      const {purpose} = invoice;
      if(purpose?._ === 'inputStorePaymentStarsGiveaway') {
        const boostPeer = world.peerFromInput(me, purpose.boost_peer, error);
        pw.forms.set(String(formId), {kind: 'giveaway', starsGiveaway: true, boostPeer, purpose});
        return {
          _: 'payments.paymentForm',
          pFlags: {},
          form_id: formId,
          bot_id: me,
          title: 'Stars Giveaway',
          description: `${purpose.stars} Stars`,
          invoice: {
            _: 'invoice',
            pFlags: {test: true},
            currency: purpose.currency,
            prices: [{_: 'labeledPrice', label: `${purpose.stars} Stars Giveaway`, amount: Number(purpose.amount)}]
          },
          provider_id: me,
          url: 'about:blank',
          users: [world.userView(me, me)]
        };
      }
      pw.forms.set(String(formId), {kind: 'starsTopup', purpose});
      return {
        _: 'payments.paymentForm',
        pFlags: {},
        form_id: formId,
        bot_id: me,
        title: 'Telegram Stars',
        description: `${purpose.stars} Stars`,
        invoice: {
          _: 'invoice',
          pFlags: {test: true},
          currency: purpose.currency,
          prices: [{_: 'labeledPrice', label: `${purpose.stars} Stars`, amount: Number(purpose.amount)}]
        },
        provider_id: me,
        url: 'about:blank',
        users: [world.userView(me, me)]
      };
    }

    if(invoice._ === 'inputInvoicePremiumGiftCode') {
      const {purpose, option} = invoice;
      const boostPeer = purpose.boost_peer ? world.peerFromInput(me, purpose.boost_peer, error) : undefined;
      pw.forms.set(String(formId), {kind: 'giveaway', starsGiveaway: false, boostPeer, purpose, option});
      return {
        _: 'payments.paymentForm',
        pFlags: {},
        form_id: formId,
        bot_id: me,
        title: 'Premium Giveaway',
        description: `${option.months} months`,
        invoice: {
          _: 'invoice',
          pFlags: {test: true},
          currency: option.currency,
          prices: [{_: 'labeledPrice', label: `${option.months} months Premium`, amount: Number(option.amount)}]
        },
        provider_id: me,
        url: 'about:blank',
        users: [world.userView(me, me)]
      };
    }

    if(invoice._ === 'inputInvoiceStarGift') {
      const recipient = world.peerFromInput(me, invoice.peer, error);
      const gift = pw.starGifts.find((item) => String(item.id) === String(invoice.gift_id));
      if(!gift) throw error('STARGIFT_NOT_FOUND');
      const stars = starGiftOptionsSum(pw, invoice);
      pw.forms.set(String(formId), {kind: 'starGift', gift, recipient, invoice});
      return {
        _: 'payments.paymentFormStarGift',
        form_id: formId,
        invoice: {
          _: 'invoice',
          pFlags: {},
          currency: 'XTR',
          prices: [{_: 'labeledPrice', label: gift.title || 'Star Gift', amount: stars}]
        }
      };
    }

    if(invoice._ === 'inputInvoicePremiumGiftStars') {
      const recipientId = userIdOf({world, me, error}, invoice.user_id);
      const option = pw.premiumGiftCodeOptions.find((item) => item.months === invoice.months && item.currency === 'XTR');
      if(!option) throw error('INVOICE_INVALID');
      pw.forms.set(String(formId), {kind: 'premiumGiftStars', option, recipientId, invoice});
      return {
        _: 'payments.paymentFormStarGift',
        form_id: formId,
        invoice: {
          _: 'invoice',
          pFlags: {},
          currency: 'XTR',
          prices: [{_: 'labeledPrice', label: `${option.months} months Premium`, amount: option.amount}]
        }
      };
    }

    const giftForm = getGiftPaymentForm(invoice, pw, {world, me, formId, error});
    if(giftForm) return giftForm;

    throw error('INVOICE_INVALID');
  },

  'payments.validateRequestedInfo'({pFlags, invoice, info}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const {inv} = checkoutInvoice(invoice, world, me, error);
    if(!inv) throw error('MESSAGE_ID_INVALID');
    if(pFlags?.save) {
      pw.ledger(me).savedInfo = info;
    }
    return {
      _: 'payments.validatedRequestedInfo',
      pFlags: {},
      id: `req_${pw.nextId++}`,
      ...(inv.shippingOptions.length && {shipping_options: inv.shippingOptions})
    };
  },

  'payments.sendPaymentForm'({invoice, form_id, shipping_option_id, credentials, tip_amount}, {world, me, server, session, error}) {
    if(invoice._ === 'inputInvoicePremiumAuthCode') {
      const payment = session.loginPayment;
      if(!payment || String(form_id) !== String(payment.formId) || payment.hash !== invoice.purpose.phone_code_hash) {
        throw error('FORM_EXPIRED');
      }
      payment.paid = true;
      return {_: 'payments.paymentResult', updates: server.updates(me, [])};
    }
    const pw = paymentsWorld(world);
    const form = pw.forms.get(String(form_id));
    if(!form) throw error('FORM_EXPIRED');

    if(form.kind === 'invoice' && checkoutInvoice(invoice, world, me, error).inv !== form.inv) {
      throw error('FORM_EXPIRED');
    }
    if(credentials._ === 'inputPaymentCredentialsSaved') {
      const valid = session.tmpPasswords?.some((item) => {
        return item.validUntil > unixTime() && Buffer.from(item.bytes).equals(Buffer.from(credentials.tmp_password));
      });
      if(!valid) {
        throw error('TMP_PASSWORD_INVALID');
      }
    }

    pw.forms.delete(String(form_id));

    if(form.kind === 'starsTopup') {
      const {purpose} = form;
      const targetUserId = purpose._ === 'inputStorePaymentStarsGift' ? userIdOf({world, me, error}, purpose.user_id) : me;
      pw.creditStars(targetUserId, purpose.stars, {
        title: 'Stars Top Up',
        peer: {_: 'starsTransactionPeerAppStore'},
        notify: false
      });
      const ledger = pw.ledger(targetUserId);
      return {
        _: 'payments.paymentResult',
        updates: server.updates(me, [{_: 'updateStarsBalance', balance: starsAmount(ledger.starsBalance)}])
      };
    }

    if(form.kind === 'giveaway') {
      const {purpose, boostPeer, option, starsGiveaway} = form;
      if(boostPeer && boostPeer._ === 'peerChannel') {
        const channels = [boostPeer.channel_id, ...(purpose.additional_peers || []).map((p) => world.peerFromInput(me, p, error).channel_id)];
        const quantity = starsGiveaway ? Number(purpose.users) : Number(option?.users || purpose.users?.length || 1);
        const sent = pw.addGiveawayMessage(me, boostPeer, {
          channels,
          quantity,
          months: starsGiveaway ? undefined : option?.months,
          stars: starsGiveaway ? purpose.stars : undefined,
          onlyNewSubscribers: !!purpose.pFlags?.only_new_subscribers,
          winnersAreVisible: !!purpose.pFlags?.winners_are_visible,
          countries: purpose.countries_iso2 || [],
          prizeDescription: purpose.prize_description,
          untilDate: purpose.until_date
        });
        const state = pw.channelBoosts(boostPeer);
        state.boosts += quantity * 4;
        if(state.nextLevelBoosts !== undefined && state.boosts >= state.nextLevelBoosts) {
          state.level += 1;
          state.currentLevelBoosts = state.nextLevelBoosts;
          state.nextLevelBoosts += 4;
        }
        return {
          _: 'payments.paymentResult',
          updates: server.updates(me, [{_: 'updateNewChannelMessage', message: sent.message, pts: sent.pts, pts_count: 1}])
        };
      }
      return {_: 'payments.paymentResult', updates: server.updates(me, [])};
    }

    const {inv, peer, msgId, uid, slug} = form;
    const baseAmount = inv.invoice.prices.reduce((sum, p) => sum + Number(p.amount), 0);
    const shipping = shipping_option_id ? inv.shippingOptions.find((opt) => opt.id === shipping_option_id) : undefined;
    const shippingAmount = shipping ? shipping.prices.reduce((sum, p) => sum + Number(p.amount), 0) : 0;
    const tipAmount = Number(tip_amount || 0);
    const totalAmount = baseAmount + shippingAmount + tipAmount;

    const origMsg = msgId ? world.message(me, peer, msgId) : undefined;
    const account = world.account(me);
    const editPts = origMsg ? ++account.pts : undefined;
    const receiptSent = world.send(me, peer, {
      ...(msgId && {replyTo: msgId}),
      action: {
        _: 'messageActionPaymentSent',
        pFlags: {...(inv.invoice.pFlags?.recurring && {recurring_init: true})},
        currency: inv.invoice.currency,
        total_amount: totalAmount,
        ...(slug && {invoice_slug: slug})
      }
    });
    if(origMsg?.media) {
      origMsg.media = {...origMsg.media, receipt_msg_id: receiptSent.message.id};
    }

    const credTitle = credentials._ === 'inputPaymentCredentialsSaved' ?
      (pw.ledger(me).savedCredentials.find((c) => c.id === credentials.id)?.title || 'Saved Card') :
      (JSON.parse(credentials.data?.data || '{}').title || 'Visa *4242');

    if(credentials._ === 'inputPaymentCredentials' && credentials.pFlags?.save) {
      pw.ledger(me).savedCredentials.push({_: 'paymentSavedCredentialsCard', id: `card_${pw.nextId++}`, title: credTitle});
    }

    const receipt = {
      _: 'payments.paymentReceipt',
      pFlags: {},
      date: world.now,
      bot_id: inv.botId,
      provider_id: inv.providerId,
      title: inv.title,
      description: inv.description,
      invoice: inv.invoice,
      ...(pw.ledger(me).savedInfo && {info: pw.ledger(me).savedInfo}),
      ...(shipping && {shipping}),
      ...(tipAmount && {tip_amount: tipAmount}),
      currency: inv.invoice.currency,
      total_amount: totalAmount,
      credentials_title: credTitle,
      users: [world.userView(me, inv.botId)]
    };
    pw.receipts.set(receiptSent.message.uid, receipt);
    if(uid) pw.receipts.set(uid, receipt);

    const updates = [
      ...(origMsg ? [{_: 'updateEditMessage', message: origMsg, pts: editPts, pts_count: 1}] : []),
      {_: 'updateNewMessage', message: receiptSent.message, pts: receiptSent.pts, pts_count: 1}
    ];
    return {
      _: 'payments.paymentResult',
      updates: server.updates(me, updates)
    };
  },

  'payments.sendStarsForm'({form_id, invoice}, {world, me, server, error}) {
    const pw = paymentsWorld(world);
    const form = pw.forms.get(String(form_id));
    if(!form) throw error('FORM_EXPIRED');
    pw.forms.delete(String(form_id));

    if(form.kind === 'paidMedia') {
      const {pm, peer, msgId, uid} = form;
      const tx = pw.debitStars(me, pm.stars, {
        title: 'Paid Media',
        peer: {_: 'starsTransactionPeer', peer},
        msgId,
        notify: false
      }, error);

      const ledger = pw.ledger(me);
      const isChannel = world.isChannel(peer);
      const unlockedExtended = [{_: 'messageExtendedMedia', media: pm.unlockedMedia}];
      const targetMsg = world.message(me, peer, msgId);
      if(targetMsg?.media) {
        targetMsg.media = {...targetMsg.media, extended_media: unlockedExtended};
      }
      let editPts;
      if(isChannel) {
        editPts = ++world.chats.get(peer.channel_id).pts;
      } else {
        editPts = ++world.account(me).pts;
      }
      const receiptMsg = world.send(me, peer, {
        replyTo: msgId,
        action: {
          _: 'messageActionPaymentSent',
          pFlags: {},
          currency: 'XTR',
          total_amount: pm.stars
        }
      });
      const starsReceipt = {
        _: 'payments.paymentReceiptStars',
        pFlags: {},
        date: world.now,
        bot_id: pm.senderId,
        title: 'Paid Media',
        description: '',
        invoice: {
          _: 'invoice',
          pFlags: {},
          currency: 'XTR',
          prices: [{_: 'labeledPrice', label: 'Paid Media', amount: pm.stars}]
        },
        currency: 'XTR',
        total_amount: pm.stars,
        transaction_id: tx.id,
        users: [world.userView(me, pm.senderId)]
      };
      pw.receipts.set(uid, starsReceipt);
      pw.receipts.set(receiptMsg.message.uid, starsReceipt);

      const updates = [{_: 'updateStarsBalance', balance: starsAmount(ledger.starsBalance)}];
      if(isChannel) {
        updates.push({_: 'updateEditChannelMessage', message: targetMsg, pts: editPts, pts_count: 1});
        updates.push({_: 'updateNewChannelMessage', message: receiptMsg.message, pts: receiptMsg.pts, pts_count: 1});
      } else {
        updates.push({_: 'updateEditMessage', message: targetMsg, pts: editPts, pts_count: 1});
        updates.push({_: 'updateNewMessage', message: receiptMsg.message, pts: receiptMsg.pts, pts_count: 1});
      }
      return {_: 'payments.paymentResult', updates: server.updates(me, updates)};
    }

    if(form.kind === 'starGift') {
      const {gift, recipient, invoice: reqInvoice} = form;
      if(recipient._ === 'peerUser') {
        const targetUser = world.users.get(recipient.user_id);
        const disallowed = targetUser?.disallowedGifts;
        if(disallowed && ((gift.limited && disallowed.disallow_limited_stargifts) || (!gift.limited && disallowed.disallow_unlimited_stargifts))) {
          throw error('USER_DISALLOWED_STARGIFTS');
        }
      }
      if(gift.soldOut || gift.availabilityRemains === 0) {
        throw error('STARGIFT_USAGE_LIMITED');
      }
      const stars = starGiftOptionsSum(pw, reqInvoice);
      pw.debitStars(me, stars, {
        title: gift.title || 'Star Gift',
        peer: {_: 'starsTransactionPeer', peer: recipient},
        gift: true,
        notify: false
      }, error);
      if(gift.limited && gift.availabilityRemains > 0) {
        gift.availabilityRemains -= 1;
        if(gift.availabilityRemains === 0) gift.soldOut = true;
      }
      const messageText = reqInvoice.message;
      const sent = world.send(me, recipient, {
        action: {
          _: 'messageActionStarGift',
          pFlags: {
            ...(reqInvoice.pFlags?.hide_name && {name_hidden: true}),
            ...(reqInvoice.pFlags?.include_upgrade && {can_upgrade: true, prepaid_upgrade: true}),
            saved: true
          },
          gift: starGiftView(gift),
          ...(messageText && {message: messageText}),
          convert_stars: gift.convertStars,
          ...(reqInvoice.pFlags?.include_upgrade && {upgrade_stars: gift.upgradeStars}),
          from_id: peerUser(me),
          peer: recipient,
          saved_id: pw.nextId++
        }
      });
      const ledger = pw.ledger(me);
      const updateType = world.isChannel(recipient) ? 'updateNewChannelMessage' : 'updateNewMessage';
      return {
        _: 'payments.paymentResult',
        updates: server.updates(me, [
          {_: 'updateStarsBalance', balance: starsAmount(ledger.starsBalance)},
          {_: updateType, message: sent.message, pts: sent.pts, pts_count: 1}
        ])
      };
    }

    if(form.kind === 'premiumGiftStars') {
      const {option, recipientId, invoice: reqInvoice} = form;
      const recipientUser = world.users.get(recipientId);
      if(recipientUser?.disallowedGifts?.disallow_premium_gifts) {
        throw error('USER_DISALLOWED_STARGIFTS');
      }
      pw.debitStars(me, option.amount, {
        title: 'Gift Premium',
        peer: {_: 'starsTransactionPeer', peer: peerUser(recipientId)},
        gift: true,
        notify: false
      }, error);
      const sent = world.send(me, peerUser(recipientId), {
        action: {
          _: 'messageActionGiftPremium',
          pFlags: {},
          currency: 'XTR',
          amount: option.amount,
          days: option.months * 30,
          ...(reqInvoice.message && {message: reqInvoice.message})
        }
      });
      const ledger = pw.ledger(me);
      return {
        _: 'payments.paymentResult',
        updates: server.updates(me, [
          {_: 'updateStarsBalance', balance: starsAmount(ledger.starsBalance)},
          {_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1}
        ])
      };
    }

    const giftResult = payGiftForm(form, pw, {world, me, server, error});
    if(giftResult) return giftResult;

    throw error('FORM_UNSUPPORTED');
  },

  'payments.getPaymentReceipt'({peer, msg_id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const msg = world.message(me, target, msg_id);
    const receipt = msg && paymentsWorld(world).receipts.get(msg.uid);
    if(!receipt) {
      throw error('MESSAGE_ID_INVALID');
    }
    return receipt;
  },

  'payments.getBankCardData'({number}, {world, me}) {
    return paymentsWorld(world).ledger(me).issuers.get(number.slice(0, 6));
  },

  'payments.getSavedInfo'(params, {world, me}) {
    const ledger = paymentsWorld(world).ledger(me);
    return {
      _: 'payments.savedInfo',
      pFlags: {...(ledger.savedCredentials.length && {has_saved_credentials: true})},
      ...(ledger.savedInfo && {saved_info: ledger.savedInfo})
    };
  },

  'payments.clearSavedInfo'({pFlags}, {world, me}) {
    const ledger = paymentsWorld(world).ledger(me);
    if(pFlags?.info) ledger.savedInfo = undefined;
    if(pFlags?.credentials) ledger.savedCredentials = [];
    return true;
  }
};
