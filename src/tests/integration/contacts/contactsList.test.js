import {aliceWithContacts, startNewChat} from '../groups/setup';

it('lists, searches, and deletes contacts with live list updates', async() => {
  const {server, user, bob} = await aliceWithContacts();

  await startNewChat(user, 'New Private Chat');

  await user.see('#contacts-container .chatlist-chat', 'Bob');
  await user.see('#contacts-container .chatlist-chat', 'Carol');
  await user.see('#contacts-container .chatlist-chat', 'Dave');

  await user.type('#contacts-container input[aria-label="Search contacts"]', 'Bo');
  await user.gone('#contacts-container .chatlist-chat', 'Carol');
  await user.see('#contacts-container .chatlist-chat', 'Bob');

  await user.type('#contacts-container input[aria-label="Search contacts"]', '');
  await user.see('#contacts-container .chatlist-chat', 'Carol');

  await user.click('#contacts-container .chatlist-chat', 'Bob');
  await user.see('.chat.active .chat-info .peer-title', 'Bob');
  await user.click('.chat.active .chat-info .peer-title');
  await user.see('[data-testid="peer-profile-modal-edit"]');
  await user.click('[data-testid="peer-profile-modal-edit"]');
  await user.see('[data-testid="edit-contact-delete"]');
  await user.click('[data-testid="edit-contact-delete"]');
  await user.see('.popup-peer .popup-button', 'Delete');
  await user.click('.popup-peer .popup-button', 'Delete');

  const del = await server.request('contacts.deleteContacts');
  expect(del.params.id.map((input) => input.user_id)).toEqual([bob.id]);
  await user.gone('#contacts-container .chatlist-chat', 'Bob');
});
