import {peerKey, peerUser} from './entities';

const giftWorlds = new WeakMap();

export function peerFromInputOrThrow(world, me, input, error) {
  return world.peerFromInput(me, input, error);
}

export function resolveOwnerEntity(world, peer) {
  if(peer._ === 'peerUser') return world.users.get(peer.user_id);
  if(peer._ === 'peerChannel' || peer._ === 'peerChat') return world.chats.get(peer.channel_id ?? peer.chat_id);
  return undefined;
}

export function matchesSavedInput(saved, input, world) {
  if(!saved || !input) return false;
  if(input._ === 'inputSavedStarGiftUser') return saved.msg_id === input.msg_id;
  if(input._ === 'inputSavedStarGiftSlug') return saved.gift?._ === 'starGiftUnique' && saved.gift.slug === input.slug;
  if(input._ === 'inputSavedStarGiftChat') {
    const inputPeerId = input.peer?.channel_id ?? input.peer?.chat_id;
    const owner = saved.gift?.owner_id;
    const ownerId = owner?.channel_id ?? owner?.chat_id;
    return String(saved.saved_id) === String(input.saved_id) && (!ownerId || !inputPeerId || ownerId === inputPeerId);
  }
  return false;
}

export function findInputPeer(world, me, input, error) {
  if(input._ === 'inputSavedStarGiftUser') return peerUser(me);
  if(input._ === 'inputSavedStarGiftChat') return world.peerFromInput(me, input.peer, error);
  if(input._ === 'inputSavedStarGiftSlug') {
    const gw = giftsWorld(world);
    for(const user of world.users.values()) {
      if(gw.giftsOf(peerUser(user.id)).some((g) => g.gift?.slug === input.slug)) {
        return peerUser(user.id);
      }
    }
    for(const chat of world.chats.values()) {
      if(gw.giftsOf(chat.peer).some((g) => g.gift?.slug === input.slug)) {
        return chat.peer;
      }
    }
  }
  return undefined;
}

export class GiftsWorld {
  nextId = 1;
  nextNum = 10;
  auctions = new Map();
  uniqueGiftsBySlug = new Map();
  valueInfoBySlug = new Map();

  constructor(world) {
    this.world = world;
  }

  giftsOf(peer) {
    const entity = resolveOwnerEntity(this.world, peer);
    if(!entity) return [];
    entity.savedGifts ??= [];
    return entity.savedGifts;
  }

  collectionsOf(peer) {
    const entity = resolveOwnerEntity(this.world, peer);
    if(!entity) return [];
    entity.giftCollections ??= [];
    return entity.giftCollections;
  }

  makeAttributes({
    modelName = 'Golden Star',
    backdropName = 'Sapphire',
    patternName = 'Crown',
    senderPeer,
    recipientPeer,
    message,
    crafted = false
  } = {}) {
    const attrs = [
      {
        _: 'starGiftAttributeModel',
        pFlags: {...(crafted && {crafted: true})},
        name: modelName,
        document: this.world.files.sticker('🌟'),
        rarity: {_: 'starGiftAttributeRarity', permille: 50}
      },
      {
        _: 'starGiftAttributeBackdrop',
        name: backdropName,
        backdrop_id: 1,
        center_color: 0x3b82f6,
        edge_color: 0x1d4ed8,
        pattern_color: 0x1e3a8a,
        text_color: 0xffffff,
        rarity: {_: 'starGiftAttributeRarity', permille: 50}
      },
      {
        _: 'starGiftAttributePattern',
        name: patternName,
        document: this.world.files.sticker('👑'),
        rarity: {_: 'starGiftAttributeRarity', permille: 50}
      }
    ];
    if(recipientPeer) {
      attrs.push({
        _: 'starGiftAttributeOriginalDetails',
        pFlags: {},
        ...(senderPeer && {sender_id: senderPeer}),
        recipient_id: recipientPeer,
        date: this.world.now,
        ...(message && {message: {_: 'textWithEntities', text: message, entities: []}})
      });
    }
    return attrs;
  }

