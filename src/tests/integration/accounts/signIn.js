import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';

export const PHONE = '+1 555 010 0001';

/** Alice, registered but not logged in on this device, with a message from Bob; the app starts logged out. */
export async function loggedOut(setUp = () => {}) {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  setUp(server, alice);
  const {user} = await boot({server});
  return {server, user, alice, bob};
}

/** The app opens on the QR code; the phone form is one click away. */
export async function choosePhone(user) {
  await user.click('#auth-flow-root button', 'phone number');
}

export async function submitPhone(user, phone) {
  await user.type('[data-testid=auth-phone-input]', phone);
  await user.click('[data-testid=auth-submit]');
}

export async function typeCode(user, code) {
  await user.type('[data-testid=auth-code-input]', code);
}

export async function seeChats(user) {
  await user.see('.chatlist-chat .peer-title', 'Bob');
  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');
}

export const paramsOf = (server, method) => server.requestsOf(method).map((request) => request.params);
