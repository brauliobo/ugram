import {CALL, press, seeSameEmoji, withBob} from './call';
import {openChat} from '../chat';
import {peerConnections} from '../../fakes/webrtc';
import {callsOf} from '../../telegramApi/world/calls';

test('Alice answers Bob, they mute themselves, and Bob hangs up', async() => {
  const {server, user, alice, bobPhone} = await withBob();
  callsOf(server).needDebug = true;

  bobPhone.ring(alice);
  await user.see(`${CALL} .call-title`, 'Bob');
  await press(user, 'Accept');
  await seeSameEmoji(user, bobPhone);
  await user.see(`${CALL} .call-subtitle`, '00:0');

  bobPhone.mute();
  await user.see(`${CALL} .call-party-state`, 'Bob');

  await press(user, 'Mute');
  await user.see(`${CALL} .call-button-text`, 'Unmute');
  await peerConnections.at(-1).channels[0].sent.next((data) => JSON.parse(data).muted === true);

  bobPhone.hangUp({duration: 65});
  await user.gone(CALL);
  const {params} = await server.request('phone.saveCallDebug');
  expect(JSON.parse(params.debug.data).call).toBe(bobPhone.call.id);

  await openChat(user, 'Bob');
  await user.see('.bubble-call-title', 'Incoming Call');
  await user.see('.bubble-call-subtitle', '1 minute, 5 seconds');
});
