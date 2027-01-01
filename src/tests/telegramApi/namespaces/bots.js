export default {
  'bots.getBotRecommendations'({bot}, {world, me, error}) {
    const botId = world.peerFromInput(me, bot, error).user_id;
    const target = world.users.get(botId);
    if(!target?.bot) {
      throw error('BOT_INVALID');
    }
    const recommendations = target.botRecommendations || [];
    return {
      _: 'users.usersSlice',
      count: recommendations.length,
      users: recommendations.map((user) => world.userView(me, user.id))
    };
  },

  'bots.getAdminedBots'(params, {world, me}) {
    return [...world.users.values()]
    .filter((user) => user.bot && user.ownerId === me)
    .map((user) => world.userView(me, user.id));
  }
};
