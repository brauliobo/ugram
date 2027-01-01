export default {
  'bots.getBotRecommendations'({bot}, {world, me, error}) {
    world.peerFromInput(me, bot, error);
    return {_: 'users.users', users: []};
  }
};
