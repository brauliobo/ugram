import '../live/browser';
import {chatWithBob, openChat, peerUser} from '../chat';
import {ConferencePeer} from '../live/conferencePeer';

it('declines an invitation, then joins a new conference and removes a participant', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  const host = new ConferencePeer(server, bob);
  await host.start();
  host.invite(alice);
  const invitation = server.world.history(alice.id, peerUser(bob))[0];
  await openChat(user, 'Bob');
  await user.click('.chat.active .anchor-decline-conference');
  expect((await server.request('phone.declineConferenceCallInvite')).params.msg_id).toBe(invitation.id);
  await user.gone('.chat.active .anchor-join-conference');
  host.destroy();

  const nextHost = new ConferencePeer(server, bob);
  await nextHost.start();
  nextHost.invite(alice);
  await user.click('.chat.active .anchor-join-conference');
  await server.request('phone.joinGroupCall');
  await user.click('.topbar-call-title');
  await user.click('.group-call-participant button[aria-label="Remove participant"]');
  await user.click('.popup-confirmation button', 'Remove participant');
  const removed = await server.request('phone.deleteConferenceCallParticipants');
  expect(removed.params.ids).toEqual([bob.id]);
  expect(removed.params.pFlags.kick).toBe(true);
  await user.gone('.group-call-participant', 'Bob');
  nextHost.destroy();
});
