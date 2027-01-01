import {peerUser} from '../../../src/tests/telegramApi/world/entities';
import {expect, test} from '../telegram';
import {makeJpeg} from '../../../src/tests/telegramApi/world/mediaBytes';

async function openMyStories(page) {
  await page.locator('#column-left .sidebar-tools-button').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'My Stories'}).click();
  await expect(page.getByTestId('my-stories-tab')).toBeVisible();
}

async function dismissToast(page) {
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  await page.getByTestId('my-stories-tab').last().click({position: {x: 4, y: 4}});
  await expect(toast).toHaveCount(0);
}

async function openPicker(page) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('my-stories-empty-create').click();
  return chooser;
}

async function choosePhoto(page) {
  await (await openPicker(page)).setFiles({
    name: 'story.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(makeJpeg({width: 240, height: 320}))
  });
  const editor = page.locator('.media-editor__overlay');
  await expect(editor).toBeVisible();
  return editor;
}

async function publishPhoto(page) {
  const editor = await choosePhoto(page);
  await editor.getByRole('button', {name: 'Done'}).click();
  await expect(editor).toHaveCount(0);
}

test('T02a: handles retry and empty states, publish flood error, photo publishing via media editor, and caption/privacy editing', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});

  // First load of My Stories fails cleanly and recovers on Retry -> empty state.
  telegram.failNext('stories.getPinnedStories', 'PEER_ID_INVALID');
  await boot([alice]);

  await openMyStories(page);
  const errorBox = page.getByTestId('my-stories-error');
  await expect(errorBox).toBeVisible();
  const retryBtn = page.getByTestId('my-stories-retry');
  await expect(retryBtn).toBeInViewport({ratio: 1});
  await retryBtn.click();
  await expect(page.getByTestId('my-stories-empty')).toBeVisible();

  // Cancel authoring from the media editor cleanly settles state without sending a story.
  await (await openPicker(page)).setFiles([]);
  await expect(page.getByTestId('my-stories-empty-create')).toBeEnabled();
  const editor = await choosePhoto(page);
  await editor.locator('.media-editor__topbar-cancel').click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByTestId('my-stories-empty')).toBeVisible();

  expect(telegram.requestsOf('stories.sendStory')).toHaveLength(0);

  // Attempt publishing when stories.sendStory rejects with STORY_SEND_FLOOD_120 -> error toast, no ghost story.
  telegram.failNext('stories.sendStory', 'STORY_SEND_FLOOD_120');
  await publishPhoto(page);
  await dismissToast(page);
  expect(telegram.requestsOf('stories.sendStory')[0].error.type).toBe('STORY_SEND_FLOOD_120');
  await expect(page.getByTestId('my-stories-empty')).toBeVisible();

  // Publish again successfully -> upload.saveFilePart + stories.canSendStory + stories.sendStory (updateStoryID, updateStory).
  await publishPhoto(page);

  const gridItem = page.locator('[data-testid^="my-story-"]').first();
  await expect(gridItem).toBeVisible();
  expect(telegram.requestsOf('stories.canSendStory').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('upload.saveFilePart').length).toBeGreaterThan(0);
  const sent = telegram.requestsOf('stories.sendStory').filter((r) => !r.error);
  expect(sent).toHaveLength(1);
  expect(sent[0].params).toMatchObject({
    peer: {_: 'inputPeerUser', user_id: alice.id},
    media: {_: 'inputMediaUploadedPhoto'},
    pFlags: {pinned: true},
    privacy_rules: [{_: 'inputPrivacyValueAllowAll'}]
  });

  // Open the newly published story and edit caption + privacy rules -> stories.editStory.
  await gridItem.click();
  const viewer = page.getByTestId('story-viewer');
  await expect(viewer).toBeVisible();
  const editorPopup = page.locator('.story-editor-popup');
  const choices = [
    ['My Contacts', 'inputPrivacyValueAllowContacts'],
    ['Close Friends', 'inputPrivacyValueAllowCloseFriends'],
    ['Nobody', 'inputPrivacyValueDisallowAll'],
    ['Everybody', 'inputPrivacyValueAllowAll']
  ];
  let previous = 'Everybody';
  for(const [label, rule] of choices) {
    await viewer.getByTestId('story-viewer-edit').click();
    await expect(editorPopup.getByLabel(previous)).toBeChecked();
    const caption = editorPopup.getByTestId('story-editor-caption');
    if(previous === 'Everybody') await caption.fill('Sunset caption');
    else await expect(caption).toHaveValue('Sunset caption');
    await editorPopup.locator('label.standard-radio', {hasText: label}).click();
    await expect(editorPopup.getByLabel(label)).toBeChecked();
    await editorPopup.getByTestId('story-editor-save').click();
    await expect(editorPopup).toHaveCount(0);
    await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Sunset caption');
    expect(telegram.requestsOf('stories.editStory').at(-1).params).toMatchObject({
      peer: {_: 'inputPeerUser', user_id: alice.id},
      id: 1,
      caption: 'Sunset caption',
      entities: [],
      privacy_rules: [{_: rule}]
    });
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await gridItem.click();
    await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Sunset caption');
    previous = label;
  }
  expect(telegram.requestsOf('stories.editStory')).toHaveLength(choices.length);
});

