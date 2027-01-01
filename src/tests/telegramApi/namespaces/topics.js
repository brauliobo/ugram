import {comments} from '../world/discussions';
import {messagesResult, window} from './pages';
import {canAdminister} from '../world/groups';
import {
  addTopic,
  deleteTopic,
  editTopic,
  reorderPinnedTopics,
  setTopicPinned,
  topicById,
  topicHistory,
  topicView,
  topicsOf
} from '../world/topics';

const MAX_PINNED_TOPICS = 5;

function threadOf({world, me, error}, input, id) {
  const peer = world.peerFromInput(me, input, error);
  const chat = world.chats.get(peer.channel_id);
  const message = world.message(me, peer, id);
  const discussion = message?.discussion;
  if(discussion) {
    const group = world.chats.get(discussion.peer.channel_id);
    if(!group.members.has(me)) throw error('CHANNEL_PRIVATE');
    return {
      peer: group.peer, root: world.message(me, group.peer, discussion.rootId),
      thread: discussion, history: comments(world, me, discussion)
    };
  }
  const thread = chat?.forum && topicById(chat, id);
  return {peer, root: message, thread, history: thread ? topicHistory(world, me, chat, id) : [message]};
}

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
  const messages = views
  .map((view) => world.message(me, forum.peer, view.top_message))
  .filter(Boolean)
  .map((message) => world.messageView(me, message));
  return {_: 'messages.forumTopics', pFlags: {}, count, topics: views, messages, ...world.peersIn(me, views, messages), pts: forum.pts};
}

