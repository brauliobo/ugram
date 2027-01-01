import {loggedOut} from '../accounts/signIn';
import {DataCenter} from '../../telegramApi/mtproto/dataCenter';

/** The data centre spoils its first key exchange; the app must drop it after `steps` and log in with a second one. */
export async function refusesKeyExchange(tamper, steps) {
  let dc;
  const {server, user} = await loggedOut(undefined, (server) => dc = new DataCenter(server, {tamper}));
  await user.see('[data-testid=auth-sign-qr-card]');
  const request = await server.request('auth.exportLoginToken');
  expect(dc.keys.has(request.session.authKey)).toBe(true);
  expect(server.sessions.has(dc.rejectedId)).toBe(false);
  const [refused] = dc.exchanges;
  expect(refused.steps).toEqual(steps);
  expect(dc.exchanges.filter(({dcId}) => dcId === refused.dcId)).toHaveLength(2);
  await user.see('[data-testid=auth-sign-qr-card] canvas');
}
