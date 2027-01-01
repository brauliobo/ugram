import {chatWithBob, peerUser} from '../chat';
import {chooseChatMenu, seeChatUnread} from '../chatlist/helpers';

it('leaves history intact on cancel and lets Alice clear both copies of a private chat', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  const clear = () => chooseChatMenu(server, user, 'Bob', 'Clear history');
  await seeChatUnread(server, 'Bob', '1');
  await clear();
  await user.see('.popup-confirmation label', 'Also clear history for Bob');
  expect((await user.see('.popup-confirmation input')).checked).toBe(false);
  await user.click('.popup-confirmation button', 'Cancel');
  await user.gone('.popup-confirmation');
  await user.see('.chatlist-chat', 'Hello Alice');
  expect(server.requestsOf('messages.deleteHistory')).toHaveLength(0);

  await clear();
  await user.click('.popup-confirmation label', 'Also clear history for Bob');
  await user.click('.popup-confirmation button', 'Clear History');
  const {params} = await server.request('messages.deleteHistory');
  expect(params).toMatchObject({peer: {user_id: bob.id}, pFlags: {just_clear: true, revoke: true}});
  await user.gone('.chatlist-chat', 'Hello Alice');
  await seeChatUnread(server, 'Bob', '');
  expect(server.world.history(alice.id, peerUser(bob))).toMatchObject([{action: {_: 'messageActionHistoryClear'}}]);
  expect(server.world.history(bob.id, peerUser(alice))).toEqual([]);
});
