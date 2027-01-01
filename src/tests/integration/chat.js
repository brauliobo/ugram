import {boot} from './app';
import {texts} from './user';
import {TelegramServer} from '../telegramApi/server';

export const peerUser = (user) => ({_: 'peerUser', user_id: user.id});

/** Alice, already logged in, with one unread message from Bob. `history` adds to it before the app starts. */
export async function chatWithBob(history = () => {}) {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  server.world.send(bob.id, peerUser(alice), {text: 'Hello Alice'});
  history(server.world, alice, bob);
  const {user} = await boot({server, accounts: [alice]});
  return {server, user, alice, bob};
}

export async function openChat(user, name) {
  await user.see('.chatlist-chat', name);
  // Inside an import cycle Vite's module runner hands a second importer a half evaluated module,
  // where a browser makes it wait. Two chats opened in a row do that with this one.
  if(!process.env.UGRAM_INT_BUNDLE_DIR) {
    await import('@components/sidebarRight/tabs/sharedMedia');
  }
  await user.click('.chatlist-chat', name);
  await user.see('.bubble .translatable-message');
}

/** The open chat's messages in the order shown, without their time. */
export const messages = () => texts('.chat.active .bubble .translatable-message')
.map((text) => text.replace(/\d\d:\d\d.*$/, ''));

export async function send(user, text) {
  await user.type('.input-message-input[data-peer-id]', text);
  await user.click('.btn-send');
}

export async function chooseInMessageMenu(user, text, item) {
  await user.contextMenu('.bubble .translatable-message', text);
  await user.click('.chat-contextmenu.active .btn-menu-item', item);
}
