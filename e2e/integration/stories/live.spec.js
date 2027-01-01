import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {peerUser} from '../../../src/tests/telegramApi/world/entities';
import {expect, test} from '../telegram';

test('starts a live story for contacts, watches the stream and ends it', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  await boot([alice]);
  await page.locator('#column-left .sidebar-tools-button').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'My Stories'}).click();
  await page.getByTestId('my-stories-menu').click();
  await page.getByTestId('story-go-live').click();
  const popup = page.getByTestId('rtmp-start-stream-popup');
  await expect(popup).toContainText('My Contacts');
  await popup.locator('.rtmp-popup-button').click();
  const viewer = page.locator('.media-viewer-whole.live');
  await expect(viewer).toBeVisible();
  expect(telegram.requestsOf('stories.startLive')[0].params).toMatchObject({
    pFlags: {rtmp_stream: true}, privacy_rules: [{_: 'inputPrivacyValueAllowContacts'}]
  });
  await telegram.request('upload.getFile', params => params.location?._ === 'inputGroupCallStream');
  await viewer.locator('.right-controls .btn-menu-toggle').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'End Live Stream'}).click();
  await telegram.request('phone.discardGroupCall');
  await expect(viewer).toHaveCount(0);
});

test('watches a contact’s live story and leaves without ending the stream', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const bob = world.addUser({firstName: 'Bob'});
  world.addContact(alice, bob);
  const {groupCallsOf} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/groupCalls.mjs')).href);
  const call = groupCallsOf(telegram).newCall(bob.id, {rtmpStream: true});
  const story = world.stories.addStory(peerUser(bob.id), {
    media: {_: 'messageMediaVideoStream', pFlags: {rtmp_stream: true}, call: call.inputFor(bob.id)},
    notify: false, pinned: false
  });
  await boot([alice]);
  await page.getByTestId('stories-rail').locator('.stories-rail-item').click();
  const viewer = page.locator('.media-viewer-whole.live');
  await expect(viewer).toBeVisible();
  await telegram.request('upload.getFile', params => params.location?._ === 'inputGroupCallStream');
  await expect(viewer.getByTestId('rtmp-admin-stream')).toHaveCount(0);
  await viewer.locator('.media-viewer-buttons > button:last-child').click();
  await telegram.request('phone.leaveGroupCall');
  await expect(viewer).toHaveCount(0);
  expect(telegram.requestsOf('phone.discardGroupCall')).toHaveLength(0);
  expect((await telegram.request('stories.readStories')).params.max_id).toBe(story.id);
});
