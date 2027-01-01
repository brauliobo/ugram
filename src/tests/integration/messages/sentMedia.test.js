import {chatWithBob} from '../chat';
import {mediaOf} from '../../telegramApi/world/media';

it('filters global media results to photos sent by this account and restores all results', async() => {
  const {server, user} = await chatWithBob((world, alice, bob) => {
    mediaOf(world).sendPhoto(alice, bob, {caption: 'Design sketch'});
    mediaOf(world).sendPhoto(bob, alice, {caption: 'Design review'});
  });
  (await user.see('.item-main .input-search-input')).focus();
  await user.type('.item-main .input-search-input', 'Design');
  await user.click('#search-container .search-super-tabs .menu-horizontal-div-item', 'Media');
  const results = '#search-container .search-super-content-media .chatlist-chat';
  const pills = '#search-container [data-testid="search-super-media-filter-bar"] button';
  await user.see(results, 'Design review');
  await user.see(results, 'Design sketch');
  await user.click(pills, 'Sent media');
  const {params} = await server.request('messages.searchSentMedia');
  expect(params).toMatchObject({q: 'Design', filter: {_: 'inputMessagesFilterPhotoVideo'}});
  await user.gone(results, 'Design review');
  await user.see(results, 'Design sketch');
  await user.click(pills, 'All');
  await user.see(results, 'Design review');
});
