import {checkPassword} from '../world/srp';
import {chatOf, userIdOf} from './messagesGroups';
import {group, publishParticipants} from '../world/groups';

export default {
  'messages.getFutureChatCreatorAfterLeave'({peer}, context) {
    const {world, me, error} = context;
    const chat = chatOf(context, peer);
    if(chat.creatorId !== me) {
      throw error('CHAT_CREATOR_REQUIRED');
    }
    const candidateId = [...chat.members].find((id) => id !== me);
    if(!candidateId) {
      throw error('CHAT_NOT_MODIFIED');
    }
    return world.userView(me, candidateId);
  },

  'messages.editChatCreator'({peer, user_id, password}, context) {
    const {world, me, session, server, error} = context;
    const chat = chatOf(context, peer);
    if(chat.creatorId !== me) {
      throw error('CHAT_CREATOR_REQUIRED');
    }
    const user = world.users.get(me);
    if(user?.password) {
      checkPassword(session, user.password, password, error);
    }
    const targetId = userIdOf(context, user_id);
    if(!chat.members.has(targetId)) {
      throw error('USER_NOT_PARTICIPANT');
    }
    chat.creatorId = targetId;
    const updates = chat.kind === 'group' ? [publishParticipants(world, chat)] : [{_: 'updateChannel', channel_id: chat.id}];
    return server.updates(me, updates);
  },

  'messages.deleteChatUser'({chat_id, user_id}, context) {
    const {world, me, server, error} = context;
    const chat = group(world.chats.get(chat_id));
    if(!chat || chat.kind !== 'group' || !chat.members.has(me)) {
      throw error('CHAT_ID_INVALID');
    }
    const targetId = userIdOf(context, user_id);
    chat.members.delete(targetId);
    const updates = [publishParticipants(world, chat)];
    return server.updates(me, updates);
  }
};
