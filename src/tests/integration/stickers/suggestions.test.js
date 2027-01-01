import {openPacks} from './settings';

it('offers the suggestion page for a supported emoji language and clears recent reactions', async() => {
  const {user, server} = await openPacks(() => {});
  await user.click('[data-testid="packs-suggest"]');
  await user.click('[data-testid="suggest-en"]', 'en');
  await server.request('messages.getEmojiKeywordsLanguages');
  expect((await server.request('messages.getEmojiURL')).params.lang_code).toBe('en');
  expect((await user.see('a', 'Open the suggestion page')).href).toBe('https://example.com/emoji/en');
  await user.click('[data-testid="clear-recent-reactions"]');
  await user.click('.popup-confirmation button', 'Clear');
  await server.request('messages.clearRecentReactions');
  await user.see('.toast', 'Recent reactions cleared');
});
