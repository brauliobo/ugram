import {peerUser} from '../world/entities';
import {giftsWorld, resolveOwnerEntity, savedInputMatches} from '../world/gifts';
import {paymentsWorld, starsAmount, tonAmount} from '../world/payments';
import {checkPassword} from '../world/srp';

function paginate(items, offset, limit) {
  const start = offset ? Number(offset) : 0;
  const slice = items.slice(start, start + limit);
  const nextOffset = start + slice.length < items.length ? String(start + slice.length) : undefined;
  return {slice, nextOffset};
}

function updateTypeFor(world, peer) {
  return world.isChannel(peer) ? 'updateNewChannelMessage' : 'updateNewMessage';
}

export function getGiftPaymentForm(invoice, pw, {world, me, formId, error}) {
  const gw = giftsWorld(world);

  if(invoice._ === 'inputInvoiceStarGiftUpgrade') {
    const {ownerPeer, saved} = gw.findByInput(me, invoice.stargift, error);
    if(saved.gift._ === 'starGiftUnique') {
      throw error('STARGIFT_ALREADY_UPGRADED');
    }
    const stars = Number(saved.upgrade_stars ?? saved.gift.upgrade_stars ?? 25);
    pw.forms.set(String(formId), {
      kind: 'starGiftUpgrade',
      ownerPeer,
      input: invoice.stargift,
      keepDetails: !!invoice.pFlags?.keep_original_details,
      stars
    });
    return {
      _: 'payments.paymentFormStarGift',
      form_id: formId,
      invoice: {_: 'invoice', pFlags: {}, currency: 'XTR', prices: [{_: 'labeledPrice', label: 'Upgrade Gift', amount: stars}]}
    };
  }

  if(invoice._ === 'inputInvoiceStarGiftTransfer') {
    const {ownerPeer, saved} = gw.findByInput(me, invoice.stargift, error);
    if(saved.can_transfer_at && saved.can_transfer_at > world.now) {
      throw error(`STARGIFT_TRANSFER_TOO_EARLY_${saved.can_transfer_at - world.now}`);
    }
    const toPeer = world.peerFromInput(me, invoice.to_id, error);
    const stars = Number(saved.transfer_stars ?? 0);
    pw.forms.set(String(formId), {
      kind: 'starGiftTransfer',
      ownerPeer,
      toPeer,
      input: invoice.stargift,
      stars
    });
    return {
      _: 'payments.paymentFormStarGift',
      form_id: formId,
      invoice: {_: 'invoice', pFlags: {}, currency: 'XTR', prices: [{_: 'labeledPrice', label: 'Transfer Gift', amount: stars}]}
    };
  }

  if(invoice._ === 'inputInvoiceStarGiftResale') {
    const saved = gw.uniqueGiftsBySlug.get(invoice.slug);
    if(!saved) throw error('STARGIFT_NOT_FOUND');
    const toPeer = world.peerFromInput(me, invoice.to_id, error);
    const ton = !!invoice.pFlags?.ton;
    const priceObj = saved.gift.resell_amount?.find((a) => ton ? a._ === 'starsTonAmount' : a._ === 'starsAmount');
    if(!priceObj) throw error('STARGIFT_NOT_FOUND');
    const {amount} = priceObj;
    pw.forms.set(String(formId), {kind: 'starGiftResale', saved, toPeer, amount, ton});
    return {
      _: 'payments.paymentFormStarGift',
      form_id: formId,
      invoice: {
        _: 'invoice',
        pFlags: {},
        currency: ton ? 'TON' : 'XTR',
        prices: [{_: 'labeledPrice', label: saved.gift.title, amount}]
      }
    };
  }

  if(invoice._ === 'inputInvoiceStarGiftAuctionBid') {
    const auction = gw.auctions.get(String(invoice.gift_id));
    if(!auction) throw error('STARGIFT_NOT_FOUND');
    const stars = Number(invoice.bid_amount);
    pw.forms.set(String(formId), {kind: 'starGiftAuctionBid', auction, stars});
    return {
      _: 'payments.paymentFormStarGift',
      form_id: formId,
      invoice: {_: 'invoice', pFlags: {}, currency: 'XTR', prices: [{_: 'labeledPrice', label: 'Auction Bid', amount: stars}]}
    };
  }

  return undefined;
}

