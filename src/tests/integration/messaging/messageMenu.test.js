import {all, texts, until} from '../user';
import {boot} from '../app';
import {chooseInMessageMenu, openChat, peerUser, send} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {peerKey} from '../../telegramApi/world/entities';
import {setPeerSettings} from '../../telegramApi/world/contacts';

async function closeContextMenu(user) {
  await user.click('.btn-menu-overlay');
  await user.gone('.chat-contextmenu.active');
}

async function dismissToast(user, message) {
  await user.see('.toast.is-visible', message);
  await user.click('.bubbles-inner');
  await user.gone('.toast.is-visible');
}

it('shows per-message menu actions, copies rich text/media/links, views read info & edit history, reports spam, and edits fact checks', async() => {
  const server = new TelegramServer();
  server.world.appConfig = {can_edit_factcheck: true};

  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  setPeerSettings(server.world, alice.id, peerKey(peerUser(bob)), {report_spam: true, block_contact: true});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});
  const dave = server.world.addUser({firstName: 'Dave', phone: '15550100004'});
  server.world.addContact(alice, carol);

  const aliceOut = server.world.send(alice.id, peerUser(bob), {
    text: 'Read check outgoing',
    entities: [{_: 'messageEntityBold', offset: 0, length: 4}]
  }).message;
  server.world.read(bob.id, peerUser(alice), aliceOut.id);
  const oldMsg = server.world.send(alice.id, peerUser(bob), {text: 'Old read check'}).message;
  server.world.read(bob.id, peerUser(alice), oldMsg.id);

  server.world.files.media.sendPhoto(bob.id, peerUser(alice), {caption: 'Copy photo caption'});
  server.world.files.media.sendDocument(bob.id, peerUser(alice), {
    fileName: 'report.pdf',
    mimeType: 'application/pdf',
    caption: 'Quarterly PDF report'
  });
  server.world.files.media.sendVoice(bob.id, peerUser(alice));
  server.world.files.media.sendVideo(bob.id, peerUser(alice), {caption: 'Video clip'});

  const team = server.world.addSupergroup({title: 'Design Team', creator: alice, members: [bob, carol, dave]});
  const teamOut = server.world.send(alice.id, team.peer, {text: 'Team read check'}).message;
  server.world.read(bob.id, team.peer, teamOut.id);
  const teamBig = server.world.send(alice.id, team.peer, {text: 'Team too-big check'}).message;
  server.world.read(bob.id, team.peer, teamBig.id);
  server.world.send(dave.id, team.peer, {text: 'Member spam check'});

  const news = server.world.addChannel({title: 'News Channel', creator: bob, username: 'news_ch', members: [alice]});
  server.world.send(bob.id, news.peer, {
    text: 'Channel factcheck fetch',
    factcheck: {
      _: 'factCheck', pFlags: {}, hash: 1, country: 'US',
      text: {_: 'textWithEntities', text: 'Fetched fact check', entities: []}
    }
  });
  server.world.send(bob.id, news.peer, {text: 'Channel news story'});

  const locked = server.world.addChannel({title: 'Locked Notes', creator: alice, noforwards: true});
  server.world.send(alice.id, locked.peer, {text: 'Protected note'});

  const {user} = await boot({server, accounts: [alice]});

  // 1. Outgoing PM message: Copy rich text (text/plain + text/html), outbox read date, MESSAGE_TOO_OLD handling.
  await openChat(user, 'Bob');
  await user.see('.bubble .translatable-message', 'Read check outgoing');

  await user.contextMenu('.bubble .translatable-message', 'Read check outgoing');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Copy');
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Copy Message Link')).toHaveLength(0);
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Share to X')).toHaveLength(0);
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Message History')).toHaveLength(0);
  await until(server, 'outboxReadDate request', () => server.requestsOf('messages.getOutboxReadDate').length >= 1);
  const copied = new Promise((resolve) => navigator.clipboard.addEventListener('clipboardchange', resolve, {once: true}));
  await user.click('.chat-contextmenu.active .btn-menu-item', 'Copy');
  await copied;
  const copiedItems = await navigator.clipboard.read();
  expect(copiedItems).toHaveLength(1);
  expect(copiedItems[0].types).toContain('text/plain');
  expect(copiedItems[0].types).toContain('text/html');
  expect(await (await copiedItems[0].getType('text/plain')).text()).toBe('Read check outgoing');
  expect(await (await copiedItems[0].getType('text/html')).text()).toContain('markup-bold');

  // MESSAGE_TOO_OLD on getOutboxReadDate degrades gracefully without failing.
  server.failNext('messages.getOutboxReadDate', 'MESSAGE_TOO_OLD');
  await user.contextMenu('.bubble .translatable-message', 'Old read check');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Copy');
  await until(server, 'MESSAGE_TOO_OLD response', () =>
    server.requestsOf('messages.getOutboxReadDate').some((r) => r.error?.type === 'MESSAGE_TOO_OLD')
  );
  await closeContextMenu(user);

  // 2. Edit message -> Ugram Tools submenu shows Message History with both versions.
  await chooseInMessageMenu(user, 'Read check outgoing', 'Edit');
  await send(user, 'Read check edited');
  await user.see('.bubble .translatable-message', 'Read check edited');

  await user.contextMenu('.bubble .translatable-message', 'Read check edited');
  const shareTrigger = await user.see('.chat-contextmenu.active .btn-menu-item.submenu-trigger', 'Share to');
  shareTrigger.dispatchEvent(new MouseEvent('mouseenter', {bubbles: false}));
  await user.see('.chat-contextmenu-submenu.active .btn-menu-item', 'Share to X');
  await user.see('.chat-contextmenu-submenu.active .btn-menu-item', 'Share to WhatsApp');
  await user.see('.chat-contextmenu-submenu.active .btn-menu-item', 'Share to Reddit');
  shareTrigger.dispatchEvent(new MouseEvent('mouseleave', {bubbles: false}));

  const toolsTrigger = await user.see('.chat-contextmenu.active .btn-menu-item.submenu-trigger', 'Tools');
  toolsTrigger.dispatchEvent(new MouseEvent('mouseenter', {bubbles: false}));
  await user.see('.chat-contextmenu-submenu.active .btn-menu-item', 'Message History');
  await user.see('.chat-contextmenu-submenu.active .btn-menu-item', 'Copy message shot');
  await user.see('.chat-contextmenu-submenu.active .btn-menu-item', 'Save message shot');
  await user.click('.chat-contextmenu-submenu.active .btn-menu-item', 'Message History');
  await user.see('.popup', 'Read check edited');
  await user.see('.popup', 'Read check outgoing');
  await user.click('.popup .popup-close');
  await user.gone('.popup.active');

  // 3. Photo Copy Media writes image/png ClipboardItem; PDF/Voice omit Rate transcription; Video omits Copy Media.
  await user.contextMenu('.bubble .media-photo');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Copy Media');
  await user.click('.chat-contextmenu.active .btn-menu-item', 'Copy Media');
  await dismissToast(user, 'Media copied');
  expect((await navigator.clipboard.read())[0].types).toContain('image/png');
  await user.gone('.chat-contextmenu.active');

  await user.contextMenu('.bubble .translatable-message', 'Quarterly PDF report');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Copy');
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Rate')).toHaveLength(0);
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Copy Media')).toHaveLength(0);
  await closeContextMenu(user);

  await user.contextMenu('.bubble audio-element');
  await user.see('.chat-contextmenu.active');
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Rate')).toHaveLength(0);
  await closeContextMenu(user);

  await user.contextMenu('.bubble .translatable-message', 'Video clip');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Copy');
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Copy Media')).toHaveLength(0);
  await closeContextMenu(user);

  // 4. Supergroup read participants, CHAT_TOO_BIG handling, and admin Delete & Report Spam (channels.reportSpam).
  await openChat(user, 'Design Team');
  await user.contextMenu('.bubble .translatable-message', 'Team read check');
  await user.see('.chat-contextmenu.active .btn-menu-item', '2 Seen');
  expect(server.requestsOf('messages.getMessageReadParticipants').length).toBeGreaterThanOrEqual(1);
  await closeContextMenu(user);

  server.failNext('messages.getMessageReadParticipants', 'CHAT_TOO_BIG');
  await user.contextMenu('.bubble .translatable-message', 'Team too-big check');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Copy');
  await until(server, 'CHAT_TOO_BIG response', () =>
    server.requestsOf('messages.getMessageReadParticipants').some((r) => r.error?.type === 'CHAT_TOO_BIG')
  );
  await closeContextMenu(user);

  await chooseInMessageMenu(user, 'Member spam check', 'Delete');
  await user.see('.popup-delete-megagroup-messages');
  const reportSpamBox = await user.see('.popup-delete-megagroup-messages label', 'Report spam');
  reportSpamBox.click();
  await user.click('.popup-delete-megagroup-messages button', 'Proceed');
  await user.gone('.popup-delete-megagroup-messages.active');
  await until(server, 'channels.reportSpam request', () => server.requestsOf('channels.reportSpam').length === 1);

  // 5. Channel post: Copy Message Link, Report flow (options + comment), FactCheck (get, edit, delete).
  await openChat(user, 'News Channel');
  await user.see('.bubble .translatable-message', 'Channel news story');
  await until(server, 'messages.getFactCheck request', () => server.requestsOf('messages.getFactCheck').length >= 1);
  await user.see('.bubble', 'Fetched fact check');

  await chooseInMessageMenu(user, 'Channel news story', 'Copy Message Link');
  await until(server, 'channels.exportMessageLink request', () => server.requestsOf('channels.exportMessageLink').length >= 1);
  await dismissToast(user, 'Link copied');
  expect(await navigator.clipboard.readText()).toContain('https://t.me/news_ch/');

  await chooseInMessageMenu(user, 'Channel news story', 'Add Fact Check');
  await user.see('.popup-confirmation.active');
  await user.type('.popup-confirmation.active .input-field-input', 'Verified by checkers');
  await user.click('.popup-confirmation.active button', 'Done');
  await user.gone('.popup-confirmation.active');
  await until(server, 'messages.editFactCheck request', () => server.requestsOf('messages.editFactCheck').length === 1);
  await user.see('.bubble', 'Verified by checkers');
  await dismissToast(user, 'Fact check updated');

  await chooseInMessageMenu(user, 'Channel news story', 'Edit Fact Check');
  await user.see('.popup-confirmation.active');
  await user.type('.popup-confirmation.active .input-field-input', '');
  await user.click('.popup-confirmation.active button', 'Remove');
  await user.gone('.popup-confirmation.active');
  await until(server, 'messages.deleteFactCheck request', () => server.requestsOf('messages.deleteFactCheck').length === 1);
  await user.gone('.bubble', 'Verified by checkers');
  await dismissToast(user, 'Fact check removed');

  await chooseInMessageMenu(user, 'Channel news story', 'Report');
  await user.see('.popup-report-ad.active');
  await user.click('.popup-report-ad.active button', 'Spam');
  await user.see('.popup-report-ad.active textarea');
  await user.type('.popup-report-ad.active textarea', 'Misleading claim');
  await user.click('.popup-report-ad.active button', 'Send');
  await user.gone('.popup-report-ad.active');
  expect(server.requestsOf('messages.report').some((r) => r.params.message === 'Misleading claim')).toBe(true);
  await dismissToast(user, 'will review your report');

  // 6. Protected channel omits Copy and Tools/Share submenus.
  await openChat(user, 'Locked Notes');
  await user.contextMenu('.bubble .translatable-message', 'Protected note');
  await user.see('.chat-contextmenu.active');
  const lockedItems = all('.chat-contextmenu.active .btn-menu-item-text').map((el) => el.textContent);
  expect(lockedItems).not.toContain('Copy');
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Share')).toHaveLength(0);
  expect(all('.chat-contextmenu.active .btn-menu-item', 'Tools')).toHaveLength(0);
  await closeContextMenu(user);

  // 7. PM non-contact Report spam in peer actions bar calls messages.reportSpam.
  await openChat(user, 'Bob');
  await user.click('.pinned-actions-button', 'Block');
  await user.see('.popup-confirmation.active button', 'Block');
  await user.click('.popup-confirmation.active button', 'Block');
  await user.gone('.popup-confirmation.active');
  await until(server, 'messages.reportSpam request', () => server.requestsOf('messages.reportSpam').length === 1);
  expect(texts('.chat-contextmenu.active .btn-menu-item')).toEqual([]);
});
