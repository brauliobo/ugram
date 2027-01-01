import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';

/** Alice, logged in, with Bob, Carol and Dave in her contacts. `prepare` adds chats and history. */
export async function aliceWithContacts(prepare = () => {}) {
  const server = new TelegramServer();
  const {world} = server;
  const [alice, bob, carol, dave] = ['Alice', 'Bob', 'Carol', 'Dave']
  .map((firstName, i) => world.addUser({firstName, phone: `1555010000${i + 1}`}));
  [bob, carol, dave].forEach((user) => {
    world.addContact(alice, user);
    world.addContact(user, alice);
  });
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  const extra = prepare(world, {alice, bob, carol, dave});
  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat', 'Bob');
  return {server, world, user, alice, bob, carol, dave, ...extra};
}

/** The entry `text` of the new chat button of the chat list. */
export async function startNewChat(user, text) {
  await user.click('.btn-new-menu');
  await user.click('.btn-menu.active .btn-menu-item', text);
}

/** Ticks people in the member picker and goes on. */
export async function pickMembers(user, ...names) {
  for(const name of names) {
    await user.click('[data-testid="add-members-tab"] .peer-selector-row', name);
  }
  await user.click('[data-testid="add-members-next"]');
}