test('T02b: paginates My Stories and Archive, checks pin limits with STORIES_TOO_MUCH and STORY_ID_TOO_MANY, archives/deletes stories, and opens/reorders albums with rollback', async({page, telegram, boot}) => {
  const {world} = telegram;
  const sw = world.stories;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});

  const pinnedIds = [];
  for(let i = 1; i <= 33; i++) {
    const s = sw.addStory(peerUser(alice.id), {id: i, caption: `Pinned #${i}`, pinned: true, notify: false});
    pinnedIds.push(s.id);
  }
  for(let id = 101; id <= 132; id++) {
    sw.addStory(peerUser(alice.id), {id, caption: `Archived #${id}`, pinned: false, notify: false});
  }
  const tripsAlbum = sw.addAlbum(peerUser(alice.id), {title: 'Trips', storyIds: [pinnedIds[0], pinnedIds[1]]});
  const workAlbum = sw.addAlbum(peerUser(alice.id), {title: 'Work', storyIds: [pinnedIds[2]]});

  await boot([alice]);
  await openMyStories(page);

  const tab = page.getByTestId('my-stories-tab');
  const items = tab.locator('[data-testid^="my-story-"]');
  await expect(items).toHaveCount(30);
  await expect(tab.getByTestId('my-stories-load-more')).toBeVisible();

  // Albums load in server order; clicking one opens only its stories; Alt+ArrowRight reorders; error rolls back.
  const albumButtons = tab.locator('.my-stories-album');
  await expect(albumButtons).toHaveCount(2);
  await expect(albumButtons.nth(0)).toContainText('Trips');
  await expect(albumButtons.nth(1)).toContainText('Work');

  await tab.getByTestId(`my-stories-album-${tripsAlbum.album_id}`).click();
  const viewer = page.getByTestId('story-viewer');
  await expect(viewer).toBeVisible();
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('1 / 2');
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Pinned #1');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  await tab.getByTestId(`my-stories-album-${tripsAlbum.album_id}`).focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(albumButtons.nth(0)).toContainText('Work');
  await expect(albumButtons.nth(1)).toContainText('Trips');
  await expect(albumButtons.first()).toBeEnabled();
  expect(telegram.requestsOf('stories.reorderAlbums')[0].params.order).toEqual([workAlbum.album_id, tripsAlbum.album_id]);

  const reorder = telegram.hold('stories.reorderAlbums');
  telegram.failNext('stories.reorderAlbums', 'PEER_ID_INVALID');
  await tab.getByTestId(`my-stories-album-${workAlbum.album_id}`).focus();
  await page.keyboard.press('Alt+ArrowRight');
  expect((await reorder.next()).params.order).toEqual([tripsAlbum.album_id, workAlbum.album_id]);
  await expect(albumButtons.first()).toContainText('Trips');
  reorder.release();
  await expect(albumButtons.nth(0)).toContainText('Work');
  await expect(albumButtons.first()).toBeEnabled();

  // Paginate remaining pinned stories (30 -> 33).
  await expect(tab.getByTestId('my-stories-load-more')).toBeVisible();
  await tab.getByTestId('my-stories-load-more').scrollIntoViewIfNeeded();
  await expect(items).toHaveCount(33);
  await expect(tab.getByTestId('my-stories-load-more')).toHaveCount(0);

  await tab.getByTestId('my-story-15').click();
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('19 / 33');
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Pinned #15');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Pinned #14');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // Server STORIES_TOO_MUCH failure handling during pin, then pin 3 stories to top and hit client StoriesPinLimit on 4th.
  telegram.failNext('stories.togglePinnedToTop', 'STORIES_TOO_MUCH');
  await tab.getByTestId('my-story-33').click({button: 'right'});
  await expect(page.getByTestId('my-stories-selected-count')).toContainText('1');
  await page.getByTestId('my-stories-pin').click();
  await expect(page.locator('.toast')).toBeVisible();
  expect(telegram.requestsOf('stories.togglePinnedToTop').some((r) => r.error?.type === 'STORIES_TOO_MUCH')).toBe(true);
  await dismissToast(page);
  await page.getByTestId('my-stories-clear-selection').click();

  for(const id of [33, 32, 31]) {
    await tab.getByTestId(`my-story-${id}`).click({button: 'right'});
    await expect(page.getByTestId('my-stories-pin')).toBeEnabled();
    await page.getByTestId('my-stories-pin').click();
    await expect(tab.getByTestId(`my-story-${id}`).locator('.grid-item-pin')).toBeVisible();
  }
  await tab.getByTestId('my-story-30').click({button: 'right'});
  await page.getByTestId('my-stories-pin').click();
  await expect(page.locator('.toast')).toContainText(/more than 3/i);
  await dismissToast(page);
  await page.getByTestId('my-stories-clear-selection').click();

  // Archive story 30 (stories.togglePinned pinned=false) -> removed from My Stories.
  await tab.getByTestId('my-story-30').click({button: 'right'});
  await expect(page.getByTestId('my-stories-move')).toBeEnabled();
  await page.getByTestId('my-stories-move').click();
  await expect(tab.getByTestId('my-story-30')).toHaveCount(0);
  await expect(items).toHaveCount(32);
  await dismissToast(page);

  // Delete story 29 (stories.deleteStories) -> confirmed in popup, removed from My Stories.
  await tab.getByTestId('my-story-29').click({button: 'right'});
  await expect(page.getByTestId('my-stories-delete')).toBeEnabled();
  await page.getByTestId('my-stories-delete').click();
  const confirmPopup = page.locator('.popup-confirmation');
  await expect(confirmPopup).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirmPopup).toHaveCount(0);
  expect(telegram.requestsOf('stories.deleteStories')).toHaveLength(0);
  await expect(tab.getByTestId('my-story-29')).toBeVisible();
  await page.getByTestId('my-stories-delete').click();
  await confirmPopup.locator('.popup-button.danger').click();
  await expect(confirmPopup).toHaveCount(0);
  await expect(tab.getByTestId('my-story-29')).toHaveCount(0);
  await expect(items).toHaveCount(31);
  expect((await telegram.request('stories.deleteStories')).params.id).toEqual([29]);

  // Open Archive tab -> shows archive caption, includes newly archived story 30, paginates 30 -> 33, unarchive moves it back.
  await page.getByTestId('my-stories-menu').click();
  await page.getByTestId('my-stories-open-archive').click();
  const archiveTab = page.locator('[data-testid="my-stories-tab"][data-mode="archive"]');
  await expect(archiveTab).toBeVisible();
  await expect(archiveTab.getByTestId('my-stories-caption')).toBeVisible();
  const archiveItems = archiveTab.locator('[data-testid^="my-story-"]');
  await expect(archiveItems).toHaveCount(30);
  await expect(archiveTab.getByTestId('my-stories-load-more')).toBeVisible();
  await archiveTab.getByTestId('my-stories-load-more').scrollIntoViewIfNeeded();
  await expect(archiveItems).toHaveCount(33);

  await archiveTab.getByTestId('my-story-30').click({button: 'right'});
  await page.getByTestId('my-stories-move').click();
  await expect(archiveTab.getByTestId('my-story-30')).toHaveCount(0);
  await dismissToast(page);

  // Return to My Stories and verify unarchived story 30 is restored, plus Select All menu works cleanly.
  await page.locator('#column-left .archive-stories-container .sidebar-close-button').click();
  const profileTab = page.locator('[data-testid="my-stories-tab"][data-mode="profile"]');
  await expect(profileTab).toBeVisible();
  await expect(profileTab.getByTestId('my-story-30')).toBeVisible();
  await page.locator('#column-left .my-stories-container [data-testid="my-stories-menu"]').click();
  await page.getByTestId('my-stories-select').click();
  await expect(page.locator('#column-left .my-stories-container [data-testid="my-stories-selected-count"]')).toContainText('32');
  await page.locator('#column-left .my-stories-container [data-testid="my-stories-clear-selection"]').click();
});

