import {aliceWithContacts} from '../groups/setup';
import {openPrivacy} from '../content/privacy';

it('saves close friends, hides stories and edits the regular block list independently', async() => {
  const {user, server, bob, carol} = await aliceWithContacts();
  await openPrivacy(user);
  const picker = '[data-testid="pick-user-popup"]';
  async function edit(title, name) {
    await user.click('[data-testid="contact-privacy"] button', title);
    await user.click(picker + ' .chatlist-chat', name);
    await user.click(picker + ' .popup-footer-button', 'Save');
    await user.gone(picker);
  }

  await edit('Close Friends', 'Bob');
  expect((await server.request('contacts.editCloseFriends')).params.id).toEqual([bob.id]);
  await edit('Hide My Stories From', 'Bob');
  await edit('Edit Blocked Users', 'Carol');
  await user.see('[data-testid="privacy-row-blocked-users"]', '1 user');
  await edit('Close Friends', 'Bob');
  expect(server.requestsOf('contacts.editCloseFriends')[1].params.id).toEqual([]);
  await edit('Hide My Stories From', 'Bob');
  const calls = server.requestsOf('contacts.setBlocked').map(({params}) => params);
  expect(calls[0]).toMatchObject({pFlags: {my_stories_from: true}, id: [{user_id: bob.id}], limit: 1});
  expect(calls[1].id[0].user_id).toBe(carol.id);
  expect(calls[1].pFlags?.my_stories_from).toBeFalsy();
  expect(calls[2]).toMatchObject({pFlags: {my_stories_from: true}, id: [], limit: 1});
});
