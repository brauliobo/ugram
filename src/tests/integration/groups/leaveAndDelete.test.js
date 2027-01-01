import {aliceWithContacts} from './setup';
import {giveViewportHeight} from '../chatlist/helpers';

it('leaves and deletes groups and channels, showing creator leave ownership warning', async() => {
  const {
    server,
    world,
    user,
    publicChan,
    memberBasic,
    ownedSupergroup,
    ownedBasic
  } = await aliceWithContacts((world, {alice, bob}) => {
    const publicChan = world.addChannel({
      title: 'Tech Digest',
      creator: bob,
      members: [alice],
      username: 'tech_digest'
    });
    world.send(bob.id, publicChan.peer, {text: 'Issue #1'});

    const memberBasic = world.addGroup({title: 'Old crew', creator: bob, members: [alice]});
    world.send(bob.id, memberBasic.peer, {text: 'Old crew news'});

    const ownedSupergroup = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
    world.send(alice.id, ownedSupergroup.peer, {text: 'Hall announcement'});

    const ownedBasic = world.addGroup({title: 'Study hall', creator: alice, members: [bob]});
    world.send(alice.id, ownedBasic.peer, {text: 'Study notes'});

    return {publicChan, memberBasic, ownedSupergroup, ownedBasic};
  });
  giveViewportHeight();

  // 1. Leave joined channel via context menu: failNext shows error and keeps chat; retry succeeds
  server.failNext('channels.leaveChannel', 'CHANNEL_INVALID');
  await user.contextMenu('.chatlist-chat', 'Tech Digest');
  await user.click('.btn-menu.active .btn-menu-item.danger');
  await user.see('[data-testid="delete-dialog-popup"]', 'leave Tech Digest');
  await user.click('[data-testid="delete-dialog-popup"] button', 'Leave Channel');
  const failedLeave = await server.request('channels.leaveChannel', (params) => params.channel.channel_id === publicChan.id);
  expect(failedLeave.error?.type).toBe('CHANNEL_INVALID');
  await user.see('[data-testid="delete-dialog-popup"]', 'CHANNEL_INVALID');
  await user.see('.chatlist-chat', 'Tech Digest');

  await user.click('[data-testid="delete-dialog-popup"] button', 'Leave Channel');
  await user.gone('[data-testid="delete-dialog-popup"]');
  await user.gone('.chatlist-chat', 'Tech Digest');

  // 2. Non-creator leaves basic group -> deleteChatUser(me) + deleteHistory (former member addresses inputPeerChat)
  const aliceId = server.world.users.keys().next().value;
  await user.contextMenu('.chatlist-chat', 'Old crew');
  await user.click('.btn-menu.active .btn-menu-item.danger');
  await user.see('[data-testid="delete-dialog-popup"]', 'Old crew');
  await user.click('[data-testid="delete-dialog-popup"] button.danger');
  await user.gone('[data-testid="delete-dialog-popup"]');
  await server.request(
    'messages.deleteChatUser',
    (params) => params.chat_id === memberBasic.id && (params.user_id._ === 'inputUserSelf' || params.user_id.user_id === aliceId)
  );
  await server.request('messages.deleteHistory', (params) => params.peer.chat_id === memberBasic.id);
  await user.gone('.chatlist-chat', 'Old crew');
  expect(world.history(aliceId, memberBasic.peer)).toHaveLength(0);

  // 3. Creator leave warning (messages.getFutureChatCreatorAfterLeave) then cancel picker keeps chat without requests
  await user.contextMenu('.chatlist-chat', 'Town hall');
  await user.click('.btn-menu.active .btn-menu-item.danger');
  await user.see('[data-testid="delete-dialog-popup"]');
  await user.click('[data-testid="delete-dialog-popup"] button.danger');
  const futureOwnerReq = await server.request(
    'messages.getFutureChatCreatorAfterLeave',
    (params) => params.peer.channel_id === ownedSupergroup.id
  );
  expect(futureOwnerReq.params.peer.channel_id).toBe(ownedSupergroup.id);
  await user.see('[data-testid="pick-user-popup"]', 'Select a new owner');
  await user.see('[data-testid="pick-user-popup"] .chatlist-chat', 'Bob');
  await user.click('[data-testid="pick-user-popup"] .popup-close');
  await user.gone('[data-testid="pick-user-popup"]');
  await user.see('[data-testid="delete-dialog-popup"][aria-busy="false"]');
  await user.click('[data-testid="delete-dialog-popup"] button.is-cancel');
  await user.gone('[data-testid="delete-dialog-popup"]');
  await user.see('.chatlist-chat', 'Town hall');
  expect(server.requestsOf('messages.deleteHistory').some((req) => req.params.peer.channel_id === ownedSupergroup.id)).toBe(false);
  expect(server.requestsOf('channels.leaveChannel').some((req) => req.params.channel.channel_id === ownedSupergroup.id)).toBe(false);

  await user.contextMenu('.chatlist-chat', 'Town hall');
  await user.click('.btn-menu.active .btn-menu-item.danger');
  await user.see('[data-testid="delete-dialog-popup"]');
  await user.click('[data-testid="delete-dialog-popup"] .popup-native-choice');
  await user.click('[data-testid="delete-dialog-popup"] button.danger');
  await user.gone('[data-testid="delete-dialog-popup"]');
  await server.request('channels.deleteChannel', (params) => params.channel.channel_id === ownedSupergroup.id);
  await user.gone('.chatlist-chat', 'Town hall');

  await user.contextMenu('.chatlist-chat', 'Study hall');
  await user.click('.btn-menu.active .btn-menu-item.danger');
  await user.see('[data-testid="delete-dialog-popup"]');
  await user.click('[data-testid="delete-dialog-popup"] .popup-native-choice');
  await user.click('[data-testid="delete-dialog-popup"] button.danger');
  await user.gone('[data-testid="delete-dialog-popup"]');
  await server.request('messages.deleteChat', (params) => params.chat_id === ownedBasic.id);
  await user.gone('.chatlist-chat', 'Study hall');
});
