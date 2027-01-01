import {chatWithBob, openChat} from '../chat';
import {linkDiscussion} from '../../telegramApi/world/discussions';

it('M29: opens a channel discussion and posts a reply', async() => {
  let group, root;
  const {server, user} = await chatWithBob((world, alice, bob) => {
    const channel = world.addChannel({title: 'Bulletin', creator: bob, members: [alice]});
    group = world.addSupergroup({title: 'Readers', creator: bob, members: [alice]});
    root = linkDiscussion(world, world.send(bob.id, channel.peer, {text: 'New edition'}).message, group);
    world.send(bob.id, group.peer, {text: 'First comment', replyTo: root.id});
  });
  await openChat(user, 'Bulletin');
  await user.click('replies-element', '1 Comment');
  await user.see('.chat.active .bubble', 'First comment');
  await user.see('.chat.active .bubble', 'New edition');
  await user.type('.chat.active .input-message-input[data-peer-id]', 'Second comment');
  await user.click('.chat.active .btn-send');
  const {params} = await server.request('messages.sendMessage');
  expect(params.peer.channel_id).toBe(group.id);
  expect(params.reply_to.reply_to_msg_id).toBe(root.id);
  await user.see('.chat.active .bubble.is-sent', 'Second comment');
});
