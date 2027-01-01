import {chatWithBob, peerUser} from '../chat';

it('updates the community badge when a listed user gains and loses a link', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  const row = `.chatlist-chat[data-peer-id="${bob.id}"]`;
  const badge = `${row} .community-child-badge`;
  await user.see(row, 'Hello Alice');
  await user.gone(badge);

  const community = server.world.addCommunity({
    title: 'Book club',
    creator: alice,
    collapsedInDialogs: false,
    linkedPeers: [{peer: peerUser(bob), visible: true}]
  });
  server.device(bob).send(alice, 'Joined');
  await user.see(row, 'Joined');
  await user.see(badge);

  community.linkedPeers = [];
  bob.linkedCommunityId = undefined;
  server.device(bob).send(alice, 'Left');
  await user.see(row, 'Left');
  await user.gone(badge);
});
