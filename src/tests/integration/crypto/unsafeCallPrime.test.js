import {CALL, chatWithPastCall} from '../live/call';
import {callsOf} from '../../telegramApi/world/calls';
import {DH_PRIME} from '../../telegramApi/world/callConstants';

it('does not ring when the server hands out an unsafe prime', async() => {
  const {server, user} = await chatWithPastCall();
  callsOf(server).prime = DH_PRIME + 6n;
  await user.click('.bubble-call');
  await server.request('messages.getDhConfig');
  await user.gone(CALL);
  expect(server.requestsOf('phone.requestCall')).toHaveLength(0);
});
