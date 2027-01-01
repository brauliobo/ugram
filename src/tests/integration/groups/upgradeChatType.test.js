import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, SHARED_MEDIA_TAB} from './setup';

it('upgrades a basic group from ChatTypeTab with inputChannelEmpty check, prehistory and public limit retry', async() => {
  const {server, user, club, hall} =
    await aliceWithContacts((world, {alice, bob}) => {
      const club = world.addGroup({title: 'Book club', creator: alice, members: [bob]});
      const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
      return {club, hall};
    });

  // 1. Private supergroup: toggle prehistory hidden & retry CHANNELS_ADMIN_PUBLIC_TOO_MUCH
  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-history"]');
  const preHistReq = await server.request('channels.togglePreHistoryHidden', (params) => params.channel.channel_id === hall.id);
  expect(preHistReq.params.enabled).toBe(true);

  await user.click('[data-testid="edit-peer-type"]');
  await user.see('[data-testid="chat-type-tab"][data-ready="true"]');
  await user.click('[data-testid="chat-type-public"]');
  await user.type('[data-testid="chat-type-username"]', 'town_hall_pub');
  await server.request('channels.checkUsername', (params) => params.username === 'town_hall_pub');
  await user.see('[data-testid="chat-type-username-status"]', 'available');

  server.failNext('channels.updateUsername', 'CHANNELS_ADMIN_PUBLIC_TOO_MUCH');
  await user.click('[data-testid="chat-type-apply"]:not(.hide)');
  const failedPubReq = await server.request(
    'channels.updateUsername',
    (params) => params.channel.channel_id === hall.id && params.username === 'town_hall_pub'
  );
  expect(failedPubReq.error?.type).toBe('CHANNELS_ADMIN_PUBLIC_TOO_MUCH');
  await user.see('.toast');
  await user.click('body');
  await user.gone('.toast');
  await user.see('[data-testid="chat-type-apply"]:not(.hide):not([disabled])');
  await user.click('[data-testid="chat-type-apply"]:not(.hide)');
  await user.gone('[data-testid="chat-type-tab"]');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
  const okHallPubReq = server.requestsOf('channels.updateUsername')
  .find((req) => req.params.channel.channel_id === hall.id && req.params.username === 'town_hall_pub' && !req.error);
  expect(okHallPubReq?.params.username).toBe('town_hall_pub');

  // 2. Basic group: checkUsername sends inputChannelEmpty before confirming upgrade + migrateChat + updateUsername + toggleJoinRequest
  await openDialog(user, 'Book club');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-type"]');
  await user.see('[data-testid="chat-type-tab"][data-ready="true"]');
  await user.click('[data-testid="chat-type-public"]');
  await user.type('[data-testid="chat-type-username"]', 'book_club_pub');
  const preCheckReq = await server.request(
    'channels.checkUsername',
    (params) => params.username === 'book_club_pub'
  );
  expect(preCheckReq.params.channel._).toBe('inputChannelEmpty');
  await user.see('[data-testid="chat-type-username-status"]', 'available');

  await user.click('[data-testid="chat-type-join-request"]');
  await user.click('[data-testid="chat-type-apply"]:not(.hide)');
  await user.see('.popup-peer');
  await user.click('.popup-peer button', 'Upgrade');
  await user.gone('.popup-peer');

  const migrateReq = await server.request('messages.migrateChat', (params) => params.chat_id === club.id);
  expect(migrateReq.params.chat_id).toBe(club.id);
  await user.gone('[data-testid="chat-type-tab"]');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
  const okClubPubReq = server.requestsOf('channels.updateUsername')
  .find((req) => req.params.username === 'book_club_pub' && !req.error);
  expect(okClubPubReq?.params.username).toBe('book_club_pub');
  const joinReq = server.requestsOf('channels.toggleJoinRequest').at(-1);
  expect(joinReq?.params.enabled).toBe(true);
});
