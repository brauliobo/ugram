import {deleteEphemeral, editEphemeral, ephemeralMessages, sendEphemeral} from '../world/ephemeral';

function addressedMessage({peer, id, receiver_id}, {me, world, error}) {
  const target = world.peerFromInput(me, peer, error);
  const message = ephemeralMessages(world, me, target).get(id);
  if(!message || (receiver_id && world.peerFromInput(me, receiver_id, error).user_id !== message.receiver_id)) {
    throw error('MESSAGE_ID_INVALID');
  }
  return message;
}

export default {
  'ephemeral.sendMessage'({peer, receiver_id, message, entities}, {world, me, server, error}) {
    const target = world.peerFromInput(me, peer, error);
    const receiver = world.peerFromInput(me, receiver_id, error).user_id;
    const group = world.chats.get(target.channel_id ?? target.chat_id);
    if(!group.members.has(me) || !group.members.has(receiver)) throw error('CHAT_WRITE_FORBIDDEN');
    const update = sendEphemeral(world, me, target, me, receiver, message, {entities});
    return server.updates(me, [update]);
  },

  'ephemeral.editMessage'(params, context) {
    const {peer_id, id} = addressedMessage(params, context);
    const {world, me, server} = context;
    return server.updates(me, [editEphemeral(world, me, peer_id, id, params.message)]);
  },

  'ephemeral.deleteMessage'(params, context) {
    const {peer_id, id} = addressedMessage(params, context);
    deleteEphemeral(context.world, context.me, peer_id, id);
    return true;
  },

  'ephemeral.getCallbackAnswer'(params, context) {
    const message = addressedMessage(params, context);
    return context.world.botCallbackAnswers({message, data: params.data, me: context.me});
  },

  'ephemeral.reportMessage'(params, context) {
    const message = addressedMessage(params, context);
    const {reports} = context.world.account(context.me);
    reports.push({message, option: params.option, reason: params.message});
    return {_: 'reportResultReported'};
  }
};