export default {
  'messages.getForumTopics'({peer, q, offset_topic, limit}, context) {
    const {world, me} = context;
    const forum = forumOf(context, peer);
    const pinnedOrder = forum.pinnedTopics ?? [];
    const pinRank = (topic) => {
      const idx = pinnedOrder.indexOf(topic.id);
      return idx === -1 ? pinnedOrder.length : idx;
    };
    const top = (topic) => topicHistory(world, me, forum, topic.id)[0]?.id ?? topic.id;
    const found = topicsOf(forum)
    .filter((topic) => !q || topic.title.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if(pinDiff) return pinDiff;
      if(a.pinned) return pinRank(a) - pinRank(b);
      return top(b) - top(a);
    });
    let start = 0;
    if(offset_topic) {
      const idx = found.findIndex((topic) => topic.id === offset_topic);
      start = idx === -1 ? found.length : idx + 1;
    }
    return topicsResult(context, forum, found.slice(start, start + limit), found.length);
  },

  'messages.getForumTopicsByID'({peer, topics}, context) {
    const forum = forumOf(context, peer);
    if(!topics.length) {
      throw context.error('TOPICS_EMPTY');
    }
    if(topics.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw context.error('TOPIC_ID_INVALID');
    }

    const existing = [];
    const views = topics.map((id) => {
      const topic = topicById(forum, id);
      if(!topic) {
        return {_: 'forumTopicDeleted', id};
      }
      existing.push(topic);
      return topicView(context.world, context.me, forum, topic);
    });
    const messages = existing
    .map((topic) => context.world.message(context.me, forum.peer, topicView(context.world, context.me, forum, topic).top_message))
    .filter(Boolean)
    .map((message) => context.world.messageView(context.me, message));
    return {_: 'messages.forumTopics', pFlags: {}, count: views.length, topics: views, messages, ...context.world.peersIn(context.me, existing.map((t) => forum.peer), messages), pts: forum.pts};
  },

  'messages.getReplies'({peer, msg_id, ...page}, context) {
    const {peer: target, thread, history} = threadOf(context, peer, msg_id);
    if(!thread) throw context.error('TOPIC_ID_INVALID');
    return messagesResult(context, target, window(history, page), history.length);
  },

  'messages.readDiscussion'({peer, msg_id, read_max_id}, context) {
    const {world, me, error} = context;
    const {peer: target, thread} = threadOf(context, peer, msg_id);
    if(!thread) throw error('TOPIC_ID_INVALID');
    thread.reads.set(me, read_max_id);
    world.publish(me, {
      _: 'updateReadChannelDiscussionInbox',
      pFlags: {},
      channel_id: target.channel_id,
      top_msg_id: msg_id,
      read_max_id
    });
    return true;
  },

  'messages.getDiscussionMessage'({peer, msg_id}, context) {
    const {world, me, error} = context;
    const {peer: targetPeer, root: msg, thread: topic, history} = threadOf(context, peer, msg_id);
    if(!msg) throw error('MSG_ID_INVALID');
    const readInbox = topic ? (topic.reads.get(me) ?? 0) : world.dialogState(me, targetPeer).readInbox;
    const readOutbox = topic ?
      Math.max(0, ...[...topic.reads].filter(([userId]) => userId !== me).map(([, id]) => id)) :
      world.dialogState(me, targetPeer).readOutbox;
    const rendered = world.messageView(me, msg);
    return {
      _: 'messages.discussionMessage',
      pFlags: {},
      messages: [rendered],
      max_id: history[0]?.id ?? msg.id,
      read_inbox_max_id: readInbox,
      read_outbox_max_id: readOutbox,
      unread_count: history.filter((m) => m.id > readInbox && m.fromId !== me && !m.action).length,
      ...world.peersIn(me, targetPeer, rendered)
    };
  },

  'messages.createForumTopic'({peer, title, icon_color, icon_emoji_id}, context) {
    const {server, world, me, error} = context;
    const forum = forumOf(context, peer);
    if(!canAdminister(forum, me, 'manage_topics')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const {message} = addTopic(world, forum, {
      title,
      creator: world.users.get(me),
      iconColor: icon_color,
      iconEmojiId: icon_emoji_id
    });
    return server.updates(me, [{_: 'updateNewChannelMessage', message, pts: forum.pts, pts_count: 1}]);
  },

  'messages.editForumTopic'({peer, topic_id, title, icon_emoji_id, closed, hidden}, context) {
    const {server, world, me, error} = context;
    const forum = forumOf(context, peer);
    const topic = topicById(forum, topic_id);
    if(!topic) {
      throw error('TOPIC_ID_INVALID');
    }
    if(!canAdminister(forum, me, 'manage_topics') && topic.creatorId !== me) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if((title !== undefined || icon_emoji_id !== undefined) && closed !== undefined) {
      throw error('TOPIC_CLOSE_SEPARATELY');
    }
    const message = editTopic(world, forum, me, topic_id, {
      title,
      iconEmojiId: icon_emoji_id,
      closed,
      hidden
    });
    return server.updates(me, [{_: 'updateNewChannelMessage', message, pts: forum.pts, pts_count: 1}]);
  },

  'messages.updatePinnedForumTopic'({peer, topic_id, pinned}, context) {
    const {server, world, me, error} = context;
    const forum = forumOf(context, peer);
    if(!canAdminister(forum, me, 'manage_topics')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const topic = topicById(forum, topic_id);
    if(!topic) {
      throw error('TOPIC_ID_INVALID');
    }
    if(pinned && !topic.pinned && (forum.pinnedTopics?.length ?? 0) >= MAX_PINNED_TOPICS) {
      throw error('PINNED_DIALOGS_TOO_MUCH');
    }
    const update = setTopicPinned(world, forum, topic_id, pinned);
    return server.updates(me, [update]);
  },

  'messages.reorderPinnedForumTopics'({peer, order = [], pFlags}, context) {
    const {server, world, me, error} = context;
    const forum = forumOf(context, peer);
    if(!canAdminister(forum, me, 'manage_topics')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(order.some((id) => !topicById(forum, id))) {
      throw error('TOPIC_ID_INVALID');
    }
    const update = reorderPinnedTopics(world, forum, order, {force: !!pFlags?.force});
    return server.updates(me, [update]);
  },

  'messages.deleteTopicHistory'({peer, top_msg_id}, context) {
    const {world, me, error} = context;
    const forum = forumOf(context, peer);
    const topic = topicById(forum, top_msg_id);
    if(!topic || top_msg_id === 1) {
      throw error('TOPIC_ID_INVALID');
    }
    if(!canAdminister(forum, me, 'manage_topics') && topic.creatorId !== me) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const {pts, ptsCount} = deleteTopic(world, forum, top_msg_id);
    return {_: 'messages.affectedHistory', pts, pts_count: ptsCount, offset: 0};
  }
};
