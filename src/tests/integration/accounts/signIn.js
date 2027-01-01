import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {twoStepPassword} from '../../telegramApi/world/srp';

export const PHONE = '+1 555 010 0001';

/** Alice, registered but not logged in on this device, with a message from Bob; the app starts logged out. */
export async function loggedOut(setUp = () => {}, createDataCenter) {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  setUp(server, alice);
  const {user} = await boot({server, dataCenter: createDataCenter?.(server)});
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

/** Alice protects her account with a two-step password; signs in up to the password card. */
export async function passwordCard(options) {
  const app = await loggedOut((server, alice) => {
    alice.password = twoStepPassword('correct horse', options);
  });
  await choosePhone(app.user);
  await submitPhone(app.user, PHONE);
  await typeCode(app.user, '12345');
  await app.user.see('[data-testid=auth-password-card]');
  return app;
}

export async function submitPassword(user, password) {
  await user.type('[data-testid=auth-password-input]', password);
  await user.click('[data-testid=auth-password-submit]:not([disabled])');
}