  addUniqueGift(ownerPeer, {
    id,
    giftId = '2001',
    title = 'Golden Star',
    slug,
    num,
    fromPeer,
    transferStars = 0,
    canTransferAt,
    resellStars,
    resellTon,
    craftChancePermille,
    crafted = false,
    pinned = false,
    unsaved = false,
    collectionIds = []
  } = {}) {
    const resolvedId = String(id ?? this.nextId++);
    const resolvedNum = num ?? this.nextNum++;
    const resolvedSlug = slug || `GoldenStar-${resolvedNum}`;
    const stickerAttrs = this.makeAttributes({modelName: title, senderPeer: fromPeer, recipientPeer: ownerPeer, crafted});
    const gift = {
      _: 'starGiftUnique',
      pFlags: {
        ...(resellTon && !resellStars && {resale_ton_only: true}),
        ...(crafted && {crafted: true})
      },
      id: resolvedId,
      gift_id: giftId,
      title,
      slug: resolvedSlug,
      num: resolvedNum,
      owner_id: ownerPeer,
      attributes: stickerAttrs,
      availability_issued: 50,
      availability_total: 100,
      ...(craftChancePermille !== undefined && {craft_chance_permille: craftChancePermille}),
      ...((resellStars || resellTon) && {
        resell_amount: [
          ...(resellStars ? [{_: 'starsAmount', amount: Number(resellStars), nanos: 0}] : []),
          ...(resellTon ? [{_: 'starsTonAmount', amount: String(resellTon)}] : [])
        ]
      })
    };
    const isChannel = ownerPeer._ === 'peerChannel';
    const savedId = this.nextId++;
    const msgId = isChannel ? undefined : this.nextId++;
    const saved = {
      _: 'savedStarGift',
      pFlags: {
        ...(pinned && {pinned_to_top: true}),
        ...(unsaved && {unsaved: true})
      },
      ...(fromPeer && {from_id: fromPeer}),
      date: ++this.world.now,
      gift,
      ...(msgId !== undefined && {msg_id: msgId}),
      ...(isChannel && {saved_id: savedId}),
      transfer_stars: transferStars,
      ...(canTransferAt !== undefined && {can_transfer_at: canTransferAt}),
      ...(collectionIds.length && {collection_id: collectionIds.slice()})
    };
    this.giftsOf(ownerPeer).push(saved);
    this.uniqueGiftsBySlug.set(resolvedSlug, saved);
    this.valueInfoBySlug.set(resolvedSlug, {
      _: 'payments.uniqueStarGiftValueInfo',
      pFlags: {},
      currency: 'USD',
      value: 2500,
      initial_sale_date: this.world.now - 3600,
      initial_sale_stars: 100,
      initial_sale_price: 200,
      last_sale_date: this.world.now - 600,
      last_sale_price: 2500,
      floor_price: 2000,
      average_price: 2400,
      listed_count: 3
    });
    return saved;
  }

  addRegularGift(ownerPeer, {
    id = '1002',
    title = 'Heart Locket',
    stars = 50,
    convertStars = 42,
    upgradeStars = 25,
    fromPeer,
    canUpgrade = true,
    auctionSlug
  } = {}) {
    const isChannel = ownerPeer._ === 'peerChannel';
    const savedId = this.nextId++;
    const msgId = isChannel ? undefined : this.nextId++;
    const gift = {
      _: 'starGift',
      pFlags: {limited: true, ...(auctionSlug && {auction: true})},
      id: String(id),
      title,
      sticker: this.world.files.sticker('💝'),
      stars,
      convert_stars: convertStars,
      upgrade_stars: upgradeStars,
      availability_remains: 10,
      availability_total: 100,
      ...(auctionSlug && {auction_slug: auctionSlug, gifts_per_round: 10, auction_start_date: this.world.now - 600})
    };
    const saved = {
      _: 'savedStarGift',
      pFlags: {
        ...(canUpgrade && {can_upgrade: true})
      },
      ...(fromPeer && {from_id: fromPeer}),
      date: ++this.world.now,
      gift,
      ...(msgId !== undefined && {msg_id: msgId}),
      ...(isChannel && {saved_id: savedId}),
      convert_stars: convertStars,
      upgrade_stars: upgradeStars
    };
    this.giftsOf(ownerPeer).push(saved);
    return saved;
  }