function chargeGift(pw, me, price, title, error) {
  const ledger = pw.ledger(me);
  if(price._ === 'starsTonAmount') {
    if(ledger.tonBalance < BigInt(price.amount)) throw error('BALANCE_TOO_LOW');
    pw.creditTon(me, -BigInt(price.amount), {title, notify: false});
    return tonAmount(ledger.tonBalance);
  }
  pw.debitStars(me, Number(price.amount), {title, gift: true, notify: false}, error);
  return starsAmount(ledger.starsBalance);
}

export function payGiftForm(form, pw, {world, me, server, error}) {
  const gw = giftsWorld(world);

  if(form.kind === 'starGiftUpgrade') {
    pw.debitStars(me, form.stars, {title: 'Upgrade Gift', gift: true, notify: false}, error);
    const {ownerPeer, saved} = gw.findByInput(me, form.input, error);
    gw.upgradeGift(ownerPeer, saved, form.keepDetails);
    const action = {
      _: 'messageActionStarGiftUnique',
      pFlags: {upgrade: true, saved: true},
      gift: saved.gift,
      from_id: saved.from_id,
      ...(saved.saved_id !== undefined && {peer: ownerPeer, saved_id: saved.saved_id})
    };
    const sent = world.send(me, ownerPeer, {action});
    const ledger = pw.ledger(me);
    return {
      _: 'payments.paymentResult',
      updates: server.updates(me, [
        {_: 'updateStarsBalance', balance: starsAmount(ledger.starsBalance)},
        {_: updateTypeFor(world, ownerPeer), message: sent.message, pts: sent.pts, pts_count: 1}
      ])
    };
  }

  if(form.kind === 'starGiftTransfer') {
    pw.debitStars(me, form.stars, {title: 'Transfer Gift', gift: true, notify: false}, error);
    const {ownerPeer, saved} = gw.findByInput(me, form.input, error);
    const {sent} = gw.transferGift(ownerPeer, saved, form.toPeer, me);
    const ledger = pw.ledger(me);
    return {
      _: 'payments.paymentResult',
      updates: server.updates(me, [
        {_: 'updateStarsBalance', balance: starsAmount(ledger.starsBalance)},
        {_: updateTypeFor(world, sent.message.peer), message: sent.message, pts: sent.pts, pts_count: 1}
      ])
    };
  }

  if(form.kind === 'starGiftResale') {
    const price = form.saved.gift.resell_amount?.find((item) => item._ === (form.ton ? 'starsTonAmount' : 'starsAmount'));
    if(!price || BigInt(price.amount) !== BigInt(form.amount)) throw error('FORM_EXPIRED');
    const balance = chargeGift(pw, me, price, 'Resale Gift', error);
    const fromPeer = form.saved.gift.owner_id;
    delete form.saved.gift.resell_amount;
    delete form.saved.gift.pFlags.resale_ton_only;
    const {sent} = gw.transferGift(fromPeer, form.saved, form.toPeer, me);
    return {
      _: 'payments.paymentResult',
      updates: server.updates(me, [
        {_: 'updateStarsBalance', balance},
        {_: updateTypeFor(world, sent.message.peer), message: sent.message, pts: sent.pts, pts_count: 1}
      ])
    };
  }

  if(form.kind === 'starGiftAuctionBid') {
    pw.debitStars(me, form.stars, {title: 'Auction Bid', gift: true, notify: false}, error);
    const {auction} = form;
    auction.version += 1;
    auction.userBidAmount = form.stars;
    auction.minBidAmount = Math.max(auction.minBidAmount, form.stars + 10);
    const ledger = pw.ledger(me);
    return {
      _: 'payments.paymentResult',
      updates: server.updates(me, [
        {_: 'updateStarsBalance', balance: starsAmount(ledger.starsBalance)},
        {
          _: 'updateStarGiftAuctionState',
          gift_id: auction.gift.id,
          state: {
            _: 'starGiftAuctionState',
            version: auction.version,
            start_date: auction.startDate,
            end_date: auction.endDate,
            min_bid_amount: auction.minBidAmount,
            bid_levels: [{_: 'auctionBidLevel', pos: 1, amount: form.stars, date: world.now}],
            top_bidders: [me],
            next_round_at: auction.nextRoundAt,
            last_gift_num: 1,
            gifts_left: auction.giftsLeft,
            current_round: 1,
            total_rounds: 5,
            rounds: [{_: 'starGiftAuctionRound', num: 1, duration: 1200}]
          }
        }
      ])
    };
  }

  return undefined;
}

