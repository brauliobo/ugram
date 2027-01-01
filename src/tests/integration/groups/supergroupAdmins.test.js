import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, SHARED_MEDIA_TAB} from './setup';
import {rights} from '../../telegramApi/world/groups';

it('manages supergroup administrators, anti-spam, creator protection and admin errors', async() => {
  const {server, user, alice, bob, carol, hall} =
    await aliceWithContacts((world, {alice, bob, carol}) => {
      world.appConfig = {telegram_antispam_group_size_min: 3};
      const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob, carol]});
      hall.roles = new Map([
        [bob.id, {
          inviterId: alice.id,
          promotedBy: alice.id,
          date: world.now,
          adminRights: rights('chatAdminRights', ['delete_messages', 'pin_messages']),
          rank: 'Mod'
        }]
      ]);
      return {hall};
    });

  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-administrators"]');
  await user.see('[data-testid="chat-administrators-tab"][data-ready="true"]');

  // Toggle anti-spam on then off
  await user.see('[data-testid="chat-administrators-antispam"]');
  await user.click('[data-testid="chat-administrators-antispam-toggle"]');
  const antiSpamOnReq = await server.request('channels.toggleAntiSpam', (params) => params.channel.channel_id === hall.id && params.enabled === true);
  expect(antiSpamOnReq.params.enabled).toBe(true);
  await user.click('[data-testid="chat-administrators-antispam-toggle"]');
  const antiSpamOffReq = await server.request('channels.toggleAntiSpam', (params) => params.channel.channel_id === hall.id && params.enabled === false);
  expect(antiSpamOffReq.params.enabled).toBe(false);

  // Inspect creator (Alice) cannot be dismissed and rights cannot be revoked
  await user.click('.chat-administrators-container .chatlist-chat', 'Alice');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  const creatorDeleteInput = await user.see('[data-testid="user-permissions-field-deleteMessages"] input');
  expect(creatorDeleteInput.disabled).toBe(true);
  await user.gone('[data-testid="user-permissions-dismiss"]');
  window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
  await user.gone('[data-testid="user-permissions-tab"]');

  // Edit Bob's admin rights: fail with RIGHT_FORBIDDEN, then retry and succeed
  await user.click('.chat-administrators-container .chatlist-chat', 'Bob');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  await user.click('[data-testid="user-permissions-field-pinMessages"] input');
  server.failNext('channels.editAdmin', 'RIGHT_FORBIDDEN');
  await user.click('[data-testid="user-permissions-save"]');
  const failedEdit = await server.request('channels.editAdmin', (params) => params.channel.channel_id === hall.id && params.user_id.user_id === bob.id);
  expect(failedEdit.error?.type).toBe('RIGHT_FORBIDDEN');
  await user.see('[data-testid="user-permissions-save"]:not([disabled])');
  await user.click('[data-testid="user-permissions-save"]');
  await user.gone('[data-testid="user-permissions-tab"]');

  // Promote Carol: handle ADMINS_TOO_MUCH then succeed
  await user.click('[data-testid="chat-administrators-add"]');
  await user.see('[data-testid="pick-user-popup"]');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Carol');
  await user.gone('[data-testid="pick-user-popup"]');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  server.failNext('channels.editAdmin', 'ADMINS_TOO_MUCH');
  await user.click('[data-testid="user-permissions-save"]');
  const tooManyReq = await server.request('channels.editAdmin', (params) => params.channel.channel_id === hall.id && params.user_id.user_id === carol.id);
  expect(tooManyReq.error?.type).toBe('ADMINS_TOO_MUCH');
  await user.see('[data-testid="user-permissions-save"]:not([disabled])');
  await user.click('[data-testid="user-permissions-save"]');
  await user.gone('[data-testid="user-permissions-tab"]');
  await user.see('.chat-administrators-container .chatlist-chat', 'Carol');

  await closeSidebarTab(user, '[data-testid="chat-administrators-tab"]');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
});
