import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {emojiReaction, enableReactions, reactToMessage, setChatReactions} from '../../telegramApi/world/contentReactions';

it('M18: reacts, removes reactions, inspects reactor tabs, jumps to unread reactions, and updates quick reaction', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});

  const {available} = enableReactions(server.world, {
    reactions: [
      {emoticon: '👍', title: 'Like'},
      {emoticon: '❤️', title: 'Heart'},
      {emoticon: '🔥', title: 'Fire'},
      {emoticon: '👏', title: 'Clap'},
      {emoticon: '🎉', title: 'Party'},
      {emoticon: '💩', title: 'Inactive', inactive: true}
    ],
    top: ['🔥', '👏'],
    recent: ['🎉'],
    defaultReaction: '👍'
  });

  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob, carol]});
  setChatReactions(team, {
    availableReactions: {_: 'chatReactionsAll', pFlags: {}},
    reactionsLimit: 2
  });

  const firstMsg = server.world.send(alice.id, team.peer, {text: 'First post'}).message;
  const carolMsg = server.world.send(carol.id, team.peer, {text: 'Carol note'}).message;
  for(let i = 1; i <= 25; i++) {
    server.world.send(alice.id, team.peer, {text: `Update ${i}`});
  }
  server.world.read(bob.id, team.peer, firstMsg.id);
  server.world.read(carol.id, team.peer, firstMsg.id);
  reactToMessage(server.world, bob.id, team.peer, firstMsg.id, [emojiReaction('👍')], {unread: true});
  reactToMessage(server.world, carol.id, team.peer, firstMsg.id, [emojiReaction('🔥')], {unread: true});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  // 1. Unread reaction badge appears and clicking it jumps to the reacted message and marks reactions read.
  await user.see('.bubbles-go-reaction.is-visible .badge', '1');
  await user.click('.bubbles-go-reaction.is-visible');
  await user.see('.bubble .translatable-message', 'First post');
  await server.request('messages.readReactions');
  await user.gone('.bubbles-go-reaction.is-visible');

  // 2. Open reactor list popup from message context menu and check Read / All / per-reaction tabs.
  await user.contextMenu('.bubble .translatable-message', 'First post');
  await user.see('#bubble-contextmenu .btn-menu-item .stacked-avatars');
  await user.click('#bubble-contextmenu .btn-menu-item:has(.stacked-avatars)');
  await user.see('[data-testid="reacted-list-popup"]');
  await user.see('[data-testid="reacted-list-popup"] [data-tab-kind="all"]', '2');
  await user.see(`[data-testid="reacted-list-peer-${bob.id}"]`, 'Bob');
  await user.see(`[data-testid="reacted-list-peer-${carol.id}"]`, 'Carol');

  const fireTab = await until(server, 'fire reaction tab', () => {
    return all('[data-testid="reacted-list-popup"] [role="tab"]').find((el) => el.getAttribute('aria-label')?.includes('🔥'));
  });
  fireTab.click();
  await user.see(`[data-testid="reacted-list-peer-${carol.id}"]`, 'Carol');
  await user.gone(`[data-testid="reacted-list-peer-${bob.id}"]`);
  await user.click('[data-testid="reacted-list-close"]');
  await user.gone('[data-testid="reacted-list-popup"]');

  // 3. Open reaction picker on Carol's message and verify exact order: top -> recent -> remaining active (no inactive).
  const docIdOf = (emoticon) => available.find((item) => item.reaction === emoticon).select_animation.id;
  await user.contextMenu('.bubble .translatable-message', 'Carol note');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  const pickerOrder = all('#bubble-contextmenu.active .btn-menu-reactions-reaction-appear.media-sticker-wrapper').map((el) => Number(el.dataset.docId));
  expect(pickerOrder).toEqual(['🔥', '👏', '🎉', '👍', '❤️'].map(docIdOf));
  expect(pickerOrder).not.toContain(docIdOf('💩'));

  // 4. Pick 🔥, see count + chosen state, click reaction pill to remove it, then test REACTION_INVALID rollback.
  const fireBtn = all('#bubble-contextmenu.active .btn-menu-reactions-reaction').find((el) => Number(el.querySelector('.media-sticker-wrapper')?.dataset.docId) === docIdOf('🔥'));
  fireBtn.click();

  const carolBubble = () => all('.bubble').find((el) => el.textContent.includes('Carol note'));
  await until(server, 'chosen fire reaction on Carol note', () => {
    const pill = carolBubble()?.querySelector('reaction-element.is-chosen');
    return pill && pill.querySelectorAll('.stacked-avatars-avatar').length === 1 ? pill : undefined;
  });
  const addReq = await server.request('messages.sendReaction', (p) => p.msg_id === carolMsg.id && p.reaction?.length === 1);
  expect(addReq.params.reaction).toEqual([{_: 'reactionEmoji', emoticon: '🔥'}]);

  // Remove by clicking the reaction pill on the bubble
  carolBubble().querySelector('reaction-element.is-chosen').click();
  await until(server, 'reaction removed from Carol note', () => {
    return !carolBubble()?.querySelector('reaction-element');
  });
  await server.request('messages.sendReaction', (p) => p.msg_id === carolMsg.id && (!p.reaction || p.reaction.length === 0));

  // REACTION_INVALID rolls back optimistic reaction
  server.failNext('messages.sendReaction', 'REACTION_INVALID');
  await user.contextMenu('.bubble .translatable-message', 'Carol note');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  const heartBtn = all('#bubble-contextmenu.active .btn-menu-reactions-reaction').find((el) => Number(el.querySelector('.media-sticker-wrapper')?.dataset.docId) === docIdOf('❤️'));
  heartBtn.click();
  await server.request('messages.sendReaction', (p) => p.msg_id === carolMsg.id && p.reaction?.[0]?.emoticon === '❤️');
  await until(server, 'invalid reaction rolled back', () => !carolBubble()?.querySelector('reaction-element'));

  // Alice reacts 🔥 and Bob reacts 🔥 + 👏 + 🎉 from another device (total >= 4 shows counters)
  await user.contextMenu('.bubble .translatable-message', 'Carol note');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  all('#bubble-contextmenu.active .btn-menu-reactions-reaction').find((el) => Number(el.querySelector('.media-sticker-wrapper')?.dataset.docId) === docIdOf('🔥')).click();
  await until(server, 'Alice fire reaction applied', () => carolBubble()?.querySelector('reaction-element.is-chosen'));
  await server.request('messages.sendReaction', (p) => p.msg_id === carolMsg.id && p.reaction?.[0]?.emoticon === '🔥' && !p.error);

  reactToMessage(server.world, bob.id, team.peer, carolMsg.id, [emojiReaction('🔥'), emojiReaction('👏'), emojiReaction('🎉')]);
  await until(server, 'Bob reactions merged into counts', () => {
    const pills = [...(carolBubble()?.querySelectorAll('reaction-element') || [])];
    return pills.length === 3 && pills[0].classList.contains('is-chosen') && pills[0].textContent.includes('2') && pills[1].textContent.includes('1');
  });

  // 5. Change quick reaction in Settings and verify quick reaction hover updates.
  await user.click('.sidebar-header .btn-menu-toggle');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.click('[data-testid="stickers-quick-reaction"]');
  await user.see('[data-testid="quick-reaction-settings"]');
  await user.gone('[data-testid="quick-reaction-loading"]');
  expect(all('[data-testid="quick-reaction-option"]').map((el) => el.dataset.reaction)).toEqual(['👍', '❤️', '🔥', '👏', '🎉']);
  await user.click('[data-testid="quick-reaction-option"] input[aria-label="Heart"]');
  const defaultReq = await server.request('messages.setDefaultReaction');
  expect(defaultReq.params.reaction).toEqual({_: 'reactionEmoji', emoticon: '❤️'});
  await until(server, 'Heart checked', () => document.querySelector('input[aria-label="Heart"]')?.checked);

  // Close settings menu / hover bubble to verify quick reaction hover button now offers ❤️.
  carolBubble().querySelector('.bubble-content').dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
  await user.see(`.bubble-hover-reaction-sticker[data-doc-id="${docIdOf('❤️')}"]`);
});
