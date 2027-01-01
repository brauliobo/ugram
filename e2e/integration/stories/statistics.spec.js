import {expect, test} from '../telegram';

test('opens a public forward from channel story statistics', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const news = world.addChannel({title: 'News', creator: alice, username: 'newsdesk'});
  const events = world.addChannel({title: 'Events', creator: alice, username: 'eventsdesk'});
  const story = world.stories.addStory(news.peer, {caption: 'Today', notify: false});
  world.send(alice.id, events.peer, {
    text: 'Event announcement',
    media: {_: 'messageMediaStory', peer: news.peer, id: story.id, pFlags: {}}
  });
  await boot([alice]);
  await page.getByTestId('stories-rail').getByText('News').first().click();
  await page.getByTestId('story-more').click();
  await page.getByTestId('story-viewer').getByText('Story Statistics').click();
  const list = page.locator('.statistics-content');
  await expect(list).toContainText('Events');
  expect(telegram.requestsOf('stats.getStoryPublicForwards')[0].params).toMatchObject({id: story.id, offset: ''});
  await list.getByText('Event announcement').click();
  await expect(page.locator('.chat.active .topbar')).toContainText('Events');
});
