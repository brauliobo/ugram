import {expect, test} from '../telegram';

test('V03: play voice and music, use playlist queue and shuffle, change speed, keep playing across chats', async({page, telegram, boot}) => {
  const {world} = telegram;
  const {media} = world.files;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});

  media.sendVoice(bob, alice, {duration: 2, mediaUnread: true});
  media.sendAudio(bob, alice, {title: 'First Track', performer: 'Artist One', duration: 15, fileName: 'first.mp3', thumb: true});
  media.sendAudio(bob, alice, {title: 'Second Track', performer: 'Artist Two', duration: 15, fileName: 'second.mp3', thumb: true});
  media.sendAudio(bob, alice, {title: 'Third Track', performer: 'Artist Three', duration: 15, fileName: 'third.mp3', thumb: true});
  world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hi from Carol'});

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();

  // Play incoming unread voice message and verify readMessageContents clears unread state.
  const voiceEl = page.locator('audio-element.is-voice');
  await expect(voiceEl).toBeVisible();
  await expect(voiceEl).toHaveClass(/is-unread/);
  await voiceEl.locator('.audio-toggle').click();
  await expect(voiceEl).not.toHaveClass(/is-unread/);
  expect(telegram.requestsOf('messages.readMessageContents').length).toBeGreaterThan(0);

  // Play First Track and verify pinned audio plate + MediaSession metadata.
  const firstTrack = page.locator('audio-element:not(.is-voice)', {hasText: 'First Track'});
  await expect(firstTrack).toBeVisible();
  await firstTrack.locator('.audio-toggle').click();

  const plate = page.getByTestId('chat-audio-plate');
  await expect(plate).toBeVisible();
  await expect(page.getByTestId('chat-audio-title')).toContainText('First Track');
  await expect(page.getByTestId('chat-audio-subtitle')).toContainText('Artist One');

  await expect.poll(() => page.evaluate(() => ({
    title: navigator.mediaSession?.metadata?.title,
    artist: navigator.mediaSession?.metadata?.artist,
    hasPlayingAudio: [...document.querySelectorAll('audio')].some((a) => !a.paused)
  }))).toMatchObject({
    title: 'First Track',
    artist: 'Artist One',
    hasPlayingAudio: true
  });

  // Change speed in the audio plate.
  await page.getByTestId('chat-audio-rate').click();
  await expect(page.getByTestId('playback-speed-menu')).toBeVisible();
  await page.getByTestId('playback-speed-option-1.5').click();
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('audio')].find((a) => !a.paused)?.playbackRate)).toBe(1.5);

  // Open playlist popover, verify all 3 queued tracks, toggle shuffle, step next.
  await page.getByTestId('chat-audio-playlist-toggle').click();
  const popover = page.getByTestId('audio-playlist-popover');
  await expect(popover).toBeVisible();
  await expect(popover.getByTestId('audio-playlist-track')).toHaveCount(3);
  await popover.getByTestId('audio-playlist-shuffle').click();
  await expect(popover.getByTestId('audio-playlist-shuffle')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();

  await page.getByTestId('chat-audio-next').click();
  await expect(page.getByTestId('chat-audio-title')).not.toHaveText('First Track');
  const nextTitle = await page.getByTestId('chat-audio-title').textContent();

  // Switch to Carol's chat while audio keeps playing, then click plate source to return to Bob.
  await page.locator('.chatlist-chat', {hasText: 'Carol'}).click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Hi from Carol'})).toBeVisible();
  await expect(plate).toBeVisible();
  await expect(page.getByTestId('chat-audio-title')).toHaveText(nextTitle);
  expect(await page.evaluate(() => {
    const audios = [...document.querySelectorAll('audio')];
    return audios.some((a) => !a.paused && Boolean(a.src));
  })).toBe(true);

  await page.getByTestId('chat-audio-source').click();
  await expect(page.locator('.chat.active .topbar .peer-title')).toContainText('Bob');
});
