import {peerUser} from './entities';

/** The topic every forum has; its id is that of the message that created the forum. */
const GENERAL_TOPIC = 1;

export function topicsOf(forum) {
  if(!forum.topics.has(GENERAL_TOPIC)) {
    const {creatorId, date} = forum;
    forum.topics.set(GENERAL_TOPIC, {id: GENERAL_TOPIC, title: 'General', iconColor: 0x6fb9f0, creatorId, date, reads: new Map()});
  }
  return [...forum.topics.values()];
}

export const topicById = (forum, id) => topicsOf(forum).find((topic) => topic.id === id);

/** A new topic; the service message that announces it gives it its id. */
export function addTopic(world, forum, {title, creator, iconColor = 0x6fb9f0}) {
  const action = {_: 'messageActionTopicCreate', title, icon_color: iconColor};
  const {message} = world.send(creator.id, forum.peer, {action});
  const topic = {id: message.id, title, iconColor, creatorId: creator.id, date: message.date, reads: new Map()};
  forum.topics.set(topic.id, topic);
  return topic;
}

export function topicOf(message) {
  return message.topicId ?? (message.action?._ === 'messageActionTopicCreate' ? message.id : GENERAL_TOPIC);
}

/** Newest first. */
export const topicHistory = (world, viewerId, forum, topicId) => world.history(viewerId, forum.peer)
.filter((message) => topicOf(message) === topicId);

/** Where an `InputReplyTo` puts a new message: the topic, and the message it answers. */
export function destination(world, viewerId, peer, input) {
  const replyTo = input?.reply_to_msg_id;
  const quote = input?.quote_text !== undefined ? {
    quoteText: input.quote_text,
    ...(input.quote_entities?.length && {quoteEntities: input.quote_entities}),
    ...(input.quote_offset !== undefined && {quoteOffset: input.quote_offset})
  } : undefined;
  const forum = world.isChannel(peer) && world.chats.get(peer.channel_id);
  if(!forum?.forum) {
    return {replyTo, ...quote};
  }

  const answered = replyTo && world.message(viewerId, peer, replyTo);
  const topicId = input?.top_msg_id ?? (answered ? topicOf(answered) : GENERAL_TOPIC);
  return {topicId, replyTo: replyTo === topicId ? undefined : replyTo, ...quote};
}

export function replyHeaderView({replyTo, topicId, quoteText, quoteEntities, quoteOffset}) {
  if(!replyTo && !(topicId > GENERAL_TOPIC)) {
    return;
  }

  return {
    _: 'messageReplyHeader',
    pFlags: {
      ...(topicId > GENERAL_TOPIC && {forum_topic: true}),
      ...(quoteText !== undefined && {quote: true})
    },
    reply_to_msg_id: replyTo ?? topicId,
    ...(replyTo && topicId > GENERAL_TOPIC && {reply_to_top_id: topicId}),
    ...(quoteText !== undefined && {quote_text: quoteText}),
    ...(quoteEntities?.length && {quote_entities: quoteEntities}),
    ...(quoteOffset !== undefined && {quote_offset: quoteOffset})
  };
}

export function topicView(world, viewerId, forum, topic) {
  const history = topicHistory(world, viewerId, forum, topic.id);
  const readInbox = topic.reads.get(viewerId) ?? 0;
  const fromOthers = history.filter((message) => message.fromId !== viewerId && !message.action);
  const readByOthers = Math.max(0, ...[...topic.reads].filter(([userId]) => userId !== viewerId).map(([, id]) => id));
  return {
    _: 'forumTopic',
    pFlags: {...(topic.creatorId === viewerId && {my: true})},
    id: topic.id,
    date: topic.date,
    peer: forum.peer,
    title: topic.title,
    icon_color: topic.iconColor,
    top_message: history[0]?.id ?? topic.id,
    read_inbox_max_id: readInbox,
    read_outbox_max_id: readByOthers,
    unread_count: fromOthers.filter((message) => message.id > readInbox).length,
    unread_mentions_count: 0,
    unread_reactions_count: 0,
    unread_poll_votes_count: 0,
    from_id: peerUser(topic.creatorId),
    notify_settings: {_: 'peerNotifySettings', pFlags: {}}
  };
}
