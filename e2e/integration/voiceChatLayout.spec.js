import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expect, test} from './telegram';

test.use({
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
  }
});

test('adapts the voice chat popup layout at 390px phone width', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = world.addSupergroup({title: 'Design room', creator: alice, members: [bob]});
  world.send(bob.id, group.peer, {text: 'Joining now'});

  const {groupCallsOf} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/groupCalls.mjs')).href);
  const calls = groupCallsOf(telegram);
  const {call} = calls.create(group, alice.id, {title: 'Design room'});
  calls.join(call, bob.id, {_: 'peerUser', user_id: bob.id}, {muted: true});

  await boot([alice]);
  await expect(page.locator('.pinned-call:not(.hide)')).toHaveCount(0);

  await page.locator('.chatlist-chat', {hasText: 'Design room'}).click();
  await page.locator('.chat.active .pinned-group-call-action-button', {hasText: 'Join'}).click();
  await page.locator('.topbar-call-title', {hasText: 'Design room'}).click();

  const popup = page.getByTestId('group-call-popup');
  await expect(popup).toBeVisible();
  await expect(popup.getByRole('heading', {name: 'Design room'})).toBeVisible();
  await expect(popup.locator('.group-call-participant')).toHaveCount(2);
  const desktopColumns = await popup.locator('.group-call-native__body').evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(desktopColumns.split(' ')).toHaveLength(2);

  await page.setViewportSize({width: 390, height: 700});
  await expect(popup.locator('.group-call-native__participants')).toBeVisible();
  const bodyColumns = await popup.locator('.group-call-native__body').evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(bodyColumns.split(' ')).toHaveLength(1);

  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  const plate = page.locator('.pinned-call:not(.hide)');
  await expect(plate.locator('.topbar-call-title')).toHaveText('Design room');
  expect(await plate.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await plate.locator('.topbar-call-mic-btn').click();
  await telegram.request('phone.editGroupCallParticipant', (params) => params.muted === false);
  await plate.locator('.topbar-call-end-btn').click();
  await telegram.request('phone.leaveGroupCall');
  await expect(plate).toHaveCount(0);
});
