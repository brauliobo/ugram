import {expect, test} from '../telegram';

test('V01: open photo and video in viewer, refresh expired reference, step, zoom, flip, rotate, save, and view avatar photos and gifts', async({page, telegram, boot}) => {
  const {world} = telegram;
  const {media} = world.files;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  media.setUserPhoto(alice, {width: 160, height: 160});
  media.setUserPhoto(alice, {width: 200, height: 200});
  media.setUserPhoto(bob, {width: 160, height: 160});
  media.setUserPhoto(bob, {width: 200, height: 200});
  media.addPinnedGift(bob, {title: 'Rose', model: 'Rose', pattern: 'Petals', backdrop: 'Night'});

  const photoSent = media.sendPhoto(bob, alice, {
    caption: 'First photo',
    width: 1200,
    height: 900,
    thumbWidth: 640,
    thumbHeight: 480,
    minBytes: 80_000
  });
  media.sendVideo(bob, alice, {
    caption: 'Second video',
    width: 64,
    height: 64,
    duration: 2
  });

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const photoBubble = page.locator('.bubble', {hasText: 'First photo'});
  const photoBubbleImg = photoBubble.locator('img.media-photo:not(.thumbnail)');
  await expect(photoBubbleImg).toBeVisible();
  await expect(photoBubble.locator('.preloader-container')).toHaveCount(0);
  await expect.poll(() => photoBubbleImg.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);

  // Open the video first so messages.search has already loaded the gallery, then expire the photo's file_reference
  // before stepping back to it so Media Viewer triggers FILE_REFERENCE_EXPIRED -> messages.getMessages refresh.
  const videoBubble = page.locator('.bubble', {hasText: 'Second video'});
  await expect(videoBubble.locator('.preloader-container')).toHaveCount(0);
  await videoBubble.locator('video.media-video').first().click();

  const viewer = page.locator('.media-viewer-whole.active');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.media-viewer-caption')).toContainText('Second video');
  const viewerVideo = viewer.locator('.media-viewer-movers video');
  await expect(viewerVideo).toBeVisible();
  await expect.poll(() => viewerVideo.evaluate((v) => v.videoWidth)).toBe(64);
  expect(telegram.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterPhotoVideo')).toBe(true);

  world.files.expire(photoSent.message);

  await viewer.locator('.media-viewer-switcher-left').click();
  await expect(viewer.locator('.media-viewer-caption')).toContainText('First photo');

  const viewerImg = viewer.locator('.media-viewer-movers img').last();
  await expect.poll(() => viewerImg.evaluate((el) => el.complete && el.naturalWidth)).toBe(1200);

  // Verify FILE_REFERENCE_EXPIRED triggered messages.getMessages refresh and multipart upload.getFile download.
  const getFileReqs = telegram.requestsOf('upload.getFile');
  expect(getFileReqs.some((r) => r.error?.type === 'FILE_REFERENCE_EXPIRED')).toBe(true);
  expect(telegram.requestsOf('messages.getMessages').length).toBeGreaterThan(0);
  expect(getFileReqs.some((r) => !r.error && Number(r.params.offset) === 65536)).toBe(true);

  // Step forward to the video and back again.
  await viewer.locator('.media-viewer-switcher-right').click();
  await expect(viewer.locator('.media-viewer-caption')).toContainText('Second video');
  await viewer.locator('.media-viewer-switcher-left').click();
  await expect(viewer.locator('.media-viewer-caption')).toContainText('First photo');

  // Zoom via topbar zoom-in button (proving viewer topbar sits above multimodal bar) + flip, rotate, save.
  const movers = viewer.locator('.media-viewer-movers');
  await viewer.locator('.media-viewer-topbar .media-viewer-buttons > button').nth(-2).click();
  await expect.poll(() => movers.evaluate((el) => el.style.transform)).toContain('scale(');
  await expect(viewer.locator('.zoom-container.is-visible')).toBeVisible();

  await viewer.locator('.media-viewer-movers img').last().click({button: 'right'});
  const ctxMenu = page.locator('.btn-menu.contextmenu.active');
  await expect(ctxMenu).toBeVisible();
  await ctxMenu.locator('.media-viewer-context-flip-x').click();
  await expect(ctxMenu).toHaveCount(0);
  await expect.poll(() => movers.evaluate((el) => el.style.transform)).toContain('scale(-');

  await viewer.locator('.media-viewer-movers img').last().click({button: 'right'});
  await expect(ctxMenu).toBeVisible();
  await ctxMenu.locator('.media-viewer-context-rotate').click();
  await expect(ctxMenu).toHaveCount(0);
  await expect.poll(() => movers.evaluate((el) => el.style.transform)).toContain('rotate(-90deg)');

  // Save via context menu Save As.
  const downloadPromise = page.waitForEvent('download');
  await viewer.locator('.media-viewer-movers img').last().click({button: 'right'});
  await expect(ctxMenu).toBeVisible();
  const downloadBtn = ctxMenu.locator('.media-viewer-context-download');
  await expect(downloadBtn).toBeVisible();
  await downloadBtn.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBeTruthy();

  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // Open Bob's profile, browse his avatar photos and pinned gift.
  await page.locator('.chat.active .topbar .chat-info').click();
  const profileAvatar = page.locator('button.profile-avatar-button');
  await expect(profileAvatar).toBeVisible();
  await profileAvatar.click();

  const detailViewer = page.getByTestId('profile-detail-viewer');
  await expect(detailViewer).toBeVisible();
  await expect(page.getByTestId('profile-avatar-viewer')).toBeVisible();
  await expect(detailViewer).toContainText('1 of 2');
  await page.getByTestId('profile-detail-viewer-next').click();
  await expect(detailViewer).toContainText('2 of 2');
  await page.keyboard.press('Escape');
  await expect(detailViewer).toHaveCount(0);

  await expect.poll(() => telegram.requestsOf('payments.getSavedStarGifts').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('payments.getSavedStarGifts')).toHaveLength(1);
  const modalBody = page.getByTestId('peer-profile-modal-body');
  const pinnedGift = modalBody.getByTestId('peer-profile-pinned-gifts').locator('.profile-pinned-gift').first();
  await expect(pinnedGift).toBeVisible();
  await modalBody.evaluate((el) => {
    el.scrollTo({top: el.scrollHeight, behavior: 'instant'});
  });
  await pinnedGift.click();
  await expect(page.getByTestId('profile-gift-viewer')).toBeVisible();
  await expect(detailViewer).toContainText('Rose');
  await page.keyboard.press('Escape');
  await expect(detailViewer).toHaveCount(0);
});
