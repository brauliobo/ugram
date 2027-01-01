import {boot} from './app';
import {TelegramServer} from '../telegramApi/server';

it('loads paged community peer-link requests and shows total count and requested chats', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const general = world.addChannel({title: 'General', creator: alice});
  world.send(alice.id, general.peer, {text: 'Welcome'});
  const designGroup = world.addSupergroup({title: 'Design Team', creator: bob});
  const newsChannel = world.addChannel({title: 'Release News', creator: bob});

  world.addCommunity({
    title: 'Engineering Hub',
    creator: alice,
    linkedPeers: [{_: 'communityPeer', pFlags: {}, visible: true, peer: general.peer}],
    peerLinkRequestPageSize: 1,
    peerLinkRequests: [
      {peer: designGroup.peer, requestedById: bob.id},
      {peer: newsChannel.peer, requestedById: bob.id}
    ]
  });

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.chatlist-chat[data-community-dialog="true"]', 'Engineering Hub');
  await user.click('[data-testid="community-forum-more"]');
  await user.click('[data-testid="community-forum-edit"]');
  await user.click('[data-testid="community-edit-pending"]');

  await user.see('[data-testid="community-pending-requests-tab"][data-ready="true"]');
  await user.see('[data-testid="community-pending-rows"]', 'Design Team');
  await user.see('[data-testid="community-pending-rows"]', 'Release News');
  await user.see('[data-testid="community-pending-requests-tab"]', '2');

  const requests = server.requestsOf('communities.getPeerLinkRequests');
  expect(requests.map((req) => req.params.offset)).toEqual(['', '1']);
});
