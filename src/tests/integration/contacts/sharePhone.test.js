import {chatWithBob, openChat, peerUser} from '../chat';
import {peerKey} from '../../telegramApi/world/entities';
import {setPeerSettings} from '../../telegramApi/world/contacts';

it('shares my number only after confirming the contact request', async() => {
  const {user, server, bob} = await chatWithBob((world, alice, bob) => {
    setPeerSettings(world, alice.id, peerKey(peerUser(bob)), {share_contact: true});
  });
  await openChat(user, 'Bob');
  await user.click('.pinned-actions-button', 'Share My Phone Number');
  await user.see('.popup-peer', 'Share your phone number with Bob?');
  expect(server.requestsOf('contacts.acceptContact')).toHaveLength(0);
  await user.click('.popup-button', 'Share My Phone Number');
  expect((await server.request('contacts.acceptContact')).params.id.user_id).toBe(bob.id);
  await user.see('.pinned-actions-buttons.hide');
});
