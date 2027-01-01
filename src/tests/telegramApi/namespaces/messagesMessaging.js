import {pinMessage, unpinAllMessages} from '../world/pins';

function peerOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error);
}

export default {
  'messages.getOnlines'({peer}, context) {
    const target = peerOf(context, peer);
    const chat = context.world.isChannel(target) ? context.world.chats.get(target.channel_id) : undefined;
    return {_: 'chatOnlines', onlines: chat ? chat.members.size : 1};
  },

  'messages.getMessageEditData'({peer, id}, context) {
    const target = peerOf(context, peer);
    const message = context.world.message(context.me, target, id);
    if(!message) {
      throw context.error('MESSAGE_ID_INVALID');
    }
    return {
      _: 'messages.messageEditData',
      pFlags: {...(message.media && {caption: true})}
    };
  },

  'messages.updatePinnedMessage'({peer, id, pFlags}, context) {
    const {world, me, server, error} = context;
    const target = peerOf(context, peer);
    const updates = pinMessage(world, me, target, id, {
      unpin: !!pFlags?.unpin,
      pmOneside: !!pFlags?.pm_oneside,
      error
    });
    return server.updates(me, updates);
  },

  'messages.unpinAllMessages'({peer, top_msg_id}, context) {
    const {world, me} = context;
    const target = peerOf(context, peer);
    const {pts, ptsCount} = unpinAllMessages(world, me, target, {topMsgId: top_msg_id});
    return {_: 'messages.affectedHistory', pts, pts_count: ptsCount, offset: 0};
  }
};