  addAuction(slug, {
    giftId = '3001',
    title = 'Crown Auction',
    giftsLeft = 10,
    minBidAmount = 100,
    userBidAmount
  } = {}) {
    const auction = {
      slug,
      gift: {
        _: 'starGift',
        pFlags: {limited: true, auction: true},
        id: String(giftId),
        title,
        sticker: this.world.files.sticker('👑'),
        stars: minBidAmount,
        convert_stars: 80,
        availability_remains: giftsLeft,
        availability_total: 50,
        auction_slug: slug,
        gifts_per_round: 10,
        auction_start_date: this.world.now - 600
      },
      version: 1,
      startDate: this.world.now - 600,
      endDate: this.world.now + 7200,
      nextRoundAt: this.world.now + 1200,
      minBidAmount,
      giftsLeft,
      userBidAmount,
      winnings: [],
      bidders: []
    };
    this.auctions.set(slug, auction);
    this.auctions.set(String(giftId), auction);
    return auction;
  }

  findByInput(me, input, error) {
    const ownerPeer = findInputPeer(this.world, me, input, error);
    if(!ownerPeer) throw error('STARGIFT_NOT_FOUND');
    const list = this.giftsOf(ownerPeer);
    const saved = list.find((item) => matchesSavedInput(item, input, this.world));
    if(!saved) throw error('STARGIFT_NOT_FOUND');
    return {ownerPeer, list, saved};
  }

  upgradeGift(ownerPeer, saved, keepOriginalDetails = true) {
    const num = this.nextNum++;
    const title = saved.gift.title || 'Upgraded Gift';
    const slug = `${title.replace(/\s+/g, '')}-${num}`;
    const attributes = this.makeAttributes({
      modelName: title,
      senderPeer: keepOriginalDetails ? saved.from_id : undefined,
      recipientPeer: keepOriginalDetails ? ownerPeer : undefined
    });
    const uniqueGift = {
      _: 'starGiftUnique',
      pFlags: {},
      id: saved.gift.id,
      gift_id: saved.gift.id,
      title,
      slug,
      num,
      owner_id: ownerPeer,
      attributes,
      availability_issued: num,
      availability_total: 100
    };
    saved.gift = uniqueGift;
    saved.pFlags = {...saved.pFlags};
    delete saved.pFlags.can_upgrade;
    saved.transfer_stars ??= 0;
    this.uniqueGiftsBySlug.set(slug, saved);
    this.valueInfoBySlug.set(slug, {
      _: 'payments.uniqueStarGiftValueInfo',
      pFlags: {},
      currency: 'USD',
      value: 1500,
      initial_sale_date: this.world.now - 600,
      initial_sale_stars: 50,
      initial_sale_price: 100,
      floor_price: 1200,
      listed_count: 1
    });
    return saved;
  }

  transferGift(fromPeer, saved, toPeer, me) {
    const fromList = this.giftsOf(fromPeer);
    const idx = fromList.indexOf(saved);
    if(idx !== -1) fromList.splice(idx, 1);

    const toIsChannel = toPeer._ === 'peerChannel';
    const transferred = {
      _: 'savedStarGift',
      pFlags: {},
      from_id: fromPeer,
      date: ++this.world.now,
      gift: {...saved.gift, owner_id: toPeer},
      ...(toIsChannel ? {saved_id: this.nextId++} : {msg_id: this.nextId++}),
      transfer_stars: saved.transfer_stars ?? 0
    };
    this.giftsOf(toPeer).unshift(transferred);
    if(transferred.gift.slug) {
      this.uniqueGiftsBySlug.set(transferred.gift.slug, transferred);
    }

    const action = {
      _: 'messageActionStarGiftUnique',
      pFlags: {transferred: true, saved: true},
      gift: transferred.gift,
      from_id: fromPeer,
      ...(transferred.saved_id !== undefined && {peer: toPeer, saved_id: transferred.saved_id})
    };
    const msgTarget = toIsChannel ? toPeer : peerUser(me === toPeer.user_id ? fromPeer.user_id : toPeer.user_id);
    const sent = this.world.send(me, msgTarget, {action});
    return {transferred, sent};
  }
}

export function giftsWorld(world) {
  let instance = giftWorlds.get(world);
  if(!instance) {
    instance = new GiftsWorld(world);
    giftWorlds.set(world, instance);
  }
  return instance;
}

export function savedInputMatches(saved, input, world) {
  return matchesSavedInput(saved, input, world);
}

export {peerKey};
