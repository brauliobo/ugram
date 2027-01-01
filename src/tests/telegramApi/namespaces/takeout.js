export default {
  'account.initTakeoutSession'(params, {session, server}) {
    if(session.takeout) throw new Error('Takeout session already active');
    const id = ++server.lastTakeoutId;
    session.takeout = {id, params};
    return {_: 'account.takeout', id};
  },

  'contacts.getSaved'(params, {request, session, world, me}) {
    if(!request.takeoutId || !session.takeout.params.pFlags.contacts) throw new Error('Contacts export required');
    return world.users.get(me).savedContacts ?? [];
  },

  'messages.getSplitRanges'(params, {request}) {
    if(!request.takeoutId) throw new Error('Ranges must identify the takeout session');
    return [{_: 'messageRange', min_id: 1, max_id: 2147483647}];
  },

  'account.finishTakeoutSession'(params, {session, request}) {
    if(!request.takeoutId) throw new Error('Finish must identify the takeout session');
    delete session.takeout;
    return true;
  }
};
