import {deleteChannelMessages, recordAdminLog} from '../../telegramApi/world/adminLog';
import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal} from './setup';
import {all, until} from '../user';
import {messages, peerUser} from '../chat';
import {editChannelAdmin, rights} from '../../telegramApi/world/groups';

it('loads, expands, formats, filters, paginates and navigates admin recent actions', async() => {
  const {server, user, bob, hall} = await aliceWithContacts((world, {alice, bob, carol}) => {
    const hall = world.addSupergroup({
      title: 'Town hall',
      creator: alice,
      members: [bob, carol]
    });
    editChannelAdmin(world, hall, alice.id, bob.id, rights('chatAdminRights', ['delete_messages', 'ban_users', 'change_info']));
    const sent = world.send(bob.id, hall.peer, {text: 'Before edit'}).message;
    const removed = world.send(carol.id, hall.peer, {text: 'Deleted announcement'}).message;
    const pollMsg = {
      _: 'message',
      pFlags: {},
      id: 99,
      peer_id: hall.peer,
      from_id: peerUser(alice),
      date: world.now,
      message: '',
      media: {
        _: 'messageMediaPoll',
        poll: {
          _: 'poll',
          pFlags: {},
          id: '501',
          hash: '0',
          question: {_: 'textWithEntities', text: 'Vote', entities: []},
          answers: []
        },
        results: {_: 'pollResults', pFlags: {}}
      }
    };

    for(let i = 1; i <= 27; i++) {
      recordAdminLog(world, hall, alice.id, {
        _: 'channelAdminLogEventActionToggleInvites',
        new_value: i % 2 === 0
      });
    }
    recordAdminLog(world, hall, bob.id, {
      _: 'channelAdminLogEventActionToggleSlowMode',
      prev_value: 0,
      new_value: 120
    });
    recordAdminLog(world, hall, bob.id, {
      _: 'channelAdminLogEventActionExportedInviteEdit',
      prev_invite: {_: 'chatInviteExported', pFlags: {}, link: 'https://example.com/+invite_log', admin_id: bob.id, date: world.now},
      new_invite: {_: 'chatInviteExported', pFlags: {}, link: 'https://example.com/+invite_log', admin_id: bob.id, date: world.now}
    });
    recordAdminLog(world, hall, alice.id, {
      _: 'channelAdminLogEventActionDeleteMessage',
      message: pollMsg
    });
    recordAdminLog(world, hall, bob.id, {
      _: 'channelAdminLogEventActionParticipantToggleBan',
      prev_participant: {
        _: 'channelParticipantBanned',
        pFlags: {},
        peer: peerUser(carol),
        kicked_by: alice.id,
        date: world.now,
        banned_rights: rights('chatBannedRights', ['send_plain', 'send_media'], {until_date: 0x7fffffff})
      },
      new_participant: {
        _: 'channelParticipantBanned',
        pFlags: {},
        peer: peerUser(carol),
        kicked_by: bob.id,
        date: world.now,
        banned_rights: rights('chatBannedRights', ['send_media'], {until_date: 0x7fffffff})
      }
    });
    deleteChannelMessages(world, hall, alice.id, [removed.id]);
    const previous = world.messageView(alice.id, sent);
    world.edit(bob.id, hall.peer, sent.id, {
      text: 'Edited message',
      entities: [{_: 'messageEntityBold', offset: 0, length: 6}]
    });
    recordAdminLog(world, hall, bob.id, {
      _: 'channelAdminLogEventActionEditMessage',
      prev_message: previous,
      new_message: world.messageView(alice.id, sent)
    });
    world.edit(bob.id, hall.peer, sent.id, {text: 'Current post'});
    recordAdminLog(world, hall, alice.id, {
      _: 'channelAdminLogEventActionChangeTitle',
      prev_value: 'Old town',
      new_value: 'Town hall'
    });

    return {hall};
  });

  await openDialog(user, 'Town hall');
  await user.see('.chat.active .bubble', 'Current post');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-recent-actions"]');
  await user.see('[data-testid="admin-recent-actions-tab"][data-ready="true"]');

  const entry = '[data-testid="admin-recent-actions-log-entry"]';
  // 1. Page 1 renders 30 entries with formatted diffs, durations, invites & expand/collapse
  await until(server, '30 admin log entries', () => all(entry).length === 30);
  await user.see(entry, 'Old town');
  const edited = await user.see(entry, 'Edited message');
  expect(edited.textContent).toContain('Before edit');
  await user.see(entry, 'Deleted announcement');
  const permissions = await user.see(entry, 'Carol');
  expect(permissions.textContent).toContain('Bob');
  await user.see(entry, '2 minutes');
  await user.see(entry, 'https://example.com/+invite_log');

  const firstEntry = all(entry)[0];
  expect(firstEntry.getAttribute('data-expanded')).toBe('true');
  firstEntry.click();
  await until(server, 'first entry collapsed', () => firstEntry.getAttribute('data-expanded') === 'false');
  await user.click('[data-testid="admin-recent-actions-expand-all"]');
  await until(server, 'first entry re-expanded', () => all(entry)[0].getAttribute('data-expanded') === 'true');

  // 2. Navigation: open message preview & actor permissions, then return
  await user.click('[data-testid="admin-recent-actions-message-navigation"]');
  await user.see('.chat.active');
  await user.click('[data-testid="admin-recent-actions-actor"]', 'Bob');
  await user.see('[data-testid="user-permissions-tab"]');
  await closeSidebarTab(user, '[data-testid="user-permissions-tab"]');
  await user.see('[data-testid="admin-recent-actions-tab"]');

  // 3. Search + admin/type filters + reset
  await user.click('[data-testid="admin-recent-actions-filter"]');
  await user.see('[data-testid="admin-recent-actions-filters"]');
  await user.see(`[data-testid="admin-recent-actions-admin-${bob.id}"]`, 'Bob');
  await user.click('.admin-filter-row', 'Messages');
  await user.click('.admin-filter-expanded .admin-filter-row', 'Deleted messages');
  await user.type('[data-testid="admin-recent-actions-search"]', 'NoSuchActionMatch');
  await user.click(`[data-testid="admin-recent-actions-admin-${bob.id}"]`);
  await user.click('[data-testid="admin-recent-actions-apply"]');
  await user.see('[data-testid="admin-recent-actions-empty"]');
  const filteredReq = server.requestsOf('channels.getAdminLog').at(-1);
  expect(filteredReq.params.q).toBe('NoSuchActionMatch');
  expect(filteredReq.params.events_filter.pFlags.delete).toBeUndefined();
  expect(filteredReq.params.events_filter.pFlags.edit).toBe(true);
  expect(filteredReq.params.admins.map((u) => u.user_id)).not.toContain(bob.id);

  await user.click('[data-testid="admin-recent-actions-filter"]');
  await user.type('[data-testid="admin-recent-actions-search"]', '');
  await user.click('[data-testid="admin-recent-actions-apply"]');
  await user.see(entry, 'Old town');
  expect(all(entry, 'Edited message')).toHaveLength(0);
  expect(all(entry, 'Deleted announcement')).toHaveLength(0);

  await user.click('[data-testid="admin-recent-actions-filter"]');
  await user.click('[data-testid="admin-recent-actions-reset"]');
  await until(server, 'reset restores 30 entries', () => all(entry).length === 30);

  // 4. Pagination loads remaining entries when scrolled near bottom
  await user.scrollToEnd('#column-right .tabs-tab.active .scrollable');
  await server.request('channels.getAdminLog', (params) => params.channel.channel_id === hall.id && params.max_id && params.max_id !== '0');
  await until(server, 'all 35 entries after load more', () => all(entry).length === 35);

  // 5. Switch to Logs chat view
  await user.click('[data-testid="admin-recent-actions-view-chat"]');
  await user.gone('[data-testid="admin-recent-actions-tab"]');
  await user.see('.chat.active .bubbles-date-group .bubble.service', 'Town hall');
  await user.see('.chat.active .bubble', 'Deleted announcement');
  const editBubble = await user.see('.chat.active .bubble', 'Before edit');
  expect(editBubble.textContent).toContain('Edited message');
  await user.click('.chatlist-chat .user-title', 'Bob');
  await user.see('.chat.active .bubble', 'Hello Alice');
  await openDialog(user, 'Town hall');
  await user.see('.chat.active .bubble', 'Current post');
  expect(messages()).toEqual(['Current post']);
});
