import {peerKey, peerUser} from '../world/entities';
import {messagesResult, window as pageWindow} from './pages';
import {
  addPollOption,
  attachPollToMessage,
  createPollRecord,
  deletePollOption,
  optionHex,
  pollResultsView,
  pollsOf,
  pollView,
  voteOnPoll
} from '../world/contentPolls';

function sendMessageUpdates(server, world, me, target, sent, randomId) {
  if(world.isChannel(target)) {
    const update = {_: 'updateNewChannelMessage', message: sent.message, pts: sent.pts, pts_count: 1};
    return server.updates(me, [{_: 'updateMessageID', id: sent.message.id, random_id: randomId}, update]);
  }
  const update = {_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1};
  return server.updates(me, [{_: 'updateMessageID', id: sent.message.id, random_id: randomId}, update]);
}

function pollRecordOf({world, me, error}, peerInput, msgId) {
  const target = world.peerFromInput(me, peerInput, error);
  const message = world.message(me, target, msgId);
  if(!message) throw error('MESSAGE_ID_INVALID');
  const record = pollsOf(world).byMessage.get(message.uid);
  if(!record) throw error('MESSAGE_ID_INVALID');
  return {target, message, record};
}

export default {
  'messages.sendMedia'(params, {world, me, server, error}) {
    const target = world.peerFromInput(me, params.peer, error);
    const input = params.media;
    if(input._ === 'inputMediaPoll') {
      const record = createPollRecord(world, me, target, input);
      const media = {
        _: 'messageMediaPoll',
        pFlags: {},
        poll: pollView(world, me, record),
        results: pollResultsView(world, me, record)
      };
      const sent = world.send(me, target, {
        text: params.message || '',
        entities: params.entities,
        media,
        replyTo: params.reply_to?.reply_to_msg_id
      });
      attachPollToMessage(world, record, sent.message);
      return sendMessageUpdates(server, world, me, target, sent, params.random_id);
    }
    if(input._ === 'inputMediaTodo') {
      const user = world.users.get(me);
      if(!user?.premium) {
        throw error('PREMIUM_ACCOUNT_REQUIRED');
      }
      const media = {
        _: 'messageMediaToDo',
        pFlags: {},
        todo: input.todo,
        completions: []
      };
      const sent = world.send(me, target, {
        text: params.message || '',
        entities: params.entities,
        media,
        replyTo: params.reply_to?.reply_to_msg_id
      });
      return sendMessageUpdates(server, world, me, target, sent, params.random_id);
    }
    throw error('MEDIA_INVALID');
  },

  'messages.sendVote'({peer, msg_id, options = []}, context) {
    const {world, me, server, error} = context;
    const {target, record} = pollRecordOf(context, peer, msg_id);
    const {poll} = record;
    if(poll.pFlags.subscribers_only && world.isChannel(target)) {
      const chat = world.chats.get(target.channel_id);
      if(!chat?.members.has(me)) {
        throw error('POLL_SUBSCRIBERS_ONLY');
      }
    }
    if(poll.countries_iso2?.length) {
      const user = world.users.get(me);
      if(!user?.country || !poll.countries_iso2.includes(user.country)) {
        throw error('POLL_COUNTRIES_ISO2_RESTRICTED');
      }
    }
    const update = voteOnPoll(world, me, record, options, error);
    return server.updates(me, [update]);
  },

  'messages.getPollResults'({peer, msg_id}, context) {
    const {world, me, server} = context;
    const {target, message, record} = pollRecordOf(context, peer, msg_id);
    return server.updates(me, [{
      _: 'updateMessagePoll',
      peer: target,
      msg_id: message.id,
      poll_id: record.poll.id,
      poll: pollView(world, me, record),
      results: pollResultsView(world, me, record)
    }]);
  },

  'messages.getPollVotes'({peer, id, option, offset, limit}, context) {
    const {world, me} = context;
    const {record} = pollRecordOf(context, peer, id);
    const filterHex = option ? optionHex(option) : undefined;
    const all = [];
    for(const [uid, chosen] of record.votes.entries()) {
      if(filterHex && !chosen.includes(filterHex)) continue;
      const date = record.voteDates.get(uid) ?? world.now;
      all.push({
        _: 'messagePeerVoteInputOption',
        peer: peerUser(uid),
        date
      });
    }
    const start = offset ? Number(offset) : 0;
    const page = all.slice(start, start + limit);
    const nextOffset = start + page.length < all.length ? String(start + page.length) : undefined;
    return {
      _: 'messages.votesList',
      pFlags: {},
      count: all.length,
      votes: page,
      ...world.peersIn(me, page),
      ...(nextOffset !== undefined && {next_offset: nextOffset})
    };
  },

  'messages.addPollAnswer'({peer, msg_id, answer}, context) {
    const {world, me, server, error} = context;
    const {record} = pollRecordOf(context, peer, msg_id);
    const update = addPollOption(world, me, record, answer, error);
    return server.updates(me, [update]);
  },

  'messages.deletePollAnswer'({peer, msg_id, option}, context) {
    const {world, me, server, error} = context;
    const {record} = pollRecordOf(context, peer, msg_id);
    const update = deletePollOption(world, me, record, option, error);
    return server.updates(me, [update]);
  },

  'stats.getPollStats'({peer, msg_id}, context) {
    pollRecordOf(context, peer, msg_id);
    return {
      _: 'stats.pollStats',
      votes_graph: {
        _: 'statsGraphAsync',
        token: `poll-votes-${msg_id}`
      }
    };
  },

  'stats.loadAsyncGraph'({token}) {
    const data = {
      columns: [
        ['x', 1700000000000, 1700086400000],
        ['y0', 1, 2]
      ],
      types: {x: 'x', y0: 'line'},
      names: {y0: 'Votes'},
      colors: {y0: 'Light blue#3390ec'}
    };
    return {
      _: 'statsGraph',
      pFlags: {},
      json: {_: 'dataJSON', data: JSON.stringify(data)}
    };
  },

  'messages.toggleTodoCompleted'({peer, msg_id, completed = [], incompleted = []}, {world, me, server, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, msg_id);
    if(!message || message.media?._ !== 'messageMediaToDo') {
      throw error('MESSAGE_ID_INVALID');
    }
    const completions = (message.media.completions ||= []);
    for(const id of incompleted) {
      const idx = completions.findIndex((c) => c.id === id);
      if(idx !== -1) completions.splice(idx, 1);
    }
    for(const id of completed) {
      if(!completions.some((c) => c.id === id)) {
        completions.push({_: 'todoCompletion', id, completed_by: peerUser(me), date: ++world.now});
      }
    }
    const nextMedia = structuredClone(message.media);
    const edited = world.edit(me, target, msg_id, {text: message.message, entities: message.entities, media: nextMedia});
    const type = world.isChannel(target) ? 'updateEditChannelMessage' : 'updateEditMessage';
    return server.updates(me, [{_: type, message: edited.message, pts: edited.pts, pts_count: 1}]);
  },

  'messages.appendTodoList'({peer, msg_id, list = []}, {world, me, server, error}) {
    const user = world.users.get(me);
    if(!user?.premium) {
      throw error('PREMIUM_ACCOUNT_REQUIRED');
    }
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, msg_id);
    if(!message || message.media?._ !== 'messageMediaToDo') {
      throw error('MESSAGE_ID_INVALID');
    }
    const nextMedia = structuredClone(message.media);
    nextMedia.todo.list.push(...list);
    const edited = world.edit(me, target, msg_id, {text: message.message, entities: message.entities, media: nextMedia});
    const type = world.isChannel(target) ? 'updateEditChannelMessage' : 'updateEditMessage';
    return server.updates(me, [{_: type, message: edited.message, pts: edited.pts, pts_count: 1}]);
  },

  'channels.getChannelRecommendations'({channel}, {world, me, error}) {
    if(channel && channel._ !== 'inputChannelEmpty') {
      world.peerFromInput(me, {_: 'inputPeerChannel', channel_id: channel.channel_id, access_hash: channel.access_hash}, error);
    }
    return {_: 'messages.chats', chats: []};
  },

  'messages.getSavedHistory'({peer, ...opts}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const saved = world.history(me, peerUser(me)).filter((m) => peerKey(m.saved_peer_id) === peerKey(target));
    return messagesResult({world, me}, target, pageWindow(saved, opts), saved.length);
  },

  'help.getPremiumPromo'() {
    return {
      _: 'help.premiumPromo',
      status_text: '',
      status_entities: [],
      video_sections: [],
      videos: [],
      period_options: [{
        _: 'premiumSubscriptionOption',
        pFlags: {},
        months: 1,
        currency: 'USD',
        amount: '499',
        bot_url: 'https://t.me/PremiumBot'
      }],
      users: []
    };
  }
};
