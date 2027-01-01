import {test, expect} from '../telegram';
import {worldModule} from '../settings/helpers';

test.use({viewport: {width: 390, height: 844}});

test('shows admins a member’s boosts on narrow screens in both themes', async({page, telegram, bundle, boot}, info) => {
  const {world} = telegram;
  const {paymentsWorld} = await worldModule(bundle, 'payments');
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const channel = world.addChannel({title: 'Art Club', creator: alice, members: [bob], username: 'artclub'});
  world.send(alice.id, channel.peer, {text: 'Welcome'});
  const state = paymentsWorld(world).channelBoosts(channel.peer);
  for(let i = 1; i <= 3; i++) {
    state.boosters.push({id: String(i), userId: bob.id, date: world.now, expires: world.now + i * 86400, multiplier: 1});
  }
  state.boosts = 3;
  await boot([alice]);
  await page.locator('#column-left .chatlist-chat', {hasText: 'Art Club'}).click();
  await page.locator('.chat.active .topbar .chat-utils > .btn-menu-toggle:last-child').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Boost Channel'}).click();
  await page.locator('.boosts-user-row', {hasText: 'Bob'}).first().click();
  await expect(page.locator('.boosts-user-details > div')).toHaveCount(3);
  for(const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    if(colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/night/);
    await page.screenshot({path: info.outputPath(colorScheme + '-boosts.png'), animations: 'disabled'});
  }
});
