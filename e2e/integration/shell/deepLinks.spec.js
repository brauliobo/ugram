import {expect, test} from '../telegram';
import {exportInvite} from '../../../src/tests/telegramApi/world/invites';
import {addStickerSet} from '../../../src/tests/telegramApi/world/shell';

function buildLinksMessage(entries) {
  let text = '';
  const entities = [];
  for(const [label, url] of entries) {
    if(text) text += '\n';
    const offset = text.length;
    text += label;
    entities.push({
      _: label === url ? 'messageEntityUrl' : 'messageEntityTextUrl',
      offset,
      length: label.length,
      ...(label !== url && {url})
    });
  }
  return {text, entities};
}

test('opens deep links and in-app t.me / tg:// links and keeps unsafe links inert', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', username: 'boblink', phone: '15550100002'});
  const news = world.addChannel({title: 'News Desk', creator: bob, username: 'newsdesk'});

  // Message 1 is messageActionChannelCreate; messages 2..6 include post #5.
  for(const text of ['Breaking #2', 'Breaking #3', 'Breaking #4', 'Breaking post five', 'Breaking #6']) {
    world.send(bob.id, news.peer, {text});
  }

  const secretGroup = world.addGroup({title: 'Secret Club', creator: bob});
  const activeInvite = exportInvite(world, secretGroup, bob.id);
  const expiredInvite = exportInvite(world, secretGroup, bob.id);
  expiredInvite.revoked = true;
  addStickerSet(world, {shortName: 'coolpack', title: 'Cool Pack', emojis: ['🔥']});

  const linkMsg = buildLinksMessage([
    ['Resolve profile', 'tg://resolve?domain=newsdesk'],
    ['Resolve type3', 'tg://resolve?domain=newsdesk&type=3'],
    ['Resolve underscore3', 'tg://resolve?domain=newsdesk&_=3'],
    ['Resolve post 5', 'tg://resolve?domain=newsdesk&post=5'],
    ['Sticker pack', 'https://t.me/addstickers/coolpack'],
    ['Join club', `https://t.me/+${activeInvite.hash}`],
    ['Expired invite', `https://t.me/+${expiredInvite.hash}`],
    ['Missing user', 'https://t.me/missing_user_404'],
    ['Open settings', 'tg://settings'],
    ['tg://iv?url=https%3A%2F%2Fevil.example', 'tg://iv?url=https%3A%2F%2Fevil.example']
  ]);
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, linkMsg);

  await boot([alice]);
  const baseUrl = page.url().split('#')[0];

  // Opening the app on a tg://resolve?domain=newsdesk&_=3 deep link opens the PROFILE (not chat, not misrouted)
  await page.goto(`${baseUrl}#?tgaddr=${encodeURIComponent('tg://resolve?domain=newsdesk&_=3')}`);
  const profileDialog = page.getByTestId('peer-profile-modal');
  await expect(profileDialog).toBeVisible();
  await expect(profileDialog).toContainText('News Desk');
  await page.keyboard.press('Escape');
  await expect(profileDialog).toHaveCount(0);

  // Open Bob's chat to click in-app links
  const bobChatRow = page.locator('.chatlist-chat').filter({has: page.locator('.dialog-title .peer-title', {hasText: 'Bob'})});
  await bobChatRow.click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');
  await expect(page.locator('.chat.active .bubble .translatable-message').first()).toBeVisible();

  // tg://resolve?domain=newsdesk and &type=3 both open the profile
  for(const label of ['Resolve profile', 'Resolve type3', 'Resolve underscore3']) {
    await page.locator('.chat.active .bubble a', {hasText: label}).click();
    await expect(profileDialog).toBeVisible();
    await expect(profileDialog).toContainText('News Desk');
    await page.keyboard.press('Escape');
    await expect(profileDialog).toHaveCount(0);
  }

  // tg://resolve?domain=newsdesk&post=5 opens the channel chat at post #5
  await page.locator('.chat.active .bubble a', {hasText: 'Resolve post 5'}).click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('News Desk');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Breaking post five'})).toBeVisible();

  // Return to Bob for sticker, invite, error, settings, and unsafe links
  await bobChatRow.click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');

  // Sticker set link
  await page.locator('.chat.active .bubble a', {hasText: 'Sticker pack'}).click();
  await expect(page.locator('.popup-stickers')).toBeVisible();
  await expect(page.locator('.popup-stickers')).toContainText('Cool Pack');
  expect(telegram.requestsOf('messages.getStickerSet').some((r) => r.params.stickerset.short_name === 'coolpack')).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.popup-stickers')).toHaveCount(0);

  // Expired invite shows error toast; valid invite opens preview and joins
  await page.locator('.chat.active .bubble a', {hasText: 'Expired invite'}).click();
  await expect(page.locator('.toast')).toBeVisible();
  expect(telegram.requestsOf('messages.checkChatInvite').some((r) => r.params.hash === expiredInvite.hash)).toBe(true);
  await expect(page.locator('.toast')).toHaveCount(0);

  await page.locator('.chat.active .bubble a', {hasText: 'Join club'}).click();
  await expect(page.locator('.popup-join-chat-invite')).toBeVisible();
  await expect(page.locator('.popup-join-chat-invite')).toContainText('Secret Club');
  await page.locator('.popup-join-chat-invite').getByRole('button', {name: /join group/i}).click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Secret Club');
  expect(telegram.requestsOf('messages.importChatInvite').some((r) => r.params.hash === activeInvite.hash)).toBe(true);
  await expect(page.locator('.chatlist-chat', {hasText: 'Secret Club'})).toBeVisible();

  // Missing username shows USERNAME_NOT_OCCUPIED toast
  await bobChatRow.click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');
  await page.locator('.chat.active .bubble a', {hasText: 'Missing user'}).click();
  await expect(page.locator('.toast')).toBeVisible();
  expect(telegram.requestsOf('contacts.resolveUsername').some((r) => r.params.username === 'missing_user_404')).toBe(true);
  await expect(page.locator('.toast')).toHaveCount(0);

  // Unsafe tg://iv link without safe flag stays inert (no popup, no navigation away)
  const beforeUrl = page.url();
  const unsafeLink = page.locator('.chat.active .bubble a', {hasText: 'evil.example'});
  await expect(unsafeLink).toBeVisible();
  await unsafeLink.click();
  await expect(page.locator('.popup')).toHaveCount(0);
  expect(page.url()).toBe(beforeUrl);

  // tg://settings opens Settings tab
  await page.locator('.chat.active .bubble a', {hasText: 'Open settings'}).click();
  await expect(page.locator('.sidebar-left')).toContainText('Settings');
});
