import {peerUser} from '../../../src/tests/telegramApi/world/entities';
import {expect, test} from '../telegram';

test('likes a public story, copies it, enables stealth mode and shares to a contact', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001', premium: true});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002', username: 'bob_stories'});
  world.addContact(alice, bob);
  world.send(bob.id, peerUser(alice.id), {text: 'Hello'});
  const story = world.stories.addStory(peerUser(bob.id), {caption: 'Morning', notify: false});
  await boot([alice]);
  await page.locator('.stories-rail-item').first().click();
  const viewer = page.getByTestId('story-viewer');
  const like = viewer.getByTestId('story-like');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  expect(telegram.requestsOf('stories.sendReaction')[0].params).toMatchObject({
    story_id: story.id, reaction: {emoticon: '❤'}
  });
  const more = viewer.getByTestId('story-more');
  await more.click();
  await viewer.getByText('Copy Link').click();
  await expect(page.locator('.toast')).toContainText('Link copied');
  await expect(page.locator('.toast')).toHaveCount(0);
  expect(telegram.requestsOf('stories.exportStoryLink')[0].params.id).toBe(story.id);
  await more.click();
  await expect(viewer.getByText('Stealth Mode')).toBeVisible();
  await viewer.getByText('Stealth Mode').click();
  await page.getByTestId('stories-stealth-mode-action').click();
  await expect(page.getByTestId('stories-stealth-mode-popup-content')).toHaveCount(0);
  await expect(page.locator('.toast')).toHaveCount(0);
  expect(telegram.requestsOf('stories.activateStealthMode')[0].params.pFlags).toMatchObject({past: true, future: true});
  await more.click();
  await viewer.getByText('Stealth Mode').click();
  await expect(page.getByTestId('stories-stealth-mode-cooldown')).toContainText('Stealth Mode active');
  await page.getByTestId('stories-stealth-mode-popup-content').getByRole('button', {name: 'Close'}).click();
  await more.click();
  await viewer.getByText('Share', {exact: true}).click();
  await page.locator('.popup').getByText('Bob', {exact: true}).first().click();
  await expect(page.locator('.toast')).toContainText('Story sent');
  expect(telegram.requestsOf('messages.sendMedia')[0].params.media).toMatchObject({_: 'inputMediaStory', id: story.id});
});
