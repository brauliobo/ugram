import {peerUser} from '../../../src/tests/telegramApi/world/entities';
import {expect, test} from '../telegram';
import {closeCurrentLeftTab, openSettingsSubtab} from './helpers';

test('hides typing and story views while still marking the story read locally', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.addContact(alice, bob);
  world.stories.addStory(peerUser(bob.id), {caption: 'Morning coffee', notify: false});
  world.send(bob.id, peerUser(alice.id), {text: 'Hello Alice'});
  await boot([alice]);

  await openSettingsSubtab(page, 'settings-row-privacy', 'privacy-and-security-settings');
  for(const key of ['typing', 'stories']) {
    const input = page.getByTestId(`ugram-ghost-hide-${key}`);
    await expect(input).not.toBeChecked();
    await page.locator('label.row', {has: input}).click();
    await expect(input).toBeChecked();
  }
  await closeCurrentLeftTab(page);
  await expect(page.getByTestId('privacy-and-security-settings')).toBeHidden();
  await closeCurrentLeftTab(page);

  const story = page.getByTestId('stories-rail').locator(`.stories-rail-item[data-peer-id="${bob.id}"]`);
  const avatar = story.locator('.stories-rail-avatar');
  await expect(avatar).not.toHaveClass(/is-read/);
  await story.click();
  await expect(page.getByTestId('story-viewer-media-slot').locator('img')).toBeVisible();
  await page.getByTestId('story-viewer-close').click();
  await expect(avatar).toHaveClass(/is-read/);

  await page.locator('.chatlist-chat', {hasText: 'Hello Alice'}).click();
  const input = page.locator('.chat.active .input-message-input[data-peer-id]');
  await input.pressSequentially('Good morning');
  await input.press('Enter');
  await expect(page.locator('.chat.active .bubble.is-out.is-sent')).toContainText('Good morning');
  expect.soft(telegram.requestsOf('stories.readStories')).toHaveLength(0);
  expect(telegram.requestsOf('messages.setTyping')).toHaveLength(0);
});
