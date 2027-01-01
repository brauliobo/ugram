import {chatWithBob, openChat} from '../chat';
import {mediaOf} from '../../telegramApi/world/media';

it('opens the shared photos calendar with the positions for photos alone', async() => {
  const {server, user, bob} = await chatWithBob((world, alice, bob) => {
    mediaOf(world).sendPhoto(bob, alice, {caption: 'Design sketch'});
    mediaOf(world).sendVideo(bob, alice, {fileName: 'Review.mp4'});
  });
  await openChat(user, 'Bob');
  await user.click('.chat.active [data-testid="chat-topbar-sidebar-toggle"]');
  const buttons = '.shared-media-container [data-testid="search-super-media-filter-bar"] button';
  await user.see('.shared-media-container .grid-item');
  await user.click(buttons, 'Photos');
  await server.request('messages.search', ({filter}) => filter._ === 'inputMessagesFilterPhotos');
  await user.click(buttons, 'Jump to Date');
  await user.see('[data-testid="date-picker-popup"]');
  const {params} = await server.request('messages.getSearchResultsPositions');
  expect(params).toMatchObject({peer: {user_id: bob.id}, filter: {_: 'inputMessagesFilterPhotos'}});
  await user.click('[data-testid="date-picker-popup"] .date-picker-month-date:not([disabled])');
  await user.click('[data-testid="date-picker-confirm"]');
  await user.gone('[data-testid="date-picker-popup"]');
});