function auctionView(state, world, me) {
  return {
    state: {
      _: 'starGiftAuctionState',
      version: state.version,
      start_date: state.startDate,
      end_date: state.endDate,
      min_bid_amount: state.minBidAmount,
      bid_levels: [],
      top_bidders: [],
      next_round_at: state.nextRoundAt,
      last_gift_num: 1,
      gifts_left: state.giftsLeft,
      current_round: 1,
      total_rounds: 5,
      rounds: [{_: 'starGiftAuctionRound', num: 1, duration: 1200}]
    },
    user_state: {
      _: 'starGiftAuctionUserState',
      pFlags: {},
      ...(state.userBidAmount !== undefined && {bid_amount: state.userBidAmount, bid_date: world.now, min_bid_amount: state.minBidAmount, bid_peer: peerUser(me)}),
      acquired_count: state.winnings.length
    }
  };
}

export default {
  'payments.getStarGiftActiveAuctions'(_, {world, me}) {
    const states = [...new Set(giftsWorld(world).auctions.values())].filter((state) => state.endDate > world.now);
    const auctions = states.map((state) => ({
      _: 'starGiftActiveAuctionState', gift: state.gift, ...auctionView(state, world, me)
    }));
    return {_: 'payments.starGiftActiveAuctions', auctions, ...world.peersIn(me, auctions)};
  },

  'payments.getStarGiftAuctionAcquiredGifts'({gift_id}, {world, me}) {
    const {winnings} = giftsWorld(world).auctions.get(String(gift_id));
    return {_: 'payments.starGiftAuctionAcquiredGifts', gifts: winnings, ...world.peersIn(me, winnings)};
  },

  'payments.getStarGiftUpgradeAttributes'({gift_id}, {world}) {
    const gw = giftsWorld(world);
    const gift = gw.auctions.get(String(gift_id))?.gift ?? paymentsWorld(world).starGifts.find((it) => String(it.id) === String(gift_id));
    return {_: 'payments.starGiftUpgradeAttributes', attributes: gw.makeAttributes({modelName: gift.title})};
  },

  'payments.getSavedStarGifts'({pFlags = {}, peer, collection_id, offset = '', limit = 50}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const gw = giftsWorld(world);
    let list = gw.giftsOf(target).slice();
    if(pFlags.exclude_unsaved) list = list.filter((g) => !g.pFlags?.unsaved);
    if(pFlags.exclude_saved) list = list.filter((g) => g.pFlags?.unsaved);
    if(pFlags.exclude_unique) list = list.filter((g) => g.gift._ !== 'starGiftUnique');
    if(pFlags.exclude_unlimited) list = list.filter((g) => g.gift._ !== 'starGift' || g.gift.pFlags?.limited);
    if(pFlags.exclude_limited) list = list.filter((g) => g.gift._ !== 'starGift' || !g.gift.pFlags?.limited);
    if(collection_id !== undefined) {
      list = list.filter((g) => g.collection_id?.includes(collection_id));
    }
    list.sort((a, b) => {
      const pa = !!a.pFlags?.pinned_to_top;
      const pb = !!b.pFlags?.pinned_to_top;
      if(pa !== pb) return pa ? -1 : 1;
      if(pFlags.sort_by_value) return Number(b.gift.stars ?? b.gift.value_amount ?? 0) - Number(a.gift.stars ?? a.gift.value_amount ?? 0);
      return (b.date || 0) - (a.date || 0);
    });
    const {slice, nextOffset} = paginate(list, offset, limit);
    return {
      _: 'payments.savedStarGifts',
      pFlags: {},
      count: list.length,
      chat_notifications_enabled: resolveOwnerEntity(world, target).giftNotificationsEnabled,
      gifts: slice,
      ...(nextOffset && {next_offset: nextOffset}),
      ...world.peersIn(me, target, slice)
    };
  },

  'payments.getSavedStarGift'({stargift}, {world, me, error}) {
    const gw = giftsWorld(world);
    const found = stargift.map((input) => gw.findByInput(me, input, error).saved);
    return {_: 'payments.savedStarGifts', pFlags: {}, count: found.length, gifts: found, ...world.peersIn(me, found)};
  },

  'payments.saveStarGift'({pFlags, stargift}, {world, me, error}) {
    const {saved} = giftsWorld(world).findByInput(me, stargift, error);
    saved.pFlags = {...saved.pFlags};
    if(pFlags?.unsave) saved.pFlags.unsaved = true;
    else delete saved.pFlags.unsaved;
    return true;
  },

  'payments.convertStarGift'({stargift}, {world, me, error}) {
    const {list, saved} = giftsWorld(world).findByInput(me, stargift, error);
    const idx = list.indexOf(saved);
    if(idx !== -1) list.splice(idx, 1);
    const stars = Number(saved.convert_stars ?? saved.gift.convert_stars ?? 0);
    if(stars > 0) paymentsWorld(world).creditStars(me, stars, {title: 'Converted Star Gift'});
    return true;
  },

  'payments.getStarGiftUpgradePreview'({gift_id}, {world, error}) {
    const pw = paymentsWorld(world);
    const gift = pw.starGifts.find((g) => String(g.id) === String(gift_id)) || giftsWorld(world).giftsOf(peerUser(100001)).find((s) => String(s.gift.id) === String(gift_id))?.gift;
    const stars = Number(gift?.upgradeStars ?? gift?.upgrade_stars ?? 25);
    return {
      _: 'payments.starGiftUpgradePreview',
      sample_attributes: giftsWorld(world).makeAttributes({modelName: gift?.title || 'Preview'}),
      prices: [{_: 'starGiftUpgradePrice', date: world.now - 3600, upgrade_stars: stars}],
      next_prices: [{_: 'starGiftUpgradePrice', date: world.now + 3600, upgrade_stars: stars}]
    };
  },

  'payments.upgradeStarGift'({pFlags, stargift}, {world, me, server, error}) {
    const {ownerPeer, saved} = giftsWorld(world).findByInput(me, stargift, error);
    if(saved.gift._ === 'starGiftUnique') throw error('STARGIFT_ALREADY_UPGRADED');
    giftsWorld(world).upgradeGift(ownerPeer, saved, !!pFlags?.keep_original_details);
    const sent = world.send(me, ownerPeer, {
      action: {
        _: 'messageActionStarGiftUnique',
        pFlags: {upgrade: true, saved: true},
        gift: saved.gift,
        from_id: saved.from_id,
        ...(saved.saved_id !== undefined && {peer: ownerPeer, saved_id: saved.saved_id})
      }
    });
    return server.updates(me, [{_: updateTypeFor(world, ownerPeer), message: sent.message, pts: sent.pts, pts_count: 1}]);
  },

  'payments.transferStarGift'({stargift, to_id}, {world, me, server, error}) {
    const {ownerPeer, saved} = giftsWorld(world).findByInput(me, stargift, error);
    if(saved.can_transfer_at && saved.can_transfer_at > world.now) {
      throw error(`STARGIFT_TRANSFER_TOO_EARLY_${saved.can_transfer_at - world.now}`);
    }
    const toPeer = world.peerFromInput(me, to_id, error);
    const {sent} = giftsWorld(world).transferGift(ownerPeer, saved, toPeer, me);
    return server.updates(me, [{_: updateTypeFor(world, sent.message.peer), message: sent.message, pts: sent.pts, pts_count: 1}]);
  },

  'payments.getUniqueStarGift'({slug}, {world, me, error}) {
    const saved = giftsWorld(world).uniqueGiftsBySlug.get(slug);
    if(!saved) throw error('STARGIFT_NOT_FOUND');
    return {_: 'payments.uniqueStarGift', gift: saved.gift, ...world.peersIn(me, saved.gift)};
  },

  'payments.getUniqueStarGiftValueInfo'({slug}, {world, error}) {
    const info = giftsWorld(world).valueInfoBySlug.get(slug);
    if(!info) throw error('STARGIFT_SLUG_INVALID');
    return info;
  },

  'payments.getResaleStarGifts'({pFlags = {}, gift_id, attributes, offset, limit}, {world, me}) {
    const gw = giftsWorld(world);
    let gifts = Array.from(gw.uniqueGiftsBySlug.values(), (saved) => saved.gift)
      .filter((gift) => gift.resell_amount && String(gift.gift_id) === String(gift_id));
    const choices = new Map();
    for(const gift of gifts) {
      for(const attr of gift.attributes) {
        if(attr._ === 'starGiftAttributeOriginalDetails') continue;
        choices.set(attr.document?.id ?? attr.backdrop_id, attr);
      }
    }
    for(const filter of attributes) {
      gifts = gifts.filter((gift) => gift.attributes.some((attr) => filter.backdrop_id !== undefined ?
        attr.backdrop_id === filter.backdrop_id : attr.document?.id === filter.document_id));
    }
    if(pFlags.sort_by_price) gifts = gifts.slice().sort((a, b) => Number(a.resell_amount?.[0]?.amount ?? 0) - Number(b.resell_amount?.[0]?.amount ?? 0));
    else if(pFlags.sort_by_num) gifts = gifts.slice().sort((a, b) => a.num - b.num);
    const {slice, nextOffset} = paginate(gifts, offset, limit);
    return {
      _: 'payments.resaleStarGifts',
      pFlags: {},
      count: gifts.length,
      gifts: slice,
      next_offset: nextOffset,
      attributes: [...choices.values()],
      attributes_hash: 1,
      ...world.peersIn(me, gifts)
    };
  },

  'payments.updateStarGiftPrice'({stargift, resell_amount}, {world, me, server, error}) {
    const {saved} = giftsWorld(world).findByInput(me, stargift, error);
    delete saved.gift.pFlags.resale_ton_only;
    const amount = Number(resell_amount.amount);
    if(amount > 0) {
      saved.gift.resell_amount = [resell_amount];
      saved.gift.pFlags = {...saved.gift.pFlags, ...(resell_amount._ === 'starsTonAmount' && {resale_ton_only: true})};
    } else {
      delete saved.gift.resell_amount;
    }
    return server.updates(me, []);
  },

  'payments.sendStarGiftOffer'({peer, slug, price, duration}, {world, me, server, error}) {
    const target = world.peerFromInput(me, peer, error);
    const saved = giftsWorld(world).uniqueGiftsBySlug.get(slug);
    if(!saved) throw error('STARGIFT_SLUG_INVALID');
    const balance = chargeGift(paymentsWorld(world), me, price, 'Gift offer', error);
    const sent = world.send(me, target, {
      action: {
        _: 'messageActionStarGiftPurchaseOffer',
        pFlags: {},
        gift: saved.gift,
        price,
        expires_at: world.now + duration
      }
    });
    return server.updates(me, [
      {_: 'updateStarsBalance', balance},
      {_: updateTypeFor(world, target), message: sent.message, pts: sent.pts, pts_count: 1}
    ]);
  },

  'payments.resolveStarGiftOffer'({pFlags, offer_msg_id}, {world, me, server, error}) {
    const gw = giftsWorld(world);
    const msg = world.account(me).messages.find((m) => m.id === offer_msg_id);
    if(!msg || msg.action?._ !== 'messageActionStarGiftPurchaseOffer') throw error('MESSAGE_ID_INVALID');
    msg.action = {
      ...msg.action,
      pFlags: pFlags?.decline ? {declined: true} : {accepted: true}
    };
    const updates = [{_: 'updateEditMessage', message: msg, pts: ++world.account(me).pts, pts_count: 1}];
    if(!pFlags?.decline && msg.action.gift?.slug) {
      const saved = gw.uniqueGiftsBySlug.get(msg.action.gift.slug);
      if(saved) {
        const {sent} = gw.transferGift(saved.gift.owner_id, saved, msg.peer, me);
        updates.push({_: updateTypeFor(world, sent.message.peer), message: sent.message, pts: sent.pts, pts_count: 1});
      }
    }
    return server.updates(me, updates);
  },

  'payments.getStarGiftCollections'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    return {_: 'payments.starGiftCollections', collections: giftsWorld(world).collectionsOf(target)};
  },

  'payments.createStarGiftCollection'({peer, title, stargift = []}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const gw = giftsWorld(world);
    const id = gw.nextId++;
    const collections = gw.collectionsOf(target);
    const giftList = gw.giftsOf(target);
    for(const item of giftList) {
      if(stargift.some((input) => savedInputMatches(item, input, world))) {
        item.collection_id = [...new Set([...(item.collection_id || []), id])];
      }
    }
    const collection = {_: 'starGiftCollection', pFlags: {}, collection_id: id, title, gifts_count: stargift.length, hash: id};
    collections.push(collection);
    return collection;
  },

  'payments.updateStarGiftCollection'({peer, collection_id, title, add_stargift = [], delete_stargift = []}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const gw = giftsWorld(world);
    const collection = gw.collectionsOf(target).find((c) => c.collection_id === collection_id);
    if(!collection) throw new Error('Cannot update a collection missing from the gift library');
    if(title !== undefined) collection.title = title;
    const giftList = gw.giftsOf(target);
    for(const item of giftList) {
      if(add_stargift.some((input) => savedInputMatches(item, input, world))) {
        item.collection_id = [...new Set([...(item.collection_id || []), collection_id])];
      }
      if(delete_stargift.some((input) => savedInputMatches(item, input, world))) {
        item.collection_id = (item.collection_id || []).filter((id) => id !== collection_id);
      }
    }
    collection.gifts_count = giftList.filter((item) => item.collection_id?.includes(collection_id)).length;
    return collection;
  },

  'payments.deleteStarGiftCollection'({peer, collection_id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const gw = giftsWorld(world);
    const entity = resolveOwnerEntity(world, target);
    if(entity?.giftCollections) {
      entity.giftCollections = entity.giftCollections.filter((c) => c.collection_id !== collection_id);
    }
    for(const item of gw.giftsOf(target)) {
      if(item.collection_id) item.collection_id = item.collection_id.filter((id) => id !== collection_id);
    }
    return true;
  },

  'payments.reorderStarGiftCollections'({peer, order}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const entity = resolveOwnerEntity(world, target);
    if(entity?.giftCollections) {
      const byId = new Map(entity.giftCollections.map((c) => [c.collection_id, c]));
      entity.giftCollections = order.map((id) => byId.get(id)).filter(Boolean);
    }
    return true;
  },

  'payments.toggleStarGiftsPinnedToTop'({peer, stargift}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    for(const item of giftsWorld(world).giftsOf(target)) {
      item.pFlags = {...item.pFlags};
      if(stargift.some((input) => savedInputMatches(item, input, world))) {
        item.pFlags.pinned_to_top = true;
      } else {
        delete item.pFlags.pinned_to_top;
      }
    }
    return true;
  },

  'payments.toggleChatStarGiftNotifications'({peer, pFlags}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const entity = resolveOwnerEntity(world, target);
    if(entity) entity.giftNotificationsEnabled = !!pFlags?.enabled;
    return true;
  },

  'payments.getCraftStarGifts'({gift_id}, {world, me}) {
    const list = giftsWorld(world).giftsOf(peerUser(me)).filter((s) => s.gift._ === 'starGiftUnique' && !s.gift.pFlags?.crafted);
    const matching = gift_id ? list.filter((s) => String(s.gift.gift_id) === String(gift_id)) : list;
    return {_: 'payments.savedStarGifts', pFlags: {}, count: matching.length, gifts: matching, ...world.peersIn(me, matching)};
  },

  'payments.craftStarGift'({stargift}, {world, me, server, error}) {
    const gw = giftsWorld(world);
    const mePeer = peerUser(me);
    const inputs = Array.isArray(stargift) ? stargift : [stargift];
    const items = inputs.map((input) => gw.findByInput(me, input, error));
    const baseTitle = items[0]?.saved?.gift?.title || 'Crafted Gift';
    for(const {list, saved} of items) {
      const idx = list.indexOf(saved);
      if(idx !== -1) list.splice(idx, 1);
    }
    const crafted = gw.addUniqueGift(mePeer, {title: baseTitle, crafted: true});
    const sent = world.send(me, mePeer, {
      action: {_: 'messageActionStarGiftUnique', pFlags: {craft: true, saved: true}, gift: crafted.gift, from_id: mePeer}
    });
    return server.updates(me, [{_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1}]);
  },

  'payments.getStarGiftAuctionState'({auction}, {world, me, error}) {
    const gw = giftsWorld(world);
    const key = auction?.slug ?? String(auction?.gift_id ?? '');
    const state = gw.auctions.get(key);
    if(!state) throw error('STARGIFT_NOT_FOUND');
    return {
      _: 'payments.starGiftAuctionState',
      gift: state.gift,
      ...auctionView(state, world, me),
      timeout: 30,
      ...world.peersIn(me, state.gift)
    };
  },

  'payments.getStarGiftWithdrawalUrl'({stargift, password}, {world, me, session, error}) {
    giftsWorld(world).findByInput(me, stargift, error);
    const user = world.users.get(me);
    checkPassword(session, user.password, password, error);
    return {_: 'payments.starGiftWithdrawalUrl', url: 'https://fragment.com/gift/withdraw/test'};
  }
};
