import {chatWithBob, openChat, send} from './chat';

it('sends plain text, fenced JSON and an oversized word without losing content', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');

  await send(user, 'Hi Bob');

  await user.see('.bubble.is-out.is-sent .translatable-message', 'Hi Bob');
  await user.see('.chatlist-chat .dialog-subtitle', 'Hi Bob');
  const request = await server.request('messages.sendMessage');
  expect(request.params).toMatchObject({message: 'Hi Bob', peer: {user_id: bob.id}});
  expect(server.world.history(bob.id, {_: 'peerUser', user_id: alice.id})[0].message).toBe('Hi Bob');

  const json = '{\n  "value": 42\n}';
  await send(user, '```' + json + '\n```');
  const code = await server.request('messages.sendMessage', ({message}) => message.includes('value'));
  expect(code.params.message).toBe(json);
  expect(code.params.entities).toMatchObject([{_: 'messageEntityPre', offset: 0, length: json.length, language: ''}]);

  const longText = 'x'.repeat(4100) + ' remaining words';
  await send(user, longText);
  await server.request('messages.sendMessage', ({message}) => message.endsWith('remaining words'));
  const parts = server.requestsOf('messages.sendMessage').slice(2).map(({params}) => params.message);
  expect(parts).toHaveLength(2);
  expect(parts[0].length).toBeLessThanOrEqual(4096);
  expect(parts.join('')).toBe(longText);
});
