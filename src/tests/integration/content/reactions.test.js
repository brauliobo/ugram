import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {
  customEmojiReaction,
  emojiReaction,
  enableReactions,
  reactToMessage,
  setChatReactions
} from '../../telegramApi/world/reactions';

function toggleRadio(label) {
  const input = document.querySelector(`input[aria-label="${label}"]`);
  if(!input) throw new Error(`Missing radio ${label}`);
  input.checked = true;
  input.dispatchEvent(new Event('change', {bubbles: true}));
}

it('M18: reacts, removes reactions, inspects reactor tabs, checks picker order and rollbacks, and updates quick reaction', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});

  const customDoc = server.world.files.document({
    mimeType: 'image/webp',
    bytes: new Uint8Array([82, 73, 70, 70]),
    attributes: [
      {_: 'documentAttributeImageSize', w: 512, h: 512},
      {_: 'documentAttributeCustomEmoji', pFlags: {}, alt: '✨', stickerset: {_: 'inputStickerSetEmpty'}}
    ]
  });

  const {available} = enableReactions(server.world, {
    reactions: [
      {emoticon: '👍', title: 'Like'},
      {emoticon: '❤️', title: 'Heart'},
      {emoticon: '🔥', title: 'Fire'},
      {emoticon: '👏', title: 'Clap'},
      {emoticon: '🎉', title: 'Party'},
      {emoticon: '🤯', title: 'Mindblown'},
      {emoticon: '💩', title: 'Inactive', inactive: true}
    ],
    top: ['🔥', customEmojiReaction(customDoc.id), '🤯'],
    recent: ['🎉'],
    defaultReaction: '❤️'
  });

  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob, carol]});
  setChatReactions(team, {
    availableReactions: {_: 'chatReactionsAll', pFlags: {}},
    reactionsLimit: 2
  });

  const limitedTeam = server.world.addGroup({title: 'RestrictedRoom', creator: alice, members: [bob]});
  setChatReactions(limitedTeam, {
    availableReactions: {_: 'chatReactionsSome', reactions: [emojiReaction('👍'), emojiReaction('🤯')]},
    reactionsLimit: 2
  });
  server.world.send(bob.id, limitedTeam.peer, {text: 'Limited post'});

  server.world.send(bob.id, peerUser(alice), {text: 'Private note'});
  server.world.read(alice.id, peerUser(bob));

  const firstMsg = server.world.send(alice.id, team.peer, {text: 'First post'}).message;
  const unreadByAliceNoReact = server.world.send(alice.id, team.peer, {text: 'Only read receipts'}).message;
  const carolMsg = server.world.send(carol.id, team.peer, {text: 'Carol note'}).message;
  for(let i = 1; i <= 25; i++) {
    server.world.send(alice.id, team.peer, {text: `Update ${i}`});
  }
  const idFor = (u, msg) => server.world.account(u.id).messages.find((m) => m.uid === msg.uid).id;
  server.world.read(bob.id, team.peer, idFor(bob, firstMsg));
  server.world.read(bob.id, team.peer, idFor(bob, unreadByAliceNoReact));
  server.world.read(carol.id, team.peer, idFor(carol, firstMsg));
  reactToMessage(server.world, bob.id, team.peer, idFor(bob, firstMsg), [emojiReaction('👍')], {unread: true});
  reactToMessage(server.world, carol.id, team.peer, idFor(carol, firstMsg), [emojiReaction('🔥')], {unread: true});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  // 1. Unread reaction badge jumps to firstMsg and marks reactions read.
  const aliceCarolMsgId = idFor(alice, carolMsg);
  await user.see('.bubbles-go-reaction.is-visible .badge', '1');
  await user.click('.bubbles-go-reaction.is-visible');
  await user.see('.bubble .translatable-message', 'First post');
  await server.request('messages.readReactions');
  await user.gone('.bubbles-go-reaction.is-visible');
  // 2. Open reactor list popup on First post, inspect All and Read (skipReactions) tabs, filter by reaction tab, and close with Escape.
  await user.contextMenu('.bubble .translatable-message', 'First post');
  await user.see('#bubble-contextmenu .btn-menu-item .stacked-avatars');
  await user.click('#bubble-contextmenu .btn-menu-item:has(.stacked-avatars)');
  await user.see('[data-testid="reacted-list-popup"]');
  await user.see('[data-testid="reacted-list-popup"] [data-tab-kind="all"]', '2');
  await user.see(`[data-testid="reacted-list-peer-${bob.id}"]`, 'Bob');
  await user.see(`[data-testid="reacted-list-peer-${carol.id}"]`, 'Carol');

  const listCountBeforeReadTab = server.requestsOf('messages.getMessageReactionsList').length;
  const readTab = await until(server, 'read participants tab', () => {
    return all('[data-testid="reacted-list-popup"] [data-tab-kind="read"]')[0];
  });
  readTab.click();
  await user.see(`[data-testid="reacted-list-peer-${bob.id}"]`, 'Bob');
  expect(server.requestsOf('messages.getMessageReactionsList')).toHaveLength(listCountBeforeReadTab);

  const fireTab = await until(server, 'fire reaction tab', () => {
    return all('[data-testid="reacted-list-popup"] [role="tab"]').find((el) => el.getAttribute('aria-label')?.includes('🔥'));
  });
  fireTab.click();
  await user.see(`[data-testid="reacted-list-peer-${carol.id}"]`, 'Carol');
  await user.gone(`[data-testid="reacted-list-peer-${bob.id}"]`);
  document.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Escape', code: 'Escape'}));
  await user.gone('[data-testid="reacted-list-popup"]');

  // 2b. Removing a reaction while its sticker file is still loading must ignore the MIDDLEWARE cancellation.
  const mindblownStaticId = available.find((item) => item.reaction === '🤯').static_icon.id;
  const holdStickerFile = server.hold('upload.getFile', (p) => String(p.location?.id) === String(mindblownStaticId));
  const aliceReadReceiptsId = idFor(alice, unreadByAliceNoReact);
  const readReceiptsBubble = () => document.querySelector(`.chat.active .bubble[data-mid="${aliceReadReceiptsId}"]`);
  reactToMessage(server.world, bob.id, team.peer, idFor(bob, unreadByAliceNoReact), [emojiReaction('🤯')]);
  await holdStickerFile.next();
  await until(server, 'pending mindblown reaction pill', () => readReceiptsBubble()?.querySelector('reaction-element'));

  reactToMessage(server.world, bob.id, team.peer, idFor(bob, unreadByAliceNoReact), []);
  await until(server, 'mindblown reaction pill removed', () => !readReceiptsBubble()?.querySelector('reaction-element'));
  holdStickerFile.release();

  // 3. Picker order on chatReactionsAll without allow_custom: top (no custom) -> recent -> remaining (no inactive).
  const docIdOf = (emoticon) => available.find((item) => item.reaction === emoticon).select_animation.id;
  await user.contextMenu('.bubble .translatable-message', 'Carol note');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  const pickerOrder = all('#bubble-contextmenu.active .btn-menu-reactions-reaction-appear.media-sticker-wrapper').map((el) => Number(el.dataset.docId));
  expect(pickerOrder).toEqual(['🔥', '🤯', '🎉', '👍', '❤️', '👏'].map(docIdOf));
  expect(pickerOrder).not.toContain(docIdOf('💩'));

  // 4. Pick 🔥, see chosen pill, click pill to remove, then test REACTION_INVALID rollback.
  all('#bubble-contextmenu.active .btn-menu-reactions-reaction').find((el) => Number(el.querySelector('.media-sticker-wrapper')?.dataset.docId) === docIdOf('🔥')).click();
  const carolBubble = () => all('.bubble').find((el) => el.textContent.includes('Carol note'));
  await until(server, 'chosen fire reaction on Carol note', () => {
    const pill = carolBubble()?.querySelector('reaction-element.is-chosen');
    return pill && pill.querySelectorAll('.stacked-avatars-avatar').length === 1 ? pill : undefined;
  });
  const addReq = await server.request('messages.sendReaction', (p) => p.msg_id === aliceCarolMsgId && p.reaction?.length === 1);
  expect(addReq.params.reaction).toEqual([{_: 'reactionEmoji', emoticon: '🔥'}]);

  carolBubble().querySelector('reaction-element.is-chosen').click();
  await until(server, 'reaction removed from Carol note', () => !carolBubble()?.querySelector('reaction-element'));
  await server.request('messages.sendReaction', (p) => p.msg_id === aliceCarolMsgId && (!p.reaction || p.reaction.length === 0));

  server.failNext('messages.sendReaction', 'REACTION_INVALID');
  await user.contextMenu('.bubble .translatable-message', 'Carol note');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  all('#bubble-contextmenu.active .btn-menu-reactions-reaction').find((el) => Number(el.querySelector('.media-sticker-wrapper')?.dataset.docId) === docIdOf('❤️')).click();
  await server.request('messages.sendReaction', (p) => p.msg_id === aliceCarolMsgId && p.reaction?.[0]?.emoticon === '❤️');
  await until(server, 'invalid reaction rolled back', () => !carolBubble()?.querySelector('reaction-element'));

  // Alice reacts 🔥 and Bob reacts 🔥 + 👏 + 🎉 from another device; inspect my reactor entry in ReactedList.
  await user.contextMenu('.bubble .translatable-message', 'Carol note');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  all('#bubble-contextmenu.active .btn-menu-reactions-reaction').find((el) => Number(el.querySelector('.media-sticker-wrapper')?.dataset.docId) === docIdOf('🔥')).click();
  await until(server, 'Alice fire reaction applied', () => carolBubble()?.querySelector('reaction-element.is-chosen'));
  await until(server, 'Alice second fire reaction sent', () => {
    const reqs = server.requestsOf('messages.sendReaction').filter((r) => r.params.msg_id === aliceCarolMsgId && r.params.reaction?.[0]?.emoticon === '🔥' && !r.error);
    return reqs.length >= 2 ? reqs[1] : undefined;
  });

  reactToMessage(server.world, bob.id, team.peer, idFor(bob, carolMsg), [emojiReaction('🔥'), emojiReaction('👏'), emojiReaction('🎉')]);
  await until(server, 'Bob reactions merged into counts', () => {
    const pills = [...(carolBubble()?.querySelectorAll('reaction-element') || [])];
    return pills.length === 3 && pills[0].classList.contains('is-chosen') && pills[0].textContent.includes('2') && pills[1].textContent.includes('1');
  });
  await user.contextMenu('.bubble .translatable-message', 'Carol note');
  await user.click('#bubble-contextmenu .btn-menu-item:has(.stacked-avatars)');
  await user.see(`[data-testid="reacted-list-peer-${alice.id}"]`, 'Alice');
  await user.click('[data-testid="reacted-list-close"]');
  await user.gone('[data-testid="reacted-list-popup"]');

  // 5. chatReactionsSome (quick ❤️ is not allowed so not forced in) and private chat (includes custom emoji ✨).
  await openChat(user, 'RestrictedRoom');
  await user.contextMenu('.bubble .translatable-message', 'Limited post');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  const limitedOrder = all('#bubble-contextmenu.active .btn-menu-reactions-reaction-appear.media-sticker-wrapper').map((el) => Number(el.dataset.docId));
  expect(limitedOrder).toEqual(['🤯', '👍'].map(docIdOf));
  document.body.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Escape', code: 'Escape'}));

  await openChat(user, 'Bob');
  await user.contextMenu('.bubble .translatable-message', 'Private note');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  await user.see(`#bubble-contextmenu.active [data-doc-id="${customDoc.id}"]`);
  const pmOrder = all('#bubble-contextmenu.active .btn-menu-reactions-reaction').map((el) => Number(el.querySelector('[data-doc-id]')?.dataset.docId));
  expect(pmOrder).toEqual([docIdOf('🔥'), Number(customDoc.id), docIdOf('🤯'), docIdOf('❤️'), docIdOf('🎉'), docIdOf('👍'), docIdOf('👏')]);
  document.body.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Escape', code: 'Escape'}));

  // 6. Quick reaction Settings: active filtering, failed save rollback, rapid update, and quick hover update.
  await user.click('.sidebar-header .btn-menu-toggle');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.click('[data-testid="stickers-quick-reaction"]');
  await user.see('[data-testid="quick-reaction-settings"]');
  await user.gone('[data-testid="quick-reaction-loading"]');
  expect(all('[data-testid="quick-reaction-option"]').map((el) => el.dataset.reaction)).toEqual(['👍', '❤️', '🔥', '👏', '🎉', '🤯']);

  server.failNext('messages.setDefaultReaction', 'REACTION_INVALID');
  toggleRadio('Fire');
  await server.request('messages.setDefaultReaction', (p) => p.reaction?.emoticon === '🔥');
  await until(server, 'rolled back to Heart', () => document.querySelector('input[aria-label="Heart"]')?.checked);

  const holdSave = server.hold('messages.setDefaultReaction');
  toggleRadio('Fire');
  toggleRadio('Like');
  await holdSave.next();
  holdSave.release();
  await until(server, 'both serialized saves sent and Like checked', () => {
    const saved = server.requestsOf('messages.setDefaultReaction').filter((r) => !r.error).map((r) => r.params.reaction?.emoticon);
    return saved.slice(-2).join(',') === '🔥,👍' && document.querySelector('input[aria-label="Like"]')?.checked;
  });

  await openChat(user, 'Team');
  carolBubble().querySelector('.bubble-content').dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
  await user.see(`.bubble-hover-reaction-sticker[data-doc-id="${docIdOf('👍')}"]`);
});
