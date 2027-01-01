import {chatWithBob, openChat, send} from '../chat';
import {all, texts} from '../user';

const messages = () => texts('.bubbles-inner .bubble .translatable-message').map((text) => text.replace(/\d\d:\d\d.*$/, ''));

it('shows every message of a chat once when the user comes back to it', async() => {
  let carol;
  const {server, user, alice, bob} = await chatWithBob((world, alice) => {
    carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
    world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Carol here'});
  });

  await openChat(user, 'Bob');
  await send(user, 'Hi Bob');
  await user.see('.bubble.is-out.is-sent', 'Hi Bob');
  await user.click('.chatlist-chat', 'Carol');
  await user.see('.bubble .translatable-message', 'Carol here');

  await user.click('.chatlist-chat', 'Bob');
  await user.see('.bubble .translatable-message', 'Hi Bob');
  expect(all('.bubble .translatable-message', 'Carol here')).toHaveLength(0);
  expect(messages()).toEqual(['Hello Alice', 'Hi Bob']);

  server.device(bob).send({peer: {_: 'peerUser', user_id: alice.id}}, 'And again');
  await user.click('.chatlist-chat', 'Carol');
  await user.see('.bubble .translatable-message', 'Carol here');
  await user.click('.chatlist-chat', 'Bob');
  await user.see('.bubble .translatable-message', 'And again');
  expect(messages()).toEqual(['Hello Alice', 'Hi Bob', 'And again']);
});
