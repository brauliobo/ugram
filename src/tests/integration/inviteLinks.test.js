import {boot} from './app';
import {openChat} from './chat';
import {TelegramServer} from '../telegramApi/server';
import {group as initGroup, rights} from '../telegramApi/world/groups';
import {exportInvite, inviteView} from '../telegramApi/world/invites';

it('lists admin invite counts, shows importers, edits a link, revokes it, and opens another admin invite list', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const dave = world.addUser({firstName: 'Dave', username: 'dave_dev', phone: '15550100004'});
  const chat = initGroup(world.addSupergroup({title: 'Dev Group', creator: alice, members: [bob, dave]}));
  chat.roles.set(bob.id, {
    inviterId: alice.id,
    date: world.now,
    adminRights: rights('chatAdminRights', ['invite_users'])
  });

  exportInvite(world, chat, alice.id, {permanent: true});
  const betaInvite = exportInvite(world, chat, alice.id, {title: 'Beta testers'});
  betaInvite.importers.push({userId: dave.id, date: world.now - 5});
  exportInvite(world, chat, bob.id, {title: 'Bob invite'});
  exportInvite(world, chat, carol.id, {title: 'Carol invite'});
  world.send(alice.id, chat.peer, {text: 'Welcome team'});

  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Dev Group');
  await user.click('.chat-info');
  await user.click('[data-testid="peer-profile-modal-edit"]');
  await user.click('[data-testid="edit-peer-invite-links"]');

  await user.see('[data-testid="chat-invite-links-tab"][data-ready="true"]');
  await user.see(`[data-testid="chat-invite-link-row-${inviteView(betaInvite).link}"]`, 'Beta testers');
  await user.see(`[data-testid="chat-invite-links-admin-${bob.id}"]`, 'Bob');
  await user.see(`[data-testid="chat-invite-links-admin-${bob.id}"]`, '1');
  await user.see(`[data-testid="chat-invite-links-admin-${carol.id}"]`, 'Carol');
  await user.see(`[data-testid="chat-invite-links-admin-${carol.id}"]`, '1');

  await user.click(`[data-testid="chat-invite-link-row-${inviteView(betaInvite).link}"]`);
  await user.see('[data-testid="chat-invite-link-tab"]');
  await user.see('[data-testid="chat-invite-link-admin"]', 'Alice');
  await user.see(`[data-testid="chat-invite-importer-${dave.id}"]`, 'Dave');
  await user.click('.sidebar-left-tab-active .sidebar-close-button, .chat-invite-link-container .sidebar-close-button');

  await user.click(`[data-testid="chat-invite-link-row-${inviteView(betaInvite).link}"] + .ds-row__actions [data-testid="chat-invite-link-edit"]`);
  await user.see('[data-testid="edit-chat-invite-link-tab"][data-ready="true"]');
  await user.type('[data-testid="edit-chat-invite-link-title"]', 'Early access');
  await user.click('[data-testid="edit-chat-invite-link-save"]');

  const editReq = await server.request('messages.editExportedChatInvite', (params) => params.title === 'Early access');
  expect(editReq.params.link).toBe(inviteView(betaInvite).link);

  await user.click(`[data-testid="chat-invite-link-row-${inviteView(betaInvite).link}"] + .ds-row__actions [data-testid="chat-invite-link-revoke"]`);
  await user.see(`[data-testid="chat-invite-link-revoked-${inviteView(betaInvite).link}"]`);

  await user.click(`[data-testid="chat-invite-links-admin-${bob.id}"]`);
  await user.see('[data-testid="chat-invite-links-primary"]', 'Bob invite');
});
