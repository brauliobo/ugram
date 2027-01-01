import {chatWithBob, openChat, peerUser} from '../chat';
import {settingsState} from '../../telegramApi/world/settings';

it('opens a profile from a temporary link without adding the user', async() => {
  const url = 'https://t.me/contact/example';
  const {user, server} = await chatWithBob((world, alice, bob) => {
    const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
    settingsState(world, carol.id).contactToken = {_: 'exportedContactToken', url, expires: world.now + 900};
    world.send(bob.id, peerUser(alice), {text: url, entities: [{_: 'messageEntityUrl', offset: 0, length: url.length}]});
  });
  await openChat(user, 'Bob');
  await user.click('.bubble a', url);
  expect((await server.request('contacts.importContactToken')).params.token).toBe('example');
  await user.see('[data-testid="peer-profile-modal"]', 'Carol');
  expect(server.requestsOf('contacts.addContact')).toHaveLength(0);
});
