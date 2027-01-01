import {setPrivacyRule} from '../../telegramApi/world/settings';
import {TelegramServer} from '../../telegramApi/server';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';

it('only shares a hidden number with the selected contact and saves a private note', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  setPrivacyRule(world, alice.id, 'privacyKeyPhoneNumber', [{_: 'privacyValueDisallowAll'}]);
  const contacts = ['Bob', 'Carol'].map((firstName) => world.addUser({firstName}));
  for(const contact of contacts) world.send(contact.id, peerUser(alice), {text: 'Hello'});
  const {user} = await boot({server, accounts: [alice]});

  for(const [index, contact] of contacts.entries()) {
    await openChat(user, contact.firstName);
    await user.click('.chat.active .chat-info .peer-title', contact.firstName);
    await user.click('[data-profile-action="more"]');
    await user.click('.profile-more-menu button', 'Add to contacts');
    await user.type('[data-testid=edit-contact-first-name]', contact.firstName + ' Smith');
    await user.type('[data-testid=edit-contact-note]', 'Book club');
    const toggle = '[data-testid=edit-contact-share-phone-switch]';
    await user.see(toggle);
    if(!index) await user.click(toggle);
    await user.click('[data-testid=edit-contact-save]');
    const {params} = await server.request('contacts.addContact', (p) => p.id.user_id === contact.id);
    expect(!!params.pFlags?.add_phone_privacy_exception).toBe(Boolean(index));
    const note = await server.request('contacts.updateContactNote', (p) => p.id.user_id === contact.id);
    expect(note.params.note.text).toBe('Book club');
    await user.gone('[data-testid=edit-contact-modal]');
    await user.see('.chat.active .chat-info .peer-title', contact.firstName + ' Smith');
  }
});
