import {expect, test} from '../telegram';

const OBJECT_URL_GRACE = 30_000;
const REVOKE_TIMEOUT = OBJECT_URL_GRACE + 15_000;

test('V05: scroll through hundreds of media chats triggering cache eviction; images, avatars, videos and artwork still display', async({page, telegram, boot}) => {
  const {world} = telegram;
  const {media} = world.files;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  // 9 chats x 14 albums x 10 tiny photos = 1,260 unique photos (> 512 thumbs LRU): Bob's URL is evicted, then revoked after the grace period.
  // All 10 dialogs (Bob + MediaChat01..09) stay rendered simultaneously in the chat list viewport.
  const mediaPeers = [];
  for(let i = 1; i <= 9; i++) {
    const label = `MediaChat${String(i).padStart(2, '0')}`;
    const user = world.addUser({firstName: label, phone: `15550100${String(10 + i).padStart(2, '0')}`});
    media.setUserPhoto(user, {width: 64, height: 64});
    for(let a = 0; a < 14; a++) {
      media.sendAlbum(user, alice, Array.from({length: 10}, (_, k) => ({
        type: 'photo',
        width: 32,
        height: 32,
        thumb: false,
        stripped: false,
        ...(k === 0 ? {caption: `${label}-album-${a}`} : {})
      })));
    }
    mediaPeers.push({user, label});
  }

  // Send Bob last so he sits at the top of the chat list.
  media.setUserPhoto(bob, {width: 80, height: 80});
  media.sendPhoto(bob, alice, {caption: 'Pinned return photo', width: 120, height: 90, thumb: false, stripped: false});
  media.sendVideo(bob, alice, {caption: 'Return clip', width: 64, height: 64, duration: 2});
  media.sendAudio(bob, alice, {
    title: 'Session Track',
    performer: 'Cache Band',
    duration: 300,
    fileName: 'session.mp3',
    thumb: true
  });

  await boot([alice]);

  // Open Bob first: capture his initial photo blob URL, avatar, and start playing audio with pinned artwork.
  const bobRow = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(bobRow).toBeVisible();
  await bobRow.click();

  const returnBubble = page.locator('.bubble', {hasText: 'Pinned return photo'});
  const returnImg = returnBubble.locator('img.media-photo:not(.thumbnail)');
  await expect(returnImg).toBeVisible();
  await expect.poll(() => returnImg.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  const initialPhotoSrc = await returnImg.getAttribute('src');
  expect(initialPhotoSrc).toMatch(/^blob:/);

  const bobTopbarAvatar = page.locator('.chat.active .topbar img.avatar-photo').last();
  await expect.poll(() => bobTopbarAvatar.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  const initialAvatarSrc = await bobTopbarAvatar.getAttribute('src');
  expect(initialAvatarSrc).toMatch(/^blob:/);

  const audioBubble = page.locator('.chat.active audio-element:not(.is-voice)', {hasText: 'Session Track'});
  await audioBubble.locator('.audio-toggle').click();
  await expect(page.getByTestId('chat-audio-plate')).toBeVisible();
  await expect.poll(() => page.evaluate(() => ({
    hasBlobArtwork: (navigator.mediaSession?.metadata?.artwork?.[0]?.src || '').startsWith('blob:'),
    playing: [...document.querySelectorAll('audio')].some((a) => !a.paused)
  }))).toEqual({hasBlobArtwork: true, playing: true});
  const pinnedArtworkUrl = await page.evaluate(() => navigator.mediaSession?.metadata?.artwork?.[0]?.src || '');
  expect(pinnedArtworkUrl).toMatch(/^blob:/);

  // Browse and scroll all 9 media chats so their photos evict Bob's unpinned URL.
  for(const {label} of mediaPeers) {
    await page.locator('.chatlist-chat', {hasText: label}).click();
    const activeChat = page.locator('.chat.active');
    const scrollable = activeChat.locator('.bubbles .scrollable-y');
    const firstAlbum = activeChat.locator('.bubble', {hasText: `${label}-album-0`});
    await expect(activeChat.locator('.bubble', {hasText: `${label}-album-13`})).toBeVisible();

    let guard = 0;
    while((await firstAlbum.count()) === 0 && guard++ < 15) {
      const prevTopMid = await activeChat.locator('.bubble[data-mid]').first().getAttribute('data-mid');
      await scrollable.evaluate((el) => {
        el.scrollTop = 0;
      });
      await expect.poll(async() => {
        const topMid = await activeChat.locator('.bubble[data-mid]').first().getAttribute('data-mid');
        const ready = await activeChat.locator('.bubble img.media-photo:not(.thumbnail)').evaluateAll(
          (els) => els.length > 0 && els.every((el) => el.complete && el.naturalWidth > 0)
        );
        return ((await firstAlbum.count()) > 0 || topMid !== prevTopMid) && ready;
      }).toBe(true);
    }
    await scrollable.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(firstAlbum).toBeVisible();
    await expect.poll(() => activeChat.locator('.bubble img.media-photo:not(.thumbnail)').evaluateAll(
      (els) => els.length >= 20 && els.every((el) => el.complete && el.naturalWidth > 0)
    )).toBe(true);
  }

  // Verify unpinned Bob photo URL was revoked while pinned MediaSession artwork still resolves & plays.
  await expect.poll(() => page.evaluate((url) => fetch(url).then(() => true, () => false), initialPhotoSrc), {timeout: REVOKE_TIMEOUT}).toBe(false);
  expect(await page.evaluate((url) => fetch(url).then((r) => r.ok, () => false), pinnedArtworkUrl)).toBe(true);
  expect(await page.evaluate(() => [...document.querySelectorAll('audio')].some((a) => !a.paused))).toBe(true);

  // Server updates Bob's avatar before Alice returns.
  media.setUserPhoto(bob, {width: 96, height: 96});
  world.publish(alice.id, {_: 'updateUser', user_id: bob.id});

  // Switch back to Bob: evicted photo is re-created cleanly, updated avatar renders, and video still plays.
  await bobRow.click();
  const returnImgAgain = page.locator('.chat.active .bubble', {hasText: 'Pinned return photo'}).locator('img.media-photo:not(.thumbnail)');
  await expect(returnImgAgain).toBeVisible();
  await expect.poll(() => returnImgAgain.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  const recreatedPhotoSrc = await returnImgAgain.getAttribute('src');
  expect(recreatedPhotoSrc).toMatch(/^blob:/);
  expect(recreatedPhotoSrc).not.toBe(initialPhotoSrc);

  const bobTopbarAvatarAgain = page.locator('.chat.active .topbar img.avatar-photo').last();
  await expect.poll(async() => {
    const src = await bobTopbarAvatarAgain.getAttribute('src').catch(() => '');
    const loaded = await bobTopbarAvatarAgain.evaluate((el) => el.complete && el.naturalWidth > 0).catch(() => false);
    return loaded && src && src.startsWith('blob:') && src !== initialAvatarSrc;
  }).toBe(true);

  const videoBubble = page.locator('.chat.active .bubble', {hasText: 'Return clip'});
  await expect(videoBubble.locator('.preloader-container')).toHaveCount(0);
  await videoBubble.locator('video.media-video').first().click();
  const viewer = page.locator('.media-viewer-whole.active');
  await expect(viewer).toBeVisible();
  await expect.poll(() => viewer.locator('video').evaluate((el) => el.readyState >= 2 && !el.paused)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
});
