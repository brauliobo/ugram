import {aliceWithContacts} from '../groups/setup';
import {openPrivacy} from '../content/privacy';

it('confirms clearing frequent suggestions and deleting synced contacts', async() => {
  const {user, server, alice} = await aliceWithContacts((world, {alice}) => {
    alice.savedContacts = [{_: 'savedPhoneContact', first_name: 'Erin', last_name: '', phone: '15550100005', date: world.now}];
  });
  await openPrivacy(user);
  const toggle = '[data-testid="contact-privacy"] input';
  await user.click(toggle + ':checked');
  await user.click('.popup-button', 'Disable');
  expect((await server.request('contacts.toggleTopPeers')).params.enabled).toBe(false);
  await user.click(toggle + ':not(:checked):enabled');
  await server.request('contacts.toggleTopPeers', ({enabled}) => enabled);
  await user.click('[data-testid="contact-privacy"] button:enabled', 'Delete Synced Contacts');
  await server.request('contacts.getContactIDs');
  await user.see('.popup-peer', 'Delete all 4 synced contacts');
  expect(server.requestsOf('contacts.resetSaved')).toHaveLength(0);
  await user.click('.popup-button', 'Delete');
  await server.request('contacts.resetSaved');
  expect((await server.request('contacts.deleteByPhones')).params.phones).toHaveLength(3);
  await user.see('.toast', 'Synced contacts deleted');
  expect(alice.contacts.size).toBe(0);
  expect(alice.savedContacts).toHaveLength(0);
});
