import {chatWithBob, chooseInMessageMenu, openChat} from '../chat';

it('shows public destinations in post statistics and opens the forwarded post', async() => {
  let post;
  const {user, server} = await chatWithBob((world, alice, bob) => {
    const source = world.addChannel({title: 'Bulletin', creator: alice, username: 'bulletin'});
    post = world.send(alice.id, source.peer, {text: 'Event schedule'}).message;
    const fwdFrom = {_: 'messageFwdHeader', pFlags: {}, date: post.date, from_id: source.peer, channel_post: post.id};
    const target = world.addChannel({title: 'Community news', creator: bob, members: [alice], username: 'communitynews'});
    world.send(bob.id, target.peer, {text: post.message, fwdFrom});
  });
  await openChat(user, 'Bulletin');
  await chooseInMessageMenu(user, 'Event schedule', 'View Statistics');
  await user.see('.statistics-container', 'Public Shares');
  await user.click('.statistics-top-row', 'Community news');
  expect((await server.request('stats.getMessagePublicForwards')).params.msg_id).toBe(post.id);
  await user.see('.chat.active .topbar', 'Community news');
});
