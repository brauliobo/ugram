import {boot} from '../app';
import {send} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {addTopic} from '../../telegramApi/world/topics';

it('keeps a sent message visible in its forum topic when the server answers immediately', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const forum = world.addSupergroup({title: 'Local club', creator: alice, members: [bob], forum: true});
  const {topic} = addTopic(world, forum, {title: 'Events', creator: bob});
  world.send(bob.id, forum.peer, {text: 'When do we meet?', topicId: topic.id});
  const {user} = await boot({server, accounts: [alice]});

  await user.click('.chatlist-chat .user-title', 'Local club');
  await user.click('.topics-container .chatlist-chat .user-title', 'Events');
  await user.see('.chat.active .bubble', 'When do we meet?');
  await send(user, 'Friday at noon');
  const {params} = await server.request('messages.sendMessage');
  expect(params.reply_to.reply_to_msg_id).toBe(topic.id);
  await user.see('.chat.active .bubble.is-out.is-sent', 'Friday at noon');
  await user.see('.topics-container .chatlist-chat .dialog-subtitle', 'Friday at noon');
});
