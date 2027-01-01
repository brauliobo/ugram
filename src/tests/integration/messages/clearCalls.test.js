import {openCallsTab, pastCall, withBob} from '../live/call';

it('clears calls for everyone after confirmation and leaves the chat intact', async() => {
  const {user, server, bob} = await withBob((world, alice, bob) => {
    pastCall(world, bob, alice, {duration: 65});
    pastCall(world, alice, bob, {reason: 'Missed'});
  });
  await openCallsTab(user);
  await user.click('[data-testid="clear-call-history"]');
  await user.click('.popup-confirmation label', 'Also delete for everyone');
  await user.click('.popup-confirmation .popup-button', 'Clear history');
  await user.see('[data-testid="calls-empty"]');
  expect((await server.request('messages.deletePhoneCallHistory')).params.pFlags.revoke).toBe(true);
  expect(server.world.account(bob.id).messages.map((message) => message.message)).toEqual(['Hello Alice']);
});
