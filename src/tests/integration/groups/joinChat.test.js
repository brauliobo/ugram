import {aliceWithContacts, openDialog} from './setup';
import {giveViewportHeight} from '../chatlist/helpers';
import {exportInvite, inviteView} from '../../telegramApi/world/invites';

it('previews and joins chats by invite or username with channel limit recovery', async() => {
  const {
    server,
    user,
    expiredLink,
    reqLink,
    joinGroup,
    joinLink,
    publicChan,
    inactiveChan
  } = await aliceWithContacts((world, {alice, bob}) => {
    const expiredGroup = world.addSupergroup({title: 'Expired Club', creator: bob});
    const expiredInvite = exportInvite(world, expiredGroup, bob.id, {
      title: 'Old invite',
      expireDate: world.now - 60
    });

    const reqGroup = world.addSupergroup({title: 'Book circle', creator: bob});
    reqGroup.about = 'Monthly reading';
    const reqInvite = exportInvite(world, reqGroup, bob.id, {title: 'Apply', requestNeeded: true});

    const joinGroup = world.addGroup({title: 'Hiking club', creator: bob});
    joinGroup.about = 'Trail maps';
    const joinInvite = exportInvite(world, joinGroup, bob.id, {permanent: true});

    const publicChan = world.addChannel({
      title: 'Tech Digest',
      creator: bob,
      username: 'tech_digest'
    });
    world.send(bob.id, publicChan.peer, {text: 'Issue #1'});

    const inactiveChan = world.addChannel({title: 'Inactive feed', creator: alice});
    inactiveChan.inactive = true;
    inactiveChan.inactiveDate = world.now - 86400 * 10;
    world.send(alice.id, inactiveChan.peer, {text: 'Old post'});
    world.maxChannels = 1;

    const expiredLink = inviteView(expiredInvite).link;
    const reqLink = inviteView(reqInvite).link;
    const joinLink = inviteView(joinInvite).link;
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: expiredLink});
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: reqLink});
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: joinLink});
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'https://t.me/tech_digest/1'});

    return {
      expiredLink,
      reqLink,
      joinGroup,
      joinLink,
      publicChan,
      inactiveChan
    };
  });
  giveViewportHeight();

  // 1. Expired invite link -> INVITE_HASH_EXPIRED toast
  await openDialog(user, 'Bob');
  await user.click('.chat.active .anchor-url', expiredLink.replace('https://', ''));
  const expiredReq = await server.request('messages.checkChatInvite');
  expect(expiredReq.error?.type).toBe('INVITE_HASH_EXPIRED');
  await user.see('.toast', 'expired');
  await user.click('body');
  await user.gone('.toast');

  // 2. Request-needed invite link -> preview popup -> INVITE_REQUEST_SENT toast
  await user.click('.chat.active .anchor-url', reqLink.replace('https://', ''));
  await user.see('.popup-join-chat-invite', 'Book circle');
  await user.see('.popup-join-chat-invite button', 'Request to Join');
  await user.click('.popup-join-chat-invite button', 'Request to Join');
  await user.gone('.popup-join-chat-invite');
  const reqJoin = await server.request('messages.importChatInvite', (params) => reqLink.endsWith(params.hash));
  expect(reqJoin.error?.type).toBe('INVITE_REQUEST_SENT');
  await user.see('.toast', 'Join request sent');
  await user.click('body');
  await user.gone('.toast');

  // 3. Valid invite link -> preview popup -> join group -> re-clicking opens directly (chatInviteAlready)
  await user.click('.chat.active .anchor-url', joinLink.replace('https://', ''));
  await user.see('.popup-join-chat-invite', 'Hiking club');
  await user.see('.popup-join-chat-invite', 'Trail maps');
  await user.click('.popup-join-chat-invite button', 'Join Group');
  await user.gone('.popup-join-chat-invite');
  await user.see('.chat.active .chat-info .peer-title', 'Hiking club');
  await user.see('.chatlist-chat', 'Hiking club');
  expect(joinGroup.members.has(server.world.users.keys().next().value)).toBe(true);

  await openDialog(user, 'Bob');
  await user.click('.chat.active .anchor-url', joinLink.replace('https://', ''));
  await server.request('messages.checkChatInvite', (params) => joinLink.endsWith(params.hash));
  await user.see('.chat.active .chat-info .peer-title', 'Hiking club');

  // 4. Open public channel via link -> join hits CHANNELS_TOO_MUCH -> leave inactive channel -> join succeeds
  await openDialog(user, 'Bob');
  await user.click('.chat.active .anchor-url', 't.me/tech_digest/1');
  await user.see('.chat.active .chat-info .peer-title', 'Tech Digest');
  await user.click('.chat.active .chat-input-control-button:not(.hide)', 'SUBSCRIBE');
  const tooMuchReq = await server.request('channels.joinChannel', (params) => params.channel.channel_id === publicChan.id);
  expect(tooMuchReq.error?.type).toBe('CHANNELS_TOO_MUCH');
  await server.request('channels.getInactiveChannels');
  await user.see('[data-testid="channels-too-much-popup-content"]', 'Inactive feed');
  await user.click('[data-testid="channels-too-much-popup-content"] .chatlist-chat', 'Inactive feed');
  await user.click('.popup button', 'Leave 1 community');
  await user.gone('[data-testid="channels-too-much-popup-content"]');
  await server.request('channels.leaveChannel', (params) => params.channel.channel_id === inactiveChan.id);
  await user.gone('.chatlist-chat', 'Inactive feed');
  await user.see('.chatlist-chat', 'Tech Digest');
  await user.see('.chat.active .bubble', 'Issue #1');
});