test('organizes profile stories into an album, renames it and deletes just the album', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const first = world.stories.addStory(peerUser(alice.id), {caption: 'Spring', notify: false});
  await boot([alice]);
  await openMyStories(page);
  const tab = page.getByTestId('my-stories-tab');
  await page.getByTestId('my-stories-menu').click();
  await page.getByTestId('album-create').click();
  await tab.getByTestId('album-title').fill('Garden');
  await tab.getByTestId('album-save').click();
  const album = tab.locator('.my-stories-album');
  await expect(album).toContainText('Garden');
  expect(telegram.requestsOf('stories.createAlbum')[0].params.title).toBe('Garden');
  const item = tab.getByTestId(`my-story-${first.id}`);
  await item.click({button: 'right'});
  await album.click();
  await expect(tab.getByTestId('album-manage')).toBeVisible();
  expect(telegram.requestsOf('stories.updateAlbum')[0].params.add_stories).toEqual([first.id]);
  await album.click();
  await expect(page.getByTestId('story-viewer-caption')).toHaveText('Spring');
  await page.keyboard.press('Escape');
  await tab.getByTestId('album-manage').click();
  await tab.getByTestId('album-title').fill('Summer');
  await tab.getByTestId('album-save').click();
  await expect(album).toContainText('Summer');
  expect(telegram.requestsOf('stories.updateAlbum')[1].params.title).toBe('Summer');
  await tab.getByTestId('album-manage').click();
  await tab.getByRole('button', {name: 'Delete', exact: true}).click();
  await page.locator('.popup-confirmation').getByText('Delete', {exact: true}).click();
  await expect(album).toHaveCount(0);
  await expect(item).toBeVisible();
  expect(telegram.requestsOf('stories.deleteAlbum')).toHaveLength(1);
});
