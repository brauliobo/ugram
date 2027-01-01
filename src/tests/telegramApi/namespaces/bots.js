export default {
  'bots.getBotRecommendations'({bot}, {world, me, error}) {
    world.peerFromInput(me, bot, error);
    return {_: 'users.users', users: []};
  },

  'bots.getAdminedBots'(params, {world, me}) {
    return [...world.users.values()]
    .filter((user) => user.bot && user.ownerId === me)
    .map((user) => world.userView(me, user.id));
  }
};
