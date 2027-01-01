import './browser';
import {chatWithBob, openChat} from '../chat';
import {ConferencePeer} from './conferencePeer';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice leaves the conference when a member without the right to remove people rewrites it', async() => {
  let carol;
  const {server, user, alice, bob} = await chatWithBob((world) => {
    carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  });
  const bobPeer = new ConferencePeer(server, bob);
  const call = await bobPeer.start();
  const carolPeer = new ConferencePeer(server, carol);
  await carolPeer.join(call, {canRemoveUsers: false});
  await bobPeer.sync();
  bobPeer.invite(alice);

  await openChat(user, 'Bob');
  await user.click('.chat.active .anchor-join-conference');
  await server.request('phone.joinGroupCall');
  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} p[role="status"]`, '3 participants');
  await carolPeer.sync();

  await carolPeer.submitRemoval(bob);
  await server.request('phone.leaveGroupCall', ({call: {id}}) => String(id) === String(call.id));
  await user.gone(GROUP_CALL);

  bobPeer.destroy();
  carolPeer.destroy();
});
