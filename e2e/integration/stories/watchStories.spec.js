import {peerUser} from '../../../src/tests/telegramApi/world/entities';
import {expect, test} from '../telegram';

test('T01: watches stories from the ribbon, chat bubble and notification; hydrates skipped stories, controls video playback, retries failed media, sees live updates and views/reactions lists', async({page, telegram, boot}) => {
  const {world} = telegram;
  const sw = world.stories;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', username: 'bob_stories', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', username: 'carol_stories', phone: '15550100003'});
  world.addContact(alice, bob);
  world.addContact(bob, alice);
  world.addContact(alice, carol);

  const bobStory0 = sw.addStory(peerUser(bob.id), {caption: 'Yesterday catchup', notify: false});
  const bobStory1 = sw.addStory(peerUser(bob.id), {caption: 'Morning coffee', notify: false});
  const bobStory2 = sw.addStory(peerUser(bob.id), {caption: 'Hydrated skipped story', skippedFor: [alice.id], notify: false});
  const bobStory3 = sw.addStory(peerUser(bob.id), {caption: 'Live video clip', video: {width: 64, height: 64, duration: 2}, notify: false});
  sw.setReadMax(alice.id, peerUser(bob.id), bobStory0.id, {notify: false});

  const carolStory1 = sw.addStory(peerUser(carol.id), {caption: 'Carol already seen', notify: false});
  sw.setReadMax(alice.id, peerUser(carol.id), carolStory1.id, {notify: false});

  const aliceStory1 = sw.addStory(peerUser(alice.id), {caption: 'Alice outgoing story', notify: false});
  sw.addView(peerUser(alice.id), aliceStory1.id, bob.id, {reaction: {_: 'reactionEmoji', emoticon: '🔥'}});

  // Messages in Bob <-> Alice chat: a live story share (for bobStory1), an expired story reference, and a story link.
  sw.sendStoryMessage(bob, alice, peerUser(bob.id), bobStory1.id);
  sw.sendStoryMessage(bob, alice, peerUser(bob.id), 999);
  world.send(bob.id, peerUser(alice.id), {text: 'Missing story https://t.me/bob_stories/s/777'});

  await boot([alice]);

  // 1. Stories ribbon loads via stories.getAllStories: Bob is unread, Carol is already read.
  const rail = page.getByTestId('stories-rail');
  await expect(rail).toBeVisible();
  const bobPeerStr = String(bob.id);
  const carolPeerStr = String(carol.id);
  const bobItem = rail.locator(`.stories-rail-item[data-peer-id="${bobPeerStr}"]`);
  const carolItem = rail.locator(`.stories-rail-item[data-peer-id="${carolPeerStr}"]`);
  await expect(bobItem).toBeVisible();
  await expect(carolItem).toBeVisible();
  await expect(bobItem.locator('.stories-rail-avatar')).not.toHaveClass(/is-read/);
  await expect(carolItem.locator('.stories-rail-avatar')).toHaveClass(/is-read/);
  expect(telegram.requestsOf('stories.getAllStories').length).toBeGreaterThan(0);

  // 2. Open Bob's story ring from the ribbon: opens on first unread (2 / 4), supports ArrowLeft/ArrowRight, progress segments and read marking.
  await bobItem.click();
  const viewer = page.getByTestId('story-viewer');
  await expect(viewer).toBeVisible();
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('2 / 4');
  await expect(viewer.getByTestId('story-viewer-author')).toContainText('Bob');
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Morning coffee');
  await expect(viewer.locator('.story-viewer-progress-segment')).toHaveCount(4);
  await expect(viewer.locator('.story-viewer-progress-segment').nth(0)).toHaveClass(/is-done/);
  await expect(viewer.locator('.story-viewer-progress-segment').nth(1)).toHaveClass(/is-active/);

  await page.keyboard.press('ArrowLeft');
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('1 / 4');
  await expect(viewer.getByTestId('story-viewer-previous')).toBeDisabled();
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Yesterday catchup');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('2 / 4');

  const firstImg = viewer.getByTestId('story-viewer-media-slot').locator('img');
  await expect(firstImg).toBeVisible();
  await expect.poll(() => firstImg.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  await expect.poll(() => telegram.requestsOf('stories.readStories').some((r) => r.params.max_id === bobStory1.id)).toBe(true);

  // 3. Arm a hydration error on the skipped story, advance -> Retry recovers cleanly.
  telegram.failNext('stories.getStoriesByID', 'STORY_ID_INVALID');
  await viewer.getByTestId('story-viewer-next').click();
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('3 / 4');
  const errorOverlay = viewer.locator('.story-viewer-state-overlay');
  const retryBtn = errorOverlay.getByRole('button', {name: /Retry/i});
  await expect(retryBtn).toBeVisible();
  expect(telegram.requestsOf('stories.getStoriesByID').some((r) => r.error?.type === 'STORY_ID_INVALID')).toBe(true);

  await retryBtn.click();
  await expect(errorOverlay).toHaveCount(0);
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Hydrated skipped story');
  expect(telegram.requestsOf('stories.getStoriesByID').some((r) => !r.error && r.params.id.includes(bobStory2.id))).toBe(true);

  const secondImg = viewer.getByTestId('story-viewer-media-slot').locator('img');
  await expect(secondImg).toBeVisible();
  await expect.poll(() => secondImg.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  await expect(viewer.locator('.story-viewer-progress-segment').nth(1)).toHaveClass(/is-done/);
  await expect(viewer.locator('.story-viewer-progress-segment').nth(2)).toHaveClass(/is-active/);

  // 4. Advance to the video story: toggle mute/unmute and pause/play controls, then verify read state.
  await viewer.getByTestId('story-viewer-next').click();
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('4 / 4');
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Live video clip');

  const videoEl = viewer.getByTestId('story-viewer-media-slot').locator('video');
  await expect(videoEl).toBeVisible();
  await expect(viewer.getByTestId('story-viewer-next')).toBeDisabled();
  await expect.poll(() => videoEl.evaluate((v) => v.muted)).toBe(true);
  await viewer.getByTestId('story-viewer-mute').click();
  await expect.poll(() => videoEl.evaluate((v) => v.muted)).toBe(false);
  await viewer.getByTestId('story-viewer-mute').click();
  await expect.poll(() => videoEl.evaluate((v) => v.muted)).toBe(true);

  await viewer.getByTestId('story-viewer-pause').click();
  await expect.poll(() => videoEl.evaluate((v) => v.paused)).toBe(true);
  await page.keyboard.press('Space');
  await expect.poll(() => videoEl.evaluate((v) => v.paused)).toBe(false);

  await expect.poll(() => telegram.requestsOf('stories.readStories').some((r) => r.params.max_id === bobStory3.id)).toBe(true);

  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // Ribbon ring reflects updated read cursor (updateReadStories / STORIES_READ).
  await expect(bobItem.locator('.stories-rail-avatar')).toHaveClass(/is-read/);

  // 5. Live updateStory push: Bob publishes a new story -> ring turns unread and Notification opens the viewer at 5 / 5.
  const bobStory4 = sw.addStory(peerUser(bob.id), {caption: 'Fresh live push'});
  await expect(bobItem.locator('.stories-rail-avatar')).not.toHaveClass(/is-read/);
  await expect.poll(() => page.evaluate(() => Notification.shown.some((n) => n.title.includes('Bob')))).toBe(true);

  sw.editStory(peerUser(bob.id), bobStory4.id, {caption: 'Fresh live push edited'});
  await page.evaluate(() => {
    const notice = [...Notification.shown].reverse().find((n) => n.title.includes('Bob'));
    notice?.onclick?.();
  });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('5 / 5');
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Fresh live push edited');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(bobItem.locator('.stories-rail-avatar')).toHaveClass(/is-read/);

  // Live delete of story 4 shrinks Bob's ring back cleanly.
  sw.deleteStory(peerUser(bob.id), bobStory4.id);

  // 6. Open from chat bubble + verify expired story card and STORY_ID_INVALID handling (no black viewer).
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).first().click();
  await expect(page.locator('.chat.active .topbar')).toContainText('Bob');
  await expect(page.locator('.chat.active .bubble.is-expired-story')).toBeVisible();

  const liveBubble = page.locator('.chat.active .bubble.story').first();
  await expect(liveBubble).toBeVisible();
  await liveBubble.locator('.attachment').click();
  await expect(viewer).toBeVisible();
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Morning coffee');
  await expect(viewer.getByTestId('story-viewer-counter')).toHaveText('2 / 4');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // Clicking a missing story link (STORY_ID_INVALID) shows an explicit toast and never opens a black viewer.
  telegram.failNext('stories.getStoriesByID', 'STORY_ID_INVALID');
  await page.locator('.chat.active .bubble a', {hasText: 't.me/bob_stories/s/777'}).click();
  await expect(page.locator('.toast')).toContainText(/doesn.?t seem to exist|no longer available/i);
  await expect(viewer).toHaveCount(0);
  await page.locator('.chat.active .topbar').click({position: {x: 8, y: 8}});
  await expect(page.locator('.toast')).toHaveCount(0);

  // 7. View outgoing own story viewers & reactions list from My Stories.
  await page.locator('#column-left .sidebar-tools-button').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'My Stories'}).click();
  const myStoriesTab = page.getByTestId('my-stories-tab');
  await expect(myStoriesTab).toBeVisible();
  await myStoriesTab.getByTestId(`my-story-${aliceStory1.id}`).click();
  await expect(viewer).toBeVisible();
  await expect(viewer.getByTestId('story-viewer-caption')).toHaveText('Alice outgoing story');

  await expect(viewer.getByTestId('story-viewer-viewers')).toContainText('1');
  expect(telegram.requestsOf('stories.getStoriesViews')[0].params.id).toEqual([aliceStory1.id]);
  expect(telegram.requestsOf('stories.getStoryViewsList')).toHaveLength(0);
  expect(telegram.requestsOf('stories.getStoryReactionsList')).toHaveLength(0);
  await viewer.getByTestId('story-viewer-viewers').click();
  await expect(viewer.getByTestId('story-viewer-viewers-panel')).toContainText('Bob');
  expect(telegram.requestsOf('stories.getStoryViewsList')[0].params).toMatchObject({
    id: aliceStory1.id, limit: 50, offset: '', pFlags: {reactions_first: true}
  });

  await viewer.getByTestId('story-viewer-reactions').click();
  await expect(viewer.getByTestId('story-viewer-reactions-panel')).toContainText('Bob');
  await expect(viewer.getByTestId('story-viewer-reactions-panel')).toContainText('🔥');
  expect(telegram.requestsOf('stories.getStoryReactionsList')[0].params).toMatchObject({
    id: aliceStory1.id, limit: 50, offset: ''
  });
});
