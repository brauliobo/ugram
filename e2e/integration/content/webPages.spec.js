import {expect, test} from '../telegram';
import {registerWebPage} from '../../../src/tests/telegramApi/world/richText';

test('M14: previews links and opens a timestamped video with automatic downloads off', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const bob = world.addUser({firstName: 'Bob'});
  const video = registerWebPage(world, {
    _: 'webPage', pFlags: {}, id: '8101', hash: 1,
    url: 'https://youtu.be/ABC123def45?t=42',
    display_url: 'youtu.be/ABC123def45',
    type: 'video', site_name: 'YouTube', title: 'Lake walk', duration: 65,
    photo: world.files.media.registerPhoto({width: 640, height: 360, stripped: false}),
    embed_url: 'https://www.youtube.com/embed/ABC123def45', embed_type: 'text/html'
  });
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    text: video.url, entities: [{_: 'messageEntityUrl', offset: 0, length: video.url.length}],
    media: {_: 'messageMediaWebPage', pFlags: {}, webpage: video}
  });
  const article = registerWebPage(world, {
    _: 'webPage', pFlags: {}, id: '8102', hash: 2,
    url: 'https://example.com/routes', display_url: 'example.com/routes',
    type: 'article', site_name: 'Trail guide', title: 'Weekend routes', description: 'Around the lake'
  });
  await page.route('https://www.youtube.com/**', (route) => route.abort());
  await boot([alice]);
  const navigation = page.getByRole('navigation', {name: 'Main navigation'});
  await navigation.getByRole('button', {name: 'Settings'}).click();
  await page.getByTestId('settings-row-data').click();
  const data = page.getByTestId('data-storage-settings');
  await data.getByTestId('data-storage-auto-download').locator('.row-clickable').first().click();
  await expect(data.getByTestId('data-storage-auto-download-toggle')).not.toBeChecked();
  await navigation.getByRole('button', {name: 'Chats'}).click();
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();

  const received = page.locator('.bubble .webpage', {hasText: video.title});
  const photo = received.locator('img.media-photo:not(.thumbnail)');
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(received.locator('.webpage-video-duration')).toHaveText('1:05');
  await received.locator('.webpage-video-play').click();
  const player = page.locator('.popup-webpage-video iframe');
  await expect(player).toBeVisible();
  const embed = new URL(await player.getAttribute('src'));
  expect(embed.pathname).toBe('/embed/ABC123def45');
  expect(embed.searchParams.get('start')).toBe('42');
  expect(embed.searchParams.get('autoplay')).toBe('1');
  await page.keyboard.press('Escape');
  await expect(player).toHaveCount(0);

  const input = page.locator('.chat.active .input-message-input[data-peer-id]');
  await input.fill(article.url);
  await expect(page.locator('.chat.active .chat-input')).toContainText(article.site_name);
  expect(telegram.requestsOf('messages.getWebPage').map(({params}) => params.url)).toContain(article.url);
  await page.getByRole('button', {name: 'Send Message', exact: true}).click();
  const sent = page.locator('.bubble.is-sent .webpage');
  await expect(sent).toContainText(article.title);
  await expect(sent).toContainText(article.description);
  await expect(sent.locator('.webpage-video-play')).toHaveCount(0);
  expect((await telegram.request('messages.sendMedia')).params.media.url).toBe(article.url);
});
