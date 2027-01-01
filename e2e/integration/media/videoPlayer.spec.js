import {expect, test} from '../telegram';

test('V02: play video, change speed, hold for 2x, storyboard preview, frame step, PiP, and unsupported codec toast', async({page, telegram, boot}) => {
  const {world} = telegram;
  const {media} = world.files;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  const storyboardImg = media.photo({width: 320, height: 90, thumb: false, stripped: false});
  const storyboardImgDoc = media.registerDocument({
    mimeType: 'image/jpeg',
    bytes: media.photos.get(storyboardImg.id).bytesByType.get('x'),
    width: 320,
    height: 90,
    attributes: [{_: 'documentAttributeImageSize', w: 320, h: 90}]
  });
  const storyboardMapDoc = media.registerDocument({
    mimeType: 'application/x-tgstoryboardmap',
    bytes: new TextEncoder().encode('preview.jpg\nwidth=160\nheight=90\n0,0,0\n2,160,0\n'),
    attributes: [{_: 'documentAttributeFilename', file_name: `storyboard:${storyboardImgDoc.id}`}]
  });

  const clip = media.sendVideo(bob, alice, {
    caption: 'Tutorial clip',
    width: 64,
    height: 64,
    duration: 60,
    frames: 60,
    minBytes: 600_000
  });
  clip.message.media.alt_documents = [storyboardImgDoc, storyboardMapDoc];

  media.sendVideo(bob, alice, {
    caption: 'Unsupported clip',
    width: 64,
    height: 64,
    duration: 2,
    bytes: new Uint8Array(2048).fill(0x55)
  });

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const clipBubble = page.locator('.bubble', {hasText: 'Tutorial clip'});
  const clipTrigger = clipBubble.locator('video.media-video').first();
  await expect(clipTrigger).toBeVisible();
  await expect(clipBubble.locator('.preloader-container')).toHaveCount(0);
  await clipTrigger.click();

  const viewer = page.locator('.media-viewer-whole.active');
  await expect(viewer).toBeVisible();
  const player = viewer.locator('.ckin__player');
  await expect(player).toBeVisible();
  const video = player.locator('video.ckin__video');
  await expect.poll(() => video.evaluate((v) => v.videoWidth)).toBe(64);
  await expect.poll(() => video.evaluate((v) => v.duration)).toBeGreaterThanOrEqual(3);
  expect(telegram.requestsOf('upload.getFile').some((r) => !r.error && Number(r.params.offset) === 524288)).toBe(true);

  const url = await video.evaluate(v => v.currentSrc);
  expect(url).toContain('/stream/');
  await expect.poll(() => page.evaluate(async() => (await window.__ugram.dispatch('storage.stats')).streamSize))
    .toBeGreaterThan(0);
  const seek = async() => page.evaluate(async src => {
    const response = await fetch(src, {headers: {Range: 'bytes=524288-524303'}});
    return {status: response.status, bytes: [...new Uint8Array(await response.arrayBuffer())]};
  }, url);
  const expected = [...media.documents.get(clip.message.media.document.id).bytes.slice(524288, 524304)];
  expect(await seek()).toEqual({status: 206, bytes: expected});
  const requests = () => telegram.requestsOf('upload.getFile').filter(r => Number(r.params.offset) === 524288).length;
  const before = requests();
  expect(await seek()).toEqual({status: 206, bytes: expected});
  expect(requests()).toBe(before);

  // Speed menu: preset + slider + Escape.
  const rateBtn = page.getByTestId('video-playback-rate');
  await rateBtn.click();
  await expect(page.getByTestId('playback-speed-menu')).toBeVisible();
  await page.getByTestId('playback-speed-option-1.5').click();
  await expect.poll(() => video.evaluate((v) => v.playbackRate)).toBe(1.5);

  await rateBtn.click();
  await page.getByTestId('playback-speed-slider').fill('2.5');
  await expect.poll(() => video.evaluate((v) => v.playbackRate)).toBe(2.5);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('playback-speed-menu')).toHaveCount(0);

  await rateBtn.click();
  await page.getByTestId('playback-speed-option-1').click();
  await expect.poll(() => video.evaluate((v) => v.playbackRate)).toBe(1);

  // Hold for 2x and drag horizontally, then release to restore 1x.
  const box = await video.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByTestId('speed-drag-value')).toBeVisible();
  await expect.poll(() => video.evaluate((v) => v.playbackRate)).toBe(2);
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2);
  await expect.poll(() => video.evaluate((v) => v.playbackRate)).toBeGreaterThan(2);
  await page.mouse.up();
  await expect(page.getByTestId('speed-drag-value')).toHaveCount(0);
  await expect.poll(() => video.evaluate((v) => v.playbackRate)).toBe(1);

  // Storyboard preview on progress line hover (controls show-time activates after ControlsHover debounce).
  const progress = player.locator('.progress-line').first();
  await progress.hover();
  await expect(player).toHaveClass(/show-time/);
  const progBox = await progress.boundingBox();
  await page.mouse.move(progBox.x + progBox.width * 0.6, progBox.y + progBox.height / 2);
  const previewCanvas = page.getByTestId('media-preview');
  await expect(previewCanvas).toBeVisible();
  await expect.poll(() => previewCanvas.evaluate((c) => c.getContext('2d').getImageData(1, 1, 1, 1).data[3])).toBeGreaterThan(0);

  // Pause and frame-step with "." and ",".
  await player.locator('.left-controls .toggle').click();
  await expect.poll(() => video.evaluate((v) => v.paused)).toBe(true);
  const t0 = await video.evaluate((v) => v.currentTime);
  await page.keyboard.press('.');
  await expect(page.getByTestId('frame-step-osd')).toContainText('+1 frame');
  expect(await video.evaluate((v) => v.currentTime)).toBeGreaterThan(t0);
  await page.keyboard.press(',');
  await expect(page.getByTestId('frame-step-osd')).toContainText('-1 frame');

  const seekToggle = await player.evaluate((element) => {
    const video = element.querySelector('video.ckin__video');
    const toggle = element.querySelector('.left-controls .toggle');
    video.currentTime = video.duration / 2;
    toggle.click();
    const startedDuringSeek = video.seeking && !video.paused;
    toggle.click();
    return startedDuringSeek && video.paused;
  });
  expect(seekToggle).toBe(true);
  await expect(video).toHaveJSProperty('seeking', false);

  // Resume playback, then enter and exit Picture-in-Picture via player button (when enabled in Chromium).
  await player.locator('.left-controls .toggle').click();
  await expect.poll(() => video.evaluate((v) => v.paused)).toBe(false);
  const pipEnabled = await page.evaluate(() => Boolean(document.pictureInPictureEnabled));
  if(pipEnabled) {
    const pipBtn = player.locator('.right-controls > button.default__button:not(.ckin__fullscreen-btn)').last();
    await pipBtn.click();
    await expect.poll(() => page.evaluate(() => Boolean(document.pictureInPictureElement))).toBe(true);
    await page.evaluate(() => document.exitPictureInPicture().catch(() => {}));
    await expect.poll(() => page.evaluate(() => Boolean(document.pictureInPictureElement))).toBe(false);
    await expect(viewer).toBeVisible();
  }

  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // Open the corrupted/unsupported codec video and verify fallback error toast appears.
  const badBubble = page.locator('.bubble', {hasText: 'Unsupported clip'});
  await badBubble.locator('video.media-video, img.media-photo:not(.thumbnail)').last().click();
  await expect(page.locator('.toast')).toBeVisible();
});
