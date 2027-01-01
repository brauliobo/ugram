import {chatWithBob, openChat} from '../chat';
import {linkDiscussion} from '../../telegramApi/world/discussions';

it('M29: leaves the channel open when its discussion is private', async() => {
  const {user} = await chatWithBob((world, alice, bob) => {
    const channel = world.addChannel({title: 'Bulletin', creator: bob, members: [alice]});
    const closed = world.addSupergroup({title: 'Closed', creator: bob});
    linkDiscussion(world, world.send(bob.id, channel.peer, {text: 'Old news'}).message, closed);
  });
  await openChat(user, 'Bulletin');
  await user.click('replies-element', 'Leave a comment');
  await user.see('.toast', 'This group is no longer accessible.');
  await user.see('.chat.active .bubble', 'Old news');
  await user.see('.chat.active .chat-info', 'Bulletin');
});
