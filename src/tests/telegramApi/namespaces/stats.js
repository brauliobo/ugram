import {channelOf} from './channelsGroups';

function abs(current = 0, previous = 0) {
  return {_: 'statsAbsValueAndPrev', current, previous};
}

function emptyGraph() {
  return {_: 'statsGraphError', error: 'NOT_ENOUGH_DATA'};
}

function messageGraph(world, chat) {
  const token = `group-messages-${chat.id}`;
  const dates = Array.from({length: 7}, (_, i) => world.now - (6 - i) * 86400);
  const counts = dates.map((end) => chat.messages.filter((m) => !m.action && m.date > end - 86400 && m.date <= end).length);
  world.asyncGraphs.set(token, {
    columns: [['x', ...dates.map((date) => date * 1000)], ['y0', ...counts]],
    types: {x: 'x', y0: 'line'},
    names: {y0: 'Messages'},
    colors: {y0: '#3390ec'}
  });
  return {_: 'statsGraphAsync', token};
}

export default {
  'stats.getStoryStats'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const {record} = world.stories.store(target);
    if(!record.stories.some(item => item.id === id)) throw error('STORY_ID_INVALID');
    return {_: 'stats.storyStats', views_graph: emptyGraph(), reactions_by_emotion_graph: emptyGraph()};
  },

  'stats.getStoryPublicForwards'({peer, id, offset, limit}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const forwards = [];
    for(const chat of world.chats.values()) {
      if(!chat.username) continue;
      for(const message of world.history(me, chat.peer)) {
        const media = message.media;
        if(media?._ !== 'messageMediaStory' || media.id !== id || media.peer.channel_id !== target.channel_id) continue;
        forwards.push({_: 'publicForwardMessage', message: world.messageView(me, message)});
      }
    }
    const start = Number(offset);
    const page = forwards.slice(start, start + limit);
    return {
      _: 'stats.publicForwards', pFlags: {}, count: forwards.length, forwards: page,
      next_offset: start + limit < forwards.length ? String(start + limit) : undefined,
      ...world.peersIn(me, page)
    };
  },

  'stats.loadAsyncGraph'({token}, {world, error}) {
    const data = world.asyncGraphs.get(token);
    if(!data) throw error('GRAPH_INVALID_RELOAD');
    return {
      _: 'statsGraph',
      pFlags: {},
      json: {_: 'dataJSON', data: JSON.stringify(data)}
    };
  },

  'stats.getMegagroupStats'({channel}, context) {
    const {world} = context;
    const chat = channelOf(context, channel);
    const messages = chat.messages.filter((message) => !message.action);
    const posters = new Set(messages.map((message) => message.fromId));
    return {
      _: 'stats.megagroupStats',
      period: {_: 'statsDateRangeDays', min_date: world.now - 7 * 86400, max_date: world.now},
      members: abs(chat.members.size),
      messages: abs(messages.length),
      viewers: abs(posters.size),
      posters: abs(posters.size),
      growth_graph: emptyGraph(),
      members_graph: emptyGraph(),
      new_members_by_source_graph: emptyGraph(),
      languages_graph: emptyGraph(),
      messages_graph: messageGraph(world, chat),
      actions_graph: emptyGraph(),
      top_hours_graph: emptyGraph(),
      weekdays_graph: emptyGraph(),
      top_posters: [],
      top_admins: [],
      top_inviters: [],
      users: []
    };
  },

  'stats.getMessageStats'({channel, msg_id}, context) {
    const chat = channelOf(context, channel);
    if(!context.world.message(context.me, chat.peer, msg_id)) throw new Error('Missing channel post');
    return {_: 'stats.messageStats', views_graph: emptyGraph(), reactions_by_emotion_graph: emptyGraph()};
  },

  'stats.getMessagePublicForwards'({channel, msg_id, offset, limit}, context) {
    const chat = channelOf(context, channel);
    const {world, me} = context;
    const matches = [...world.chats.values()].filter((target) => target.username)
    .flatMap((target) => target.messages.filter(({fwdFrom}) =>
      fwdFrom?.from_id?.channel_id === chat.id && fwdFrom.channel_post === msg_id));
    const start = Number(offset);
    const forwards = matches.slice(start, start + limit).map((message) => ({
      _: 'publicForwardMessage', message: world.messageView(me, message)
    }));
    return {
      _: 'stats.publicForwards',
      count: matches.length,
      forwards,
      ...(start + limit < matches.length && {next_offset: String(start + limit)}),
      ...world.peersIn(me, forwards)
    };
  },

  'stats.getBroadcastStats'({channel}, context) {
    const {world} = context;
    channelOf(context, channel);
    return {
      _: 'stats.broadcastStats',
      period: {_: 'statsDateRangeDays', min_date: world.now - 7 * 86400, max_date: world.now},
      followers: abs(120, 100),
      views_per_post: abs(450, 400),
      shares_per_post: abs(25, 20),
      reactions_per_post: abs(60, 50),
      views_per_story: abs(80, 60),
      shares_per_story: abs(5, 4),
      reactions_per_story: abs(15, 10),
      enabled_notifications: {_: 'statsPercentValue', part: 75, total: 100},
      growth_graph: emptyGraph(),
      followers_graph: emptyGraph(),
      mute_graph: emptyGraph(),
      top_hours_graph: emptyGraph(),
      interactions_graph: emptyGraph(),
      iv_interactions_graph: emptyGraph(),
      views_by_source_graph: emptyGraph(),
      new_followers_by_source_graph: emptyGraph(),
      languages_graph: emptyGraph(),
      reactions_by_emotion_graph: emptyGraph(),
      story_interactions_graph: emptyGraph(),
      story_reactions_by_emotion_graph: emptyGraph(),
      recent_posts_interactions: []
    };
  }
};
