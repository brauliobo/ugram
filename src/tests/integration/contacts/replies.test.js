import {chatWithBob, openChat, peerUser, chooseInMessageMenu} from '../chat';

it('blocks the sender of a reply and chooses what to delete and report', async() => {
  const {user, server, alice} = await chatWithBob((world, alice, bob) => {
    world.nextUserId = 1271266957;
    const replies = world.addUser({firstName: 'Replies'});
    const fwdFrom = {_: 'messageFwdHeader', pFlags: {}, date: world.now, from_id: peerUser(bob)};
    for(const text of ['Old reply', 'New reply']) world.send(replies.id, peerUser(alice), {text, fwdFrom});
  });
  await openChat(user, 'Replies');
  const [message] = server.world.history(alice.id, {_: 'peerUser', user_id: 1271266957});
  await chooseInMessageMenu(user, 'New reply', 'Block user');
  await user.click('.popup-peer label', 'Delete all replies');
  await user.click('.popup-peer .popup-button', 'Block user');
  const {params} = await server.request('contacts.blockFromReplies');
  expect(params.msg_id).toBe(message.id);
  expect(params.pFlags).toEqual({delete_message: true, report_spam: true});
  await user.see('.toast', 'blocked');
  expect(server.world.history(alice.id, message.peer).map((item) => item.message)).toEqual(['Old reply']);
  await user.see('.bubble', 'Old reply');
});
