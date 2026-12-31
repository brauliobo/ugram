function userOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error).user_id;
}

export default {
  'users.getUsers'({id}, context) {
    return id.map((input) => context.world.userView(context.me, userOf(context, input)));
  },

  'users.getFullUser'({id}, context) {
    const {world, me} = context;
    const userId = userOf(context, id);
    return {
      _: 'users.userFull',
      full_user: {
        _: 'userFull',
        pFlags: {},
        id: userId,
        settings: {_: 'peerSettings', pFlags: {}},
        notify_settings: {_: 'peerNotifySettings', pFlags: {}},
        common_chats_count: 0
      },
      chats: [],
      users: [world.userView(me, userId)]
    };
  }
};
