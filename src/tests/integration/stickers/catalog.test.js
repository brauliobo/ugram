import {openPacks} from './settings';

it('opens an unread trending pack, browses older packs, searches emoji and restores an archived pack', async() => {
  const {user, server} = await openPacks((store) => {
    store.unreadIds.add(store.addSet({title: 'Garden', installed: false}).set.id);
    store.olderIds.add(store.addSet({title: 'Orchard', installed: false}).set.id);
    store.addSet({title: 'Weather', installed: false, emojis: true});
    store.addSet({title: 'Winter', archived: true});
  });
  await user.click('[data-testid="packs-trending"]');
  await user.see('.stickers-set-subtitle', 'Unread');
  await user.click('.stickers-set-row', 'Garden');
  await user.see('[data-testid="sticker-set-preview"]', 'Garden');
  expect((await server.request('messages.readFeaturedStickers')).params.id).toHaveLength(1);
  await user.click('[data-testid="sticker-set-preview-close"]');
  await user.gone('.stickers-set-subtitle', 'Unread');
  await user.click('[data-testid="older-packs"]');
  await user.see('.stickers-set-row', 'Orchard');
  expect((await server.request('messages.getOldFeaturedStickers')).params.offset).toBe(0);
  await user.click('[data-testid="packs-emoji"]');
  await user.see('.stickers-set-row', 'Weather');
  await server.request('messages.getFeaturedEmojiStickers');
  await user.type('[data-testid="pack-search"]', 'wea');
  expect((await server.request('messages.searchEmojiStickerSets')).params.q).toBe('wea');
  await user.see('.stickers-set-row', 'Weather');
  await user.click('[data-testid="packs-archive"]');
  await user.click('.stickers-set-row', 'Winter');
  await server.request('messages.getArchivedStickers');
  await user.click('[data-testid="sticker-set-preview-toggle"]');
  await server.request('messages.installStickerSet');
  await user.see('[data-testid="stickers-installed-list"]', 'Winter');
});
