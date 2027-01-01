export function linkDiscussion(world, post, group) {
  const {message} = world.send(group.creatorId, group.peer, {
    text: post.message,
    fwdFrom: {_: 'messageFwdHeader', pFlags: {}, from_id: post.peer, channel_post: post.id, date: post.date}
  });
  const discussion = {peer: group.peer, rootId: message.id, reads: new Map()};
  post.discussion = message.discussion = discussion;
  return message;
}

export function comments(world, viewerId, {peer, rootId}) {
  return world.history(viewerId, peer).filter((message) => message.replyTo === rootId);
}

export function repliesView(world, viewerId, message) {
  const {discussion, post} = message;
  const {peer, reads} = discussion;
  const replies = comments(world, viewerId, discussion);
  return {
    _: 'messageReplies',
    pFlags: {comments: post},
    replies: replies.length,
    replies_pts: world.chats.get(peer.channel_id).pts,
    ...(post && {channel_id: peer.channel_id}),
    ...(replies.length && {max_id: replies[0].id}),
    ...(reads.has(viewerId) && {read_max_id: reads.get(viewerId)})
  };
}
