import {gunzipSync} from 'node:zlib';
import {CALL, press, seeSameEmoji, withBob} from '../live/call';
import {callsOf} from '../../telegramApi/world/calls';

it('rates a completed call and sends the requested compressed connection log', async() => {
  const {server, user, alice, bobPhone} = await withBob();
  const calls = callsOf(server);
  calls.needDebug = calls.requestLog = calls.needRating = true;
  await user.see('.pinned-call.hide');
  bobPhone.ring(alice);
  await user.see(CALL);
  await press(user, 'Accept');
  await seeSameEmoji(user, bobPhone);
  await user.see(CALL + ' .call-subtitle', '00:0');
  await press(user, 'End');
  await user.gone(CALL);
  const popup = '[data-testid="call-rating"]';
  await user.click(popup + ' button[aria-label="2 / 5"]');
  await user.click(popup + ' label', 'Echo');
  await user.type(popup + ' textarea', 'Hard to hear');
  await user.click('[data-testid="send-call-rating"]');
  await user.gone(popup);
  expect((await server.request('phone.setCallRating')).params).toMatchObject({
    rating: 2, comment: 'Hard to hear #echo', peer: {id: Number(bobPhone.call.id)}
  });
  await server.request('phone.saveCallLog');
  const log = JSON.parse(gunzipSync(bobPhone.call.log).toString());
  expect(log.data.call).toBe(bobPhone.call.id);
  expect(log.states.length).toBeGreaterThan(0);
});
