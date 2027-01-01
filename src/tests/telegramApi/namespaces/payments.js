export default {
  'payments.getPremiumGiftCodeOptions'() {
    return [];
  },

  'payments.getSavedStarGifts'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const user = target._ === 'peerUser' ? world.users.get(target.user_id) : undefined;
    const gifts = user?.savedGifts || [];
    return {
      _: 'payments.savedStarGifts',
      pFlags: {},
      count: gifts.length,
      gifts,
      ...world.peersIn(me, target, gifts)
    };
  }
};
