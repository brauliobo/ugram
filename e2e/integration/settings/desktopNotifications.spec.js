import {expect, test} from '../telegram';
import {installAppBadge} from '../../../src/tests/fakes/badge';
import {BRAND_NOTIFICATION_BADGE_PATH} from '../../../src/config/brand';
import {setNotifySettings} from '../../../src/tests/telegramApi/world/chatlist';
import {mediaOf} from '../../../src/tests/telegramApi/world/media';

const peerUser = (user) => ({_: 'peerUser', user_id: user.id});

function getNotificationsSnapshot(page) {
  return page.evaluate(() => ({
    notifications: Notification.shown.map((n) => ({
      title: n.title,
      body: n.body,
      icon: n.icon,
      badge: n.badge,
      tag: n.tag,
      closed: n.closed
    })),
    badge: window.readAppBadge(),
    favicon: document.querySelector('link[rel="icon"]')?.getAttribute('href') || ''
  }));
}

test('shows desktop notifications with previews, avatars, mute, badge and favicon while unfocused, then opens chat on click', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const dave = world.addUser({firstName: 'Dave', phone: '15550100004'});
  const team = world.addSupergroup({title: 'Team Room', creator: alice, members: [bob]});

  mediaOf(world).setUserPhoto(bob);

  const mutedSettings = {_: 'peerNotifySettings', pFlags: {}, mute_until: 2147483647};
  world.dialogState(alice.id, peerUser(carol)).notifySettings = mutedSettings;

  world.send(alice.id, peerUser(bob), {text: 'Hi Bob'});
  world.send(alice.id, peerUser(carol), {text: 'Hi Carol'});
  world.send(alice.id, peerUser(dave), {text: 'Hi Dave'});

  await page.addInitScript(installAppBadge);
  await boot([alice]);

  // Open Dave's chat first so the window is active/awake, then switch away to another tab.
  await page.locator('.chatlist-chat', {hasText: 'Dave'}).click();
  await expect(page.locator('.chat.active .topbar .peer-title')).toHaveText('Dave');

  const otherTab = await page.context().newPage();
  await otherTab.goto('about:blank');
  await otherTab.bringToFront();

  // 1. Incoming private message from Bob (has profile photo downloaded via upload.getFile -> data: URL).
  world.send(bob.id, peerUser(alice), {text: 'Review the build'});
  await expect.poll(async() => (await getNotificationsSnapshot(page)).notifications.length).toBe(1);
  const afterBob = await getNotificationsSnapshot(page);
  expect(afterBob.notifications[0].title).toBe('Bob');
  expect(afterBob.notifications[0].body).toBe('Review the build');
  expect(afterBob.notifications[0].icon).toMatch(/^data:image\//);
  expect(afterBob.notifications[0].badge).toBe(BRAND_NOTIFICATION_BADGE_PATH);
  expect(telegram.requestsOf('upload.getFile').some((r) => r.params.location?._ === 'inputPeerPhotoFileLocation')).toBe(true);
  expect(telegram.requestsOf('account.getNotifySettings').length).toBeGreaterThan(0);

  // 2. Muted peer Carol sends a message -> suppressed (no notification, badge stays 1).
  world.send(carol.id, peerUser(alice), {text: 'Muted chatter'});
  await expect(page.locator('.chatlist-chat', {hasText: 'Carol'})).toContainText('Muted chatter');
  expect((await getNotificationsSnapshot(page)).notifications).toHaveLength(1);
  expect((await getNotificationsSnapshot(page)).badge).toBe(1);

  // 3. Incoming group/channel message from Bob in Team Room -> title formats sender @ Group, badge increments, title/favicon update.
  world.send(bob.id, team.peer, {text: 'Deploy v2 now'});
  await expect.poll(async() => (await getNotificationsSnapshot(page)).notifications.length).toBe(2);
  const afterTeam = await getNotificationsSnapshot(page);
  expect(afterTeam.notifications[1].title).toBe('Bob @ Team Room');
  expect(afterTeam.notifications[1].body).toBe('Deploy v2 now');
  expect(afterTeam.badge).toBeGreaterThanOrEqual(2);

  await expect(page).toHaveTitle(/notification/i);
  await expect.poll(async() => (await getNotificationsSnapshot(page)).favicon).toMatch(/^data:image\/png/);

  // 4. Disconnected missed messages recovered via updates.getDifference (Dave has no photo -> canvas data:image/png avatar).
  const getDiffCountBefore = telegram.requestsOf('updates.getDifference').length;
  telegram.disconnect();
  world.send(dave.id, peerUser(alice), {text: 'Offline catchup'});
  telegram.reconnect();
  await expect.poll(() => telegram.requestsOf('updates.getDifference').length).toBeGreaterThan(getDiffCountBefore);
  await expect.poll(async() => (await getNotificationsSnapshot(page)).notifications.length).toBe(3);
  const afterDave = await getNotificationsSnapshot(page);
  expect(afterDave.notifications[2].title).toBe('Dave');
  expect(afterDave.notifications[2].body).toBe('Offline catchup');
  expect(afterDave.notifications[2].icon).toMatch(/^data:image\/png/);

  // 5. Server updateServiceNotification opens a service notice popup.
  world.publish(alice.id, {
    _: 'updateServiceNotification',
    pFlags: {popup: true},
    type: 'security',
    message: 'Security notice',
    media: {_: 'messageMediaEmpty'},
    entities: []
  });
  const servicePopup = page.locator('.popup-confirmation');
  await expect(servicePopup).toBeVisible();
  await expect(servicePopup).toContainText('Security notice');
  await page.evaluate(() => {
    document.querySelector('.popup-confirmation .popup-button')?.click();
  });
  await expect(servicePopup).toHaveCount(0);

  // 6. Server updateNotifySettings disables message previews live -> next private message shows "New notification".
  const noPreviewUsers = {_: 'peerNotifySettings', pFlags: {}, show_previews: false, silent: false, mute_until: 0};
  setNotifySettings(world, alice.id, 'notifyUsers', noPreviewUsers);

  world.send(bob.id, peerUser(alice), {text: 'Hidden secret text'});
  await expect.poll(async() => (await getNotificationsSnapshot(page)).notifications.length).toBe(4);
  const afterNoPreview = await getNotificationsSnapshot(page);
  expect(afterNoPreview.notifications[3].title).toBe('Bob');
  expect(afterNoPreview.notifications[3].body).toBe('New notification');

  // 7. Clicking the Team Room notification focuses back and opens Team Room chat, clearing pending notifications and favicon/title.
  await otherTab.close();
  await page.evaluate(() => {
    const target = Notification.shown.find((n) => n.title === 'Bob @ Team Room');
    target.click();
  });
  await page.bringToFront();

  await expect(page.locator('.chat.active .topbar .peer-title')).toHaveText('Team Room');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Deploy v2 now'})).toBeVisible();
  await expect(page).toHaveTitle('Ugram');
  await expect.poll(async() => {
    const snap = await getNotificationsSnapshot(page);
    return {
      faviconEndsWithLogo: snap.favicon.endsWith('assets/img/ugram-logo.svg'),
      teamClosed: snap.notifications.find((n) => n.title === 'Bob @ Team Room')?.closed
    };
  }).toEqual({
    faviconEndsWithLogo: true,
    teamClosed: true
  });
});
