import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {until} from '../user';
import {giveViewportHeight} from '../chatlist/helpers';
import {stickersOf} from '../../telegramApi/world/stickers';

const installedIds = () => [...document.querySelectorAll('[data-testid="stickers-installed-list"] [data-id]')]
.map((el) => el.dataset.id);

function giveListRects(list, rowHeight = 56) {
  const rows = [...list.children];
  Object.defineProperty(list, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({top: 0, bottom: rows.length * rowHeight, left: 0, right: 320, width: 320, height: rows.length * rowHeight, x: 0, y: 0})
  });
  rows.forEach((row, index) => {
    Object.defineProperty(row, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({top: index * rowHeight, bottom: (index + 1) * rowHeight, left: 0, right: 320, width: 320, height: rowHeight, x: 0, y: index * rowHeight})
    });
  });
}

it('V08: previews, installs, searches, reorders and removes sticker and emoji packs across settings, search sidebar and chat popups', async() => {
  giveViewportHeight();
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  const stickers = stickersOf(world);
  const catsPack = stickers.addSet({
    title: 'Cats Pack',
    shortName: 'cats_pack',
    installed: true,
    stickers: [{alt: '🐱', keywords: ['cat']}, {alt: '😸', keywords: ['grin']}]
  });
  const myPack = stickers.addSet({
    title: 'My Pack',
    shortName: 'my_pack',
    installed: true,
    creator: true,
    stickers: [{alt: '🦊', keywords: ['fox']}, {alt: '🐻', keywords: ['bear']}]
  });
  const bearsPack = stickers.addSet({
    title: 'Featured Bears',
    shortName: 'featured_bears',
    installed: false,
    stickers: [{alt: '🐼', keywords: ['panda']}, {alt: '🐨', keywords: ['koala']}]
  });
  const emojiPack = stickers.addSet({
    title: 'Reaction Emojis',
    shortName: 'reaction_emojis',
    emojis: true,
    installed: false,
    stickers: [{alt: '🥳', keywords: ['party']}, {alt: '🔥', keywords: ['fire']}]
  });

  world.send(bob.id, peerUser(alice), {text: 'https://t.me/addstickers/featured_bears'});
  world.send(bob.id, peerUser(alice), {text: 'https://t.me/addemoji/reaction_emojis'});
  world.send(bob.id, peerUser(alice), {text: 'https://t.me/addstickers/missing_pack'});

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .user-title', 'Bob');

  // 1. Settings -> Stickers and Emoji: view installed and owned packs, change settings, preview a pack.
  await user.click('#column-left .sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.see('[data-testid="stickers-emoji-settings"]');
  await user.see(`[data-testid="stickers-installed-set-${catsPack.set.id}"]`, 'Cats Pack');
  await user.see(`[data-testid="stickers-installed-set-${myPack.set.id}"]`, 'My Pack');
  await user.see('[data-testid="stickers-owned-section"]', 'My Pack');
  expect(installedIds()).toEqual([catsPack.set.id, myPack.set.id]);

  // Toggle settings checkboxes and suggestion scope.
  for(const testId of ['stickers-loop', 'stickers-emoji-prediction', 'stickers-big-emoji', 'stickers-dynamic-pack-order']) {
    const input = await user.see(`[data-testid="${testId}"]`);
    const before = input.checked;
    await user.click(`[data-testid="${testId}"]`);
    expect(input.checked).toBe(!before);
  }
  await user.click('[data-testid="stickers-suggestion"]');
  await user.click('.btn-menu.active .btn-menu-item', 'My Sets');
  await user.see('[data-testid="stickers-suggestion"]', 'My Sets');

  // Reorder installed packs via drag -> sends messages.reorderStickerSets and updates list order.
  const list = await user.see('[data-testid="stickers-installed-list"]');
  giveListRects(list, 56);
  const firstRow = await user.see(`[data-testid="stickers-installed-set-${catsPack.set.id}"]`);
  firstRow.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, cancelable: true, button: 0, clientX: 20, clientY: 20}));
  document.body.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, cancelable: true, clientX: 20, clientY: 20}));
  await until(server, 'drag started', () => list.classList.contains('is-reordering'));
  document.body.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, cancelable: true, clientX: 20, clientY: 85}));
  document.body.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, cancelable: true, clientX: 20, clientY: 85}));
  firstRow.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
  const reorderReq = await server.request('messages.reorderStickerSets');
  expect(reorderReq.params.order.map(String)).toEqual([myPack.set.id, catsPack.set.id]);
  await until(server, 'reordered settings list', () => installedIds().join(',') === `${myPack.set.id},${catsPack.set.id}`);

  // Preview an installed pack from Settings -> Escape closes preview.
  await user.click(`[data-testid="stickers-installed-set-${myPack.set.id}"]`);
  await user.see('[data-testid="sticker-set-preview"][data-state="ready"]', 'My Pack');
  await user.see(`[data-testid="sticker-set-preview-document-${myPack.documents[0].id}"]`);
  window.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Escape', code: 'Escape'}));
  await user.gone('[data-testid="sticker-set-preview"]');

  // Close Stickers & Settings tabs and open Bob's chat.
  await user.click('#column-left .sidebar-slider-item:last-child .sidebar-close-button');
  await user.gone('#column-left [data-testid="stickers-emoji-settings"]');
  await user.click('#column-left .sidebar-slider-item:last-child .sidebar-close-button');
  await user.gone('#column-left .settings-container');
  await user.click('.chatlist-chat', 'Bob');
  await user.see('.chat.active .bubble', 'featured_bears');

  // 2. Open Emoticons -> Stickers -> Search opens Right Sidebar StickersTab: search, preview, install & send.
  await user.click('.chat.active .btn-icon.toggle-emoticons');
  await user.see('[data-testid="emoticons-dropdown"].active');
  await user.click('[data-testid="emoticons-tab-stickers"]');
  await user.see('#content-stickers', 'My Pack');

  await user.click('[data-testid="emoticons-search"]');
  await user.see('[data-testid="stickers-tab"]');
  await user.see(`[data-testid="sticker-set-install-${bearsPack.set.id}"]`, 'Add');

  await user.type('[data-testid="stickers-search"]', 'Bears');
  await user.see(`[data-testid="sticker-set-install-${bearsPack.set.id}"]`);
  await user.click(`[data-testid="sticker-set-install-${bearsPack.set.id}"]`);
  await server.request('messages.installStickerSet');
  await user.see(`[data-testid="sticker-set-install-${bearsPack.set.id}"]`, 'Added');
  await user.see('#content-stickers', 'Featured Bears');

  // Preview Featured Bears in StickersTab and uninstall it -> syncs everywhere.
  await user.click(`[data-testid="sticker-set-preview-${bearsPack.set.id}"]`);
  await user.see('[data-testid="sticker-set-preview"][data-state="ready"]', 'Featured Bears');
  await user.click('[data-testid="sticker-set-preview-toggle"]');
  await server.request('messages.uninstallStickerSet');
  await user.see(`[data-testid="sticker-set-install-${bearsPack.set.id}"]`, 'Add');
  await user.click('[data-testid="sticker-set-preview-close"]');
  await user.gone('[data-testid="sticker-set-preview"]');
  await user.gone('#content-stickers .emoji-category', 'Featured Bears');

  // Send a sticker straight from the StickersTab search grid.
  await user.click(`[data-testid="sticker-${bearsPack.set.id}-${bearsPack.documents[0].id}"]`);
  await server.request('messages.sendMedia');

  // 3. Open pack & emoji-pack links from chat (StickersPopup), plus STICKERSET_INVALID error handling.
  await user.click('.chat.active .bubble a[href*="featured_bears"]');
  await user.see('[data-testid="stickers-popup"]', 'Featured Bears');
  await user.click('[data-testid="stickers-popup"] .popup-footer-button:not(:disabled)');
  await server.request('messages.installStickerSet', (p) => String(p.stickerset?.id) === String(bearsPack.set.id));
  await user.gone('[data-testid="stickers-popup"]');
  await user.see(`[data-testid="sticker-set-install-${bearsPack.set.id}"]`, 'Added');

  await user.click('.chat.active .bubble a[href*="reaction_emojis"]');
  await user.see('[data-testid="stickers-popup"]', 'Reaction Emojis');
  await user.click('[data-testid="stickers-popup"] .popup-footer-button:not(:disabled)');
  await server.request('messages.installStickerSet', (p) => String(p.stickerset?.id) === String(emojiPack.set.id));
  await user.gone('[data-testid="stickers-popup"]');

  // Reopen the installed emoji pack popup and remove it cleanly.
  await user.click('.chat.active .bubble a[href*="reaction_emojis"]');
  await user.see('[data-testid="stickers-popup"]', 'Reaction Emojis');
  await user.click('[data-testid="stickers-popup"] .popup-footer-button:not(:disabled)', 'REMOVE');
  await server.request('messages.uninstallStickerSet', (p) => String(p.stickerset?.id) === String(emojiPack.set.id));
  await user.gone('[data-testid="stickers-popup"]');

  // Opening a missing pack link triggers STICKERSET_INVALID -> toast shown and popup closes.
  await user.click('.chat.active .bubble a[href*="missing_pack"]');
  await server.request('messages.getStickerSet', (p) => p.stickerset?.short_name === 'missing_pack');
  await user.see('.toast.is-visible');
  await user.gone('[data-testid="stickers-popup"]');
  await user.click('.chat.active');
  await user.gone('.toast.is-visible');

  // 4. Verify live updateStickerSetsOrder updates order in Settings when pushed from server.
  await user.click('#column-left .sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.see(`[data-testid="stickers-installed-set-${bearsPack.set.id}"]`);
  world.publish(alice.id, {
    _: 'updateStickerSetsOrder',
    pFlags: {},
    order: [catsPack.set.id, bearsPack.set.id, myPack.set.id]
  });
  await until(server, 'server order update applied', () => installedIds().join(',') === `${catsPack.set.id},${bearsPack.set.id},${myPack.set.id}`);
});
