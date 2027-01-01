import {peerUser} from './entities';

export function sendTyping(world, fromUser, target, {cancel = false} = {}) {
  const action = {_: cancel ? 'sendMessageCancelAction' : 'sendMessageTypingAction'};
  if(target.peer) {
    const update = target.kind === 'group' ?
      {_: 'updateChatUserTyping', chat_id: target.id, from_id: peerUser(fromUser.id), action} :
      {_: 'updateChannelUserTyping', channel_id: target.id, from_id: peerUser(fromUser.id), action};
    target.members.forEach((userId) => userId !== fromUser.id && world.publish(userId, update));
    return;
  }

  world.publish(target.id, {_: 'updateUserTyping', user_id: fromUser.id, action});
}

export function renameUser(world, user, {firstName, lastName = '', username}, {viaUpdateUser = false} = {}) {
  user.firstName = firstName;
  user.lastName = lastName || undefined;
  if(username !== undefined) {
    user.username = username || undefined;
  }
  const update = viaUpdateUser ? {_: 'updateUser', user_id: user.id} : {
    _: 'updateUserName',
    user_id: user.id,
    first_name: user.firstName,
    last_name: user.lastName ?? '',
    usernames: user.username ? [{_: 'username', pFlags: {active: true}, username: user.username}] : []
  };
  world.accounts.forEach((_, accountId) => {
    accountId !== user.id && world.publish(accountId, update);
  });
}

export function kickFromChannel(world, chat, user) {
  chat.members.delete(user.id);
  chat.banned ??= new Map();
  chat.banned.set(user.id, {rights: {_: 'chatBannedRights', pFlags: {view_messages: true}, until_date: 0x7fffffff}});
}
