import {expect, test} from '../telegram';

test('P04: show initials, update the chat and list photo, and play the new profile video', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'New profile photo'});
  await boot([alice]);

  const row = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await row.click();
  const header = page.locator('.chat.active .topbar .chat-info');
  for(const surface of [row, header]) {
    await expect(surface.locator('.avatar-abbreviation')).toHaveText('B');
  }

  const update = (options) => {
    world.files.media.setUserPhoto(bob, {stripped: false, ...options});
    world.publish(alice.id, {_: 'updateUser', user_id: bob.id});
  };
  const photos = telegram.hold('upload.getFile', ({location}) => location._ === 'inputPeerPhotoFileLocation');
  update({width: 160, height: 160});
  await expect.poll(() => photos.requests.length).toBeGreaterThan(0);
  await expect(row.locator('.avatar-abbreviation')).toHaveText('B');
  photos.release();

  for(const surface of [row, header]) {
    await expect(surface.locator('img.avatar-photo')).toHaveJSProperty('naturalWidth', 80);
  }
  update({width: 192, height: 192, animated: true});
  for(const surface of [row, header]) {
    await expect(surface.locator('img.avatar-photo')).toHaveJSProperty('naturalWidth', 96);
  }

  await header.click();
  const video = page.locator('.profile-avatar-button video.avatar-video');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element) => element.currentTime)).toBeGreaterThan(0);
  await expect(video).toHaveJSProperty('loop', true);
  expect(telegram.requestsOf('users.getFullUser').length).toBeGreaterThan(0);
});
