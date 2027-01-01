import {paymentsWorld} from '../world/payments';

function paginate(items, offset, limit) {
  const start = offset ? Number(offset) : 0;
  const slice = items.slice(start, start + limit);
  const nextOffset = start + slice.length < items.length ? String(start + slice.length) : undefined;
  return {slice, nextOffset};
}

function samePeer(a, b) {
  if(!a || !b || a._ !== b._) return false;
  return (a.channel_id ?? a.chat_id ?? a.user_id) === (b.channel_id ?? b.chat_id ?? b.user_id);
}

function myBoostView(slot) {
  return {
    _: 'myBoost',
    pFlags: {},
    slot: slot.slot,
    ...(slot.peer && {peer: slot.peer}),
    date: slot.date,
    expires: slot.expires,
    ...(slot.cooldownUntil && {cooldown_until_date: slot.cooldownUntil})
  };
}

function boostView(boost) {
  return {
    _: 'boost',
    pFlags: {
      ...(boost.gift && {gift: true}),
      ...(boost.giveawayMsgId !== undefined && {giveaway: true}),
      ...(boost.unclaimed && {unclaimed: true})
    },
    id: boost.id,
    ...(boost.userId !== undefined && {user_id: boost.userId}),
    ...(boost.giveawayMsgId !== undefined && {giveaway_msg_id: boost.giveawayMsgId}),
    date: boost.date,
    expires: boost.expires,
    ...(boost.usedGiftSlug && {used_gift_slug: boost.usedGiftSlug}),
    ...(boost.multiplier !== undefined && {multiplier: boost.multiplier}),
    ...(boost.stars !== undefined && {stars: boost.stars})
  };
}

function prepaidView(entry) {
  if(entry.stars) {
    return {
      _: 'prepaidStarsGiveaway',
      id: entry.id,
      stars: entry.stars,
      quantity: entry.quantity,
      boosts: entry.boosts ?? 4,
      date: entry.date
    };
  }
  return {
    _: 'prepaidGiveaway',
    id: entry.id,
    months: entry.months,
    quantity: entry.quantity,
    date: entry.date
  };
}

export default {
  'premium.getBoostsStatus'({peer}, {world, me, error}) {
    const pw = paymentsWorld(world);
    const target = world.peerFromInput(me, peer, error);
    const state = pw.channelBoosts(target);
    const mySlots = pw.myBoostSlots(me).filter((s) => samePeer(s.peer, target)).map((s) => s.slot);
    const prepaid = state.prepaidGiveaways.map(prepaidView);
    return {
      _: 'premium.boostsStatus',
      pFlags: {
        ...(mySlots.length && {my_boost: true})
      },
      level: state.level,
      current_level_boosts: state.currentLevelBoosts,
      boosts: state.boosts,
      ...(state.nextLevelBoosts !== undefined && {next_level_boosts: state.nextLevelBoosts}),
      boost_url: state.boostUrl,
      ...(prepaid.length && {prepaid_giveaways: prepaid}),
      ...(mySlots.length && {my_boost_slots: mySlots})
    };
  },

  'premium.getMyBoosts'(params, {world, me}) {
    const slots = paymentsWorld(world).myBoostSlots(me).map(myBoostView);
    return {
      _: 'premium.myBoosts',
      my_boosts: slots,
      ...world.peersIn(me, slots)
    };
  },

  'premium.applyBoost'({peer, slots = [1]}, {world, me, error}) {
    const user = world.users.get(me);
    if(!user?.premium) {
      throw error('PREMIUM_ACCOUNT_REQUIRED');
    }
    const target = world.peerFromInput(me, peer, error);
    const pw = paymentsWorld(world);
    const mySlots = pw.myBoostSlots(me);
    const state = pw.channelBoosts(target);

    for(const slotNum of slots) {
      const slot = mySlots.find((s) => s.slot === slotNum) || mySlots[0];
      if(!slot) continue;
      if(samePeer(slot.peer, target)) {
        throw error('BOOST_NOT_MODIFIED');
      }
      slot.peer = target;
      slot.date = ++world.now;
      state.boosts += 1;
      if(state.nextLevelBoosts !== undefined && state.boosts >= state.nextLevelBoosts) {
        state.level += 1;
        state.currentLevelBoosts = state.nextLevelBoosts;
        state.nextLevelBoosts += 4;
      }
      state.boosters.unshift({
        id: `boost_${pw.nextId++}`,
        userId: me,
        date: world.now,
        expires: slot.expires,
        multiplier: 1
      });
    }

    const views = mySlots.map(myBoostView);
    return {
      _: 'premium.myBoosts',
      my_boosts: views,
      ...world.peersIn(me, views)
    };
  },

  'premium.getBoostsList'({pFlags, peer, offset = '', limit = 20}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const state = paymentsWorld(world).channelBoosts(target);
    let list = state.boosters;
    if(pFlags?.gifts) {
      list = list.filter((b) => b.gift || b.giveawayMsgId !== undefined);
    }
    const {slice, nextOffset} = paginate(list, offset, limit);
    const boosts = slice.map(boostView);
    const users = [...new Set(boosts.map((b) => b.user_id).filter((id) => id !== undefined))]
      .map((id) => world.userView(me, id));
    return {
      _: 'premium.boostsList',
      pFlags: {},
      count: list.length,
      boosts,
      ...(nextOffset && {next_offset: nextOffset}),
      users
    };
  },

  'premium.getUserBoosts'({peer, user_id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const targetUserId = world.peerFromInput(me, user_id, error).user_id;
    const state = paymentsWorld(world).channelBoosts(target);
    const list = state.boosters.filter((b) => b.userId === targetUserId).map(boostView);
    return {
      _: 'premium.boostsList',
      pFlags: {},
      count: list.length,
      boosts: list,
      users: list.length ? [world.userView(me, targetUserId)] : []
    };
  }
};
