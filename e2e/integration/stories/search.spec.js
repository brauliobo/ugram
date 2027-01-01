import {peerUser} from '../../../src/tests/telegramApi/world/entities';
import {expect, test} from '../telegram';

test('finds public stories with a shared hashtag and place', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const bob = world.addUser({firstName: 'Bob'});
  const carol = world.addUser({firstName: 'Carol'});
  world.addContact(alice, bob);
  world.addContact(alice, carol);
  const areas = [{
    _: 'mediaAreaGeoPoint', pFlags: {},
    coordinates: {_: 'mediaAreaCoordinates', pFlags: {}, x: 30, y: 40, w: 20, h: 10, rotation: 0},
    geo: {_: 'geoPoint', pFlags: {}, lat: 52, long: 1, access_hash: '1'},
    address: {_: 'geoPointAddress', pFlags: {}, country_iso2: 'GB', city: 'Garden'}
  }];
  world.stories.addStory(peerUser(bob.id), {caption: 'Blue #flowers', areas, notify: false});
  world.stories.addStory(peerUser(carol.id), {caption: 'Red #flowers', areas, notify: false});
  await boot([alice]);
  await page.locator(`.stories-rail-item[data-peer-id="${bob.id}"]`).click();
  const viewer = page.getByTestId('story-viewer');
  await viewer.getByRole('button', {name: '#flowers'}).click();
  const results = page.getByTestId('story-search');
  await expect(results.locator('.story-result')).toHaveCount(2);
  expect(telegram.requestsOf('stories.searchPosts')[0].params.hashtag).toBe('flowers');
  await results.getByText('Red #flowers').click();
  await expect(viewer.getByTestId('story-viewer-author')).toHaveText('Carol');
  await viewer.getByRole('button', {name: 'Garden'}).click();
  await expect(page.getByRole('dialog', {name: 'Garden'}).getByText('Blue #flowers')).toBeVisible();
  expect(telegram.requestsOf('stories.searchPosts')[1].params.area.geo).toMatchObject({lat: 52, long: 1});
});
