export default {
  'account.initTakeoutSession'(params, {session, server}) {
    if(session.takeout) throw new Error('Takeout session already active');
    const id = ++server.lastTakeoutId;
    session.takeout = {id, params};
    return {_: 'account.takeout', id};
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
