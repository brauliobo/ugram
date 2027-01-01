import {messagesResult, window} from './pages';
import {topicById, topicHistory, topicView, topicsOf} from '../world/topics';

function forumOf({world, me, error}, input) {
  const peer = world.peerFromInput(me, input, error);
  const forum = world.isChannel(peer) && world.chats.get(peer.channel_id);
  if(!forum?.forum) {
    throw error('CHANNEL_FORUM_MISSING');
  }

  return forum;
}

function topicsResult({world, me}, forum, topics, count) {
  const views = topics.map((topic) => topicView(world, me, forum, topic));
  const messages = views.map((view) => world.messageView(me, world.message(me, forum.peer, view.top_message)));
  return {_: 'messages.forumTopics', pFlags: {}, count, topics: views, messages, ...world.peersIn(me, views, messages), pts: forum.pts};
}

export default {
  'messages.getForumTopics'({peer, q, offset_topic, limit}, context) {
    const {world, me} = context;
    const forum = forumOf(context, peer);
    const top = (topic) => topicHistory(world, me, forum, topic.id)[0].id;
    const found = topicsOf(forum)
    .filter((topic) => !q || topic.title.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => top(b) - top(a));
    const start = found.findIndex((topic) => topic.id === offset_topic) + 1;
    return topicsResult(context, forum, found.slice(start, start + limit), found.length);
  },

  'messages.getForumTopicsByID'({peer, topics}, context) {
    const forum = forumOf(context, peer);
    if(!topics.length) {
      throw context.error('TOPICS_EMPTY');
    }

    const found = topics.map((id) => topicById(forum, id)).filter(Boolean);
    return topicsResult(context, forum, found, found.length);
  },

  'messages.getReplies'({peer, msg_id, ...page}, context) {
    const forum = forumOf(context, peer);
    const history = topicHistory(context.world, context.me, forum, msg_id);
    return messagesResult(context, forum.peer, window(history, page), history.length);
  },

  'messages.readDiscussion'({peer, msg_id, read_max_id}, context) {
    const forum = forumOf(context, peer);
    topicById(forum, msg_id).reads.set(context.me, read_max_id);
    return true;
  }
};
