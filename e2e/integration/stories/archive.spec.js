import {peerUser} from '../../../src/tests/telegramApi/world/entities';
import {expect, test} from '../telegram';

test('moves stories to Archived Chats and restores them without moving the chat', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const bob = world.addUser({firstName: 'Bob'});
  const carol = world.addUser({firstName: 'Carol'});
  for(const contact of [bob, carol]) {
    world.addContact(alice, contact);
    world.send(contact.id, peerUser(alice.id), {text: 'Hello'});
    world.stories.addStory(peerUser(contact.id), {notify: false});
  }
  await boot([alice]);
  const rail = page.getByTestId('stories-rail').first();
  await rail.locator('.stories-rail-item').first().click({button: 'right'});
  await rail.getByText('Archive stories from Bob').click();
  await expect(rail.locator('.stories-rail-item')).toHaveCount(1);
  expect(telegram.requestsOf('stories.togglePeerStoriesHidden')[0].params.hidden).toBe(true);
  await rail.locator('.stories-rail-item').click({button: 'right'});
  await rail.getByText('Archive all stories').click();
  await expect(rail).toBeHidden();
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'}).first()).toBeVisible();
  await page.locator('#column-left .sidebar-tools-button').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Archived Chats'}).click();
  const archive = page.getByTestId('archived-tab');
  await expect(archive.locator('.stories-rail-item')).toHaveCount(2);
  await archive.locator('.stories-rail-item').first().click({button: 'right'});
  await archive.getByText('Unarchive all stories').click();
  await expect(archive.locator('.stories-rail-item')).toHaveCount(0);
  expect(telegram.requestsOf('stories.toggleAllStoriesHidden').map(request => request.params.hidden)).toEqual([true, false]);
});
