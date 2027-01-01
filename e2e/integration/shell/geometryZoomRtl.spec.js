import {expect, test} from '../telegram';
import {addTopic} from '../../../src/tests/telegramApi/world/topics';

test('keeps long names, forwarded media, avatars, badges and RTL text aligned at 100-200% zoom and phone widths', async({page, telegram, boot}) => {
  const {world} = telegram;
  const {media} = world.files;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({
    firstName: 'Alexander Maximillian',
    lastName: 'Fitzpatrick-Henderson-LongName',
    username: 'alex_long_name',
    phone: '15550100002'
  });
  const carol = world.addUser({
    firstName: 'ExtremelyLongBotIdentityWithoutNaturalBreakpointsAndWithAdditionalContext',
    phone: '15550100003'
  });
  media.setUserPhoto(bob, {width: 160, height: 160});

  const forum = world.addSupergroup({
    title: 'Architecture Geometry Forum With Long Name',
    creator: bob,
    members: [alice, carol],
    forum: true
  });
  const topic = addTopic(world, forum, {title: 'RTL & Responsive Layout Verification Topic', creator: bob});
  world.send(bob.id, forum.peer, {text: 'Unread topic geometry message', topicId: topic.id});

  // Saved Messages row for .avatar-icon-saved centering
  world.send(alice.id, {_: 'peerUser', user_id: alice.id}, {text: 'Saved geometry note'});

  // Unread messages from Carol to check initials avatar and unread badge centering
  world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Carol unread #1'});
  world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Carol unread #2'});

  // Rich conversation in Bob's chat: bare/captioned/replied portrait, landscape, forwarded video/URL, doc, audio, text, RTL
  const landscapeSent = media.sendPhoto(bob, alice, {width: 640, height: 360, caption: 'Landscape photo keeps 16:9 ratio'});
  media.sendPhoto(bob, alice, {width: 360, height: 640});
  media.sendPhoto(bob, alice, {width: 360, height: 640, caption: 'Portrait photo caption alignment'});
  media.sendPhoto(bob, alice, {
    width: 360,
    height: 640,
    caption: 'Replied portrait geometry',
    replyTo: landscapeSent.message
  });

  const fwdVideo = media.video({width: 640, height: 360, duration: 2, frames: 2, fileName: 'forwarded-clip.mp4'});
  world.send(alice.id, {_: 'peerUser', user_id: bob.id}, {
    text: 'Forwarded landscape video with long sender header stays bounded above composer',
    media: {_: 'messageMediaDocument', pFlags: {video: true}, document: fwdVideo},
    fwdFrom: {
      _: 'messageFwdHeader',
      pFlags: {},
      from_id: {_: 'peerUser', user_id: carol.id},
      from_name: carol.firstName,
      date: world.now
    }
  });

  world.send(alice.id, {_: 'peerUser', user_id: bob.id}, {
    text: `Forwarded unbroken URL wrap check https://${'unbroken-segment-'.repeat(16)}end.example`,
    fwdFrom: {
      _: 'messageFwdHeader',
      pFlags: {},
      from_id: {_: 'peerUser', user_id: carol.id},
      from_name: carol.firstName,
      date: world.now
    }
  });

  media.sendDocument(bob, alice, {
    fileName: 'VeryLongSpecificationDocumentNameWithoutNaturalBreakpointsForEllipsisTest_2027.pdf',
    caption: 'Document ellipsis check'
  });

  media.sendAudio(bob, alice, {duration: 60, title: 'Geometry Audio Track', performer: 'Test Ensemble'});

  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    text: 'This is a long incoming message line checking wrapping, left-edge alignment, line height, and time badge placement across desktop, zoomed, tablet, and mobile lanes.'
  });
  world.send(alice.id, {_: 'peerUser', user_id: bob.id}, {
    text: 'This is a long outgoing reply line checking right-edge lane alignment and bubble width bounds across desktop, zoomed, tablet, and mobile lanes.'
  });
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    text: 'مرحبا بكم في اختبار التخطيط العربي الطويل للتحقق من عدم تداخل العناصر عند التكبير إلى مئتي بالمئة'
  });

  await page.setViewportSize({width: 1440, height: 900});
  await boot([alice]);

  await expect(page.locator(`#chatlist-container .chatlist-chat[data-peer-id="${bob.id}"]`)).toBeVisible();
  await expect(page.locator(`#chatlist-container .chatlist-chat[data-peer-id="${carol.id}"]`)).toBeVisible();
  await expect(page.locator(`#chatlist-container .chatlist-chat[data-peer-id="${alice.id}"]`)).toBeVisible();

  const measureChatlistIdentities = async() => page.evaluate(() => {
    const savedRow = [...document.querySelectorAll('#chatlist-container .chatlist-chat')]
      .find((el) => el.textContent.includes('Saved Messages'));
    const savedAvatar = savedRow.querySelector('.avatar');
    const savedIcon = savedRow.querySelector('.avatar-icon-saved');
    const savedAvatarRect = savedAvatar.getBoundingClientRect();
    const savedIconRect = savedIcon.getBoundingClientRect();

    const carolRow = [...document.querySelectorAll('#chatlist-container .chatlist-chat')]
      .find((el) => el.textContent.includes('ExtremelyLongBotIdentity'));
    const carolAvatar = carolRow.querySelector('.avatar');
    const carolRect = carolAvatar.getBoundingClientRect();
    const initials = carolAvatar.querySelector('.avatar-abbreviation, .avatar-initials') || carolAvatar;
    const initialsRect = initials.getBoundingClientRect();
    const carolTitle = carolRow.querySelector('.peer-title').getBoundingClientRect();
    const carolTime = carolRow.querySelector('.message-time, .dialog-date, .time-inner').getBoundingClientRect();
    const badge = carolRow.querySelector('.dialog-subtitle-badge');
    const badgeRect = badge.getBoundingClientRect();

    const bobRow = [...document.querySelectorAll('#chatlist-container .chatlist-chat')]
      .find((el) => el.textContent.includes('Alexander Maximillian'));
    const bobAvatarRect = bobRow.querySelector('.avatar').getBoundingClientRect();
    const bobImgRect = bobRow.querySelector('.avatar img.avatar-photo').getBoundingClientRect();

    return {
      savedDeltaX: Math.abs((savedAvatarRect.left + savedAvatarRect.width / 2) - (savedIconRect.left + savedIconRect.width / 2)),
      savedDeltaY: Math.abs((savedAvatarRect.top + savedAvatarRect.height / 2) - (savedIconRect.top + savedIconRect.height / 2)),
      carolDeltaX: Math.abs((carolRect.left + carolRect.width / 2) - (initialsRect.left + initialsRect.width / 2)),
      carolDeltaY: Math.abs((carolRect.top + carolRect.height / 2) - (initialsRect.top + initialsRect.height / 2)),
      carolTitleRight: carolTitle.right,
      carolTimeLeft: carolTime.left,
      badgeHeight: badgeRect.height,
      badgeWidth: badgeRect.width,
      bobPhotoDeltaW: Math.abs(bobImgRect.width - bobAvatarRect.width),
      bobPhotoDeltaH: Math.abs(bobImgRect.height - bobAvatarRect.height)
    };
  });

  // Check chatlist identity alignment at Desktop (1440), 200% zoom, Tablet (925), and Mobile (390)
  for(const [vw, zoom] of [[1440, 1], [1440, 2], [925, 1], [390, 1], [1440, 1]]) {
    await page.setViewportSize({width: vw, height: 900});
    await page.evaluate((z) => {
      document.documentElement.style.zoom = String(z);
    }, zoom);
    const m = await measureChatlistIdentities();
    expect(m.savedDeltaX).toBeLessThanOrEqual(1.5);
    expect(m.savedDeltaY).toBeLessThanOrEqual(1.5);
    expect(m.carolDeltaX).toBeLessThanOrEqual(1.5);
    expect(m.carolDeltaY).toBeLessThanOrEqual(1.5);
    expect(m.carolTitleRight).toBeLessThanOrEqual(m.carolTimeLeft + 2);
    expect(m.badgeWidth).toBeGreaterThanOrEqual(m.badgeHeight - 1);
    expect(m.bobPhotoDeltaW).toBeLessThanOrEqual(2);
    expect(m.bobPhotoDeltaH).toBeLessThanOrEqual(2);
  }

  // Open forum chat briefly so messages.getForumTopics renders topic items & badge cleanly, then close topics drawer
  await page.locator('#chatlist-container .chatlist-chat', {hasText: 'Architecture Geometry Forum'}).click();
  const topicRow = page.locator('.topics-slider .chatlist-chat', {hasText: 'RTL & Responsive Layout Verification Topic'}).first();
  await expect(topicRow).toBeVisible();
  expect(telegram.requestsOf('messages.getForumTopics').length).toBeGreaterThan(0);
  const topicBadgeOk = await topicRow.evaluate((row) => {
    const b = row.querySelector('.dialog-subtitle-badge, .badge');
    if(!b) return true;
    const r = b.getBoundingClientRect();
    return r.width >= r.height - 1;
  });
  expect(topicBadgeOk).toBe(true);
  await page.locator('.topics-slider .sidebar-close-button, .topics-slider .sidebar-back-button').first().click();
  await expect(page.locator('.topics-slider .sidebar-slider-item')).toHaveCount(0);

  // Open Bob's chat with long name, bare/captioned/replied/forwarded media, audio, document, and RTL text
  await page.locator(`#chatlist-container .chatlist-chat[data-peer-id="${bob.id}"]`).click();
  await expect(page.locator('.chat.active .chat-info .peer-title', {hasText: 'Alexander Maximillian'})).toBeVisible();
  await expect(page.locator('.chat.active .bubble', {hasText: 'Document ellipsis check'})).toBeVisible();
  await expect(page.locator('.chat.active .bubble', {hasText: 'اختبار التخطيط العربي'})).toBeVisible();
  await expect(page.locator('.chat.active .bubble.photo.is-message-empty').first()).toBeVisible();

  await expect.poll(() => telegram.requestsOf('upload.getFile').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('messages.getDialogs').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('messages.getHistory').length).toBeGreaterThan(0);

  // Briefly open Bob's info sidebar to verify profile avatar renders cleanly without overflow
  await page.locator('.chat.active [data-testid="chat-topbar-sidebar-toggle"]').click();
  await expect(page.locator('#column-right .profile-avatar')).toBeVisible();
  const profileOk = await page.evaluate(() => {
    const right = document.getElementById('column-right');
    const avatar = right.querySelector('.profile-avatar');
    const img = avatar?.querySelector('img.avatar-photo');
    const avatarRect = avatar.getBoundingClientRect();
    const imgRect = img?.getBoundingClientRect();
    return {
      overflow: right.scrollWidth <= right.clientWidth + 2,
      avatarWidth: avatarRect.width,
      photoMatch: imgRect ? Math.abs(imgRect.width - avatarRect.width) <= 2 && Math.abs(imgRect.height - avatarRect.height) <= 2 : true
    };
  });
  expect(profileOk.overflow).toBe(true);
  expect(profileOk.avatarWidth).toBeGreaterThanOrEqual(72);
  expect(profileOk.photoMatch).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/is-right-column-shown/);

  const measureChatLayout = async() => page.evaluate(() => {
    const bubblesEl = document.querySelector('.chat.active .bubbles');
    const bubblesRect = bubblesEl.getBoundingClientRect();
    const innerRect = document.querySelector('.chat.active .bubbles-inner').getBoundingClientRect();
    const composerRect = document.querySelector('.chat.active .chat-input').getBoundingClientRect();
    const rootStyle = getComputedStyle(document.documentElement);
    const zoom = Number.parseFloat(rootStyle.zoom) || 1;
    const bubbleMax = Number.parseFloat(rootStyle.getPropertyValue('--message-bubble-max-width')) || 430;
    const laneVar = Number.parseFloat(rootStyle.getPropertyValue('--message-lane-width')) || innerRect.width;
    const wrappers = [...document.querySelectorAll('.chat.active .bubble:not(.is-date):not(.service) .bubble-content-wrapper')];
    const overflowingBubbles = wrappers
      .filter((w) => {
        const r = w.getBoundingClientRect();
        return r.left < bubblesRect.left - 2 || r.right > bubblesRect.right + 2 || r.width > bubbleMax * zoom + 4;
      })
      .map((w) => w.getBoundingClientRect());

    const incomingLong = [...document.querySelectorAll('.chat.active .bubble.is-in')]
      .find((b) => b.textContent.includes('This is a long incoming message line'));
    const outgoingLong = [...document.querySelectorAll('.chat.active .bubble.is-out')]
      .find((b) => b.textContent.includes('This is a long outgoing reply line'));
    const incomingRect = incomingLong.querySelector('.bubble-content-wrapper').getBoundingClientRect();
    const outgoingRect = outgoingLong.querySelector('.bubble-content-wrapper').getBoundingClientRect();
    const incomingMsgFontSize = Number.parseFloat(getComputedStyle(incomingLong.querySelector('.translatable-message')).fontSize);

    const dateService = document.querySelector('.chat.active .bubble.service.is-date');
    const dateRect = dateService ? dateService.querySelector('.bubble-content-wrapper, .service-msg').getBoundingClientRect() : null;

    const barePortrait = [...document.querySelectorAll('.chat.active .bubble.photo.is-message-empty')]
      .find((b) => !b.textContent.includes('Portrait photo') && !b.textContent.includes('Landscape'));
    const barePortraitAttachment = barePortrait.querySelector('.attachment');
    const barePortraitRect = barePortraitAttachment.getBoundingClientRect();
    const barePortraitImg = barePortraitAttachment.querySelector('img.media-photo');
    const barePortraitFit = barePortraitImg ? getComputedStyle(barePortraitImg).objectFit : 'contain';
    const bareBubbleWidth = barePortrait.querySelector('.bubble-content-wrapper').getBoundingClientRect().width;

    const captionedPortrait = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('Portrait photo caption alignment'));
    const captionedAttachment = captionedPortrait.querySelector('.attachment');
    const captionedRect = captionedAttachment.getBoundingClientRect();
    const captionedBubbleWidth = captionedPortrait.querySelector('.bubble-content-wrapper').getBoundingClientRect().width;
    const captionedAspecter = captionedAttachment.querySelector('.media-container-aspecter');
    const captionedAspecterRect = captionedAspecter ? captionedAspecter.getBoundingClientRect() : captionedRect;
    const captionedFitted = captionedAttachment.classList.contains('media-container-fitted');

    const repliedPortrait = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('Replied portrait geometry'));
    const repliedBubbleWidth = repliedPortrait.querySelector('.bubble-content-wrapper').getBoundingClientRect().width;

    const fwdBubble = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('Forwarded landscape video'));
    const fwdName = fwdBubble.querySelector('.bubble-name-forwarded, .peer-title');
    const fwdMsgText = fwdBubble.querySelector('.translatable-message');
    const fwdVideoAttachment = fwdBubble.querySelector('.attachment');
    const fwdVideoRect = fwdVideoAttachment.getBoundingClientRect();
    const fwdBubbleRect = fwdBubble.querySelector('.bubble-content-wrapper').getBoundingClientRect();
    const fwdFontSize = fwdName ? Number.parseFloat(getComputedStyle(fwdName).fontSize) : 0;

    const fwdUrlBubble = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('Forwarded unbroken URL wrap check'));
    const fwdUrlContent = fwdUrlBubble.querySelector('.bubble-content');
    const fwdUrlMsg = fwdUrlBubble.querySelector('.message');
    const fwdUrlWrapperRect = fwdUrlBubble.querySelector('.bubble-content-wrapper').getBoundingClientRect();

    const landscapeBubble = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('Landscape photo keeps 16:9 ratio'));
    const landscapeRect = landscapeBubble.querySelector('.attachment').getBoundingClientRect();

    const docBubble = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('Document ellipsis check'));
    const docName = docBubble.querySelector('.document-name, middle-ellipsis-element');
    const docWidth = docBubble.querySelector('.bubble-content-wrapper').getBoundingClientRect().width;
    const docFontSize = docName ? Number.parseFloat(getComputedStyle(docName).fontSize) : 0;
    const docFits = docName ?
      (docName.scrollWidth <= docName.clientWidth + 2 || getComputedStyle(docName).textOverflow === 'ellipsis') :
      false;

    const audioBubble = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('Geometry Audio Track'));
    const audioWidth = audioBubble.querySelector('.bubble-content-wrapper').getBoundingClientRect().width;

    const rtlBubble = [...document.querySelectorAll('.chat.active .bubble')]
      .find((b) => b.textContent.includes('اختبار التخطيط العربي'));
    const rtlText = rtlBubble.querySelector('.translatable-message');
    const rtlRect = rtlBubble.querySelector('.bubble-content-wrapper').getBoundingClientRect();

    const lastBubble = wrappers.at(-1)?.getBoundingClientRect();
    return {
      bubbleMax,
      laneVar,
      scrollOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      overflowingBubblesCount: overflowingBubbles.length,
      incomingLeftOfOutgoing: incomingRect.left < outgoingRect.left,
      outgoingAlignedRight: Math.abs(outgoingRect.right - innerRect.right) <= 24,
      incomingMsgFontSize,
      dateCenteredDelta: dateRect ? Math.abs((dateRect.left + dateRect.width / 2) - (innerRect.left + innerRect.width / 2)) : 0,
      barePortraitRatio: barePortraitRect.width / barePortraitRect.height,
      barePortraitTallerThanWide: barePortraitRect.height > barePortraitRect.width,
      barePortraitPreservesRatio: barePortraitFit === 'contain' || barePortraitAttachment.classList.contains('media-container-fitted'),
      captionedTallerThanWide: captionedRect.height > captionedRect.width,
      captionedWiderThanBare: captionedBubbleWidth > bareBubbleWidth,
      captionedFitted,
      captionedAspecterRatio: captionedAspecterRect.width / captionedAspecterRect.height,
      repliedWiderThanBare: repliedBubbleWidth > bareBubbleWidth,
      fwdRatio: fwdVideoRect.width / fwdVideoRect.height,
      fwdFontSize,
      fwdFontSmallerOrEqual: fwdFontSize <= incomingMsgFontSize,
      fwdWidthOk: fwdBubbleRect.width <= bubbleMax + 4,
      fwdRightAligned: Math.abs(fwdBubbleRect.right - innerRect.right) <= 24,
      fwdUrlWraps: Boolean(fwdUrlMsg) && fwdUrlMsg.scrollWidth <= fwdUrlMsg.clientWidth + 2 && fwdUrlContent.getBoundingClientRect().width <= fwdUrlWrapperRect.width + 2 && fwdUrlWrapperRect.width <= bubbleMax + 4,
      landscapeRatio: landscapeRect.width / landscapeRect.height,
      docFits,
      docFontLargerOrEqual: docFontSize >= fwdFontSize,
      docWidthOk: docWidth <= bubbleMax + 4,
      audioWidthOk: audioWidth <= bubbleMax + 4,
      rtlDirection: rtlText ? getComputedStyle(rtlText).direction : 'rtl',
      rtlFitsLane: rtlRect.left >= bubblesRect.left - 2 && rtlRect.right <= bubblesRect.right + 2,
      aboveComposer: lastBubble ? lastBubble.bottom <= composerRect.top + 2 : true
    };
  });

  // 1. Desktop 1440x900 @ 100% zoom
  const desktop100 = await measureChatLayout();
  expect(desktop100.scrollOverflow).toBeLessThanOrEqual(1);
  expect(desktop100.overflowingBubblesCount).toBe(0);
  expect(desktop100.incomingLeftOfOutgoing).toBe(true);
  expect(desktop100.outgoingAlignedRight).toBe(true);
  expect(desktop100.dateCenteredDelta).toBeLessThanOrEqual(24);
  expect(desktop100.barePortraitRatio).toBeCloseTo(360 / 640, 1);
  expect(desktop100.captionedTallerThanWide).toBe(true);
  expect(desktop100.captionedWiderThanBare).toBe(true);
  expect(desktop100.captionedFitted).toBe(true);
  expect(desktop100.captionedAspecterRatio).toBeCloseTo(360 / 640, 1);
  expect(desktop100.repliedWiderThanBare).toBe(true);
  expect(desktop100.fwdRatio).toBeCloseTo(640 / 360, 1);
  expect(desktop100.fwdFontSmallerOrEqual).toBe(true);
  expect(desktop100.fwdWidthOk).toBe(true);
  expect(desktop100.fwdRightAligned).toBe(true);
  expect(desktop100.fwdUrlWraps).toBe(true);
  expect(desktop100.landscapeRatio).toBeCloseTo(640 / 360, 1);
  expect(desktop100.docFits).toBe(true);
  expect(desktop100.docFontLargerOrEqual).toBe(true);
  expect(desktop100.docWidthOk).toBe(true);
  expect(desktop100.audioWidthOk).toBe(true);
  expect(desktop100.rtlDirection).toBe('rtl');
  expect(desktop100.rtlFitsLane).toBe(true);
  expect(desktop100.aboveComposer).toBe(true);

  // 2. Desktop 200% zoom
  await page.evaluate(() => {
    document.documentElement.style.zoom = '2';
    window.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  const desktop200 = await measureChatLayout();
  expect(desktop200.scrollOverflow).toBeLessThanOrEqual(1);
  expect(desktop200.overflowingBubblesCount).toBe(0);
  expect(desktop200.landscapeRatio).toBeCloseTo(640 / 360, 1);
  expect(desktop200.fwdRatio).toBeCloseTo(640 / 360, 1);

  // 3. Responsive boundaries: desktop/tablet (926, 925, 768) & mobile (601, 600, 390, 320)
  await page.evaluate(() => {
    document.documentElement.style.zoom = '1';
  });
  for(const width of [926, 925, 768, 601, 600, 390, 320]) {
    await page.setViewportSize({width, height: 844});
    await expect.poll(() => page.evaluate((w) => document.documentElement.scrollWidth <= w + 1, width)).toBe(true);
    const snap = await measureChatLayout();
    expect(snap.scrollOverflow).toBeLessThanOrEqual(1);
    expect(snap.overflowingBubblesCount).toBe(0);
    expect(snap.laneVar).toBeLessThanOrEqual(width + 1);
    expect(snap.landscapeRatio).toBeCloseTo(640 / 360, 1);
    expect(snap.barePortraitTallerThanWide).toBe(true);
    expect(snap.barePortraitPreservesRatio).toBe(true);
    expect(snap.rtlFitsLane).toBe(true);
  }

  // 4. Phone width in full RTL document mode
  await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
    document.documentElement.classList.add('is-rtl');
  });
  const phoneRtl = await measureChatLayout();
  expect(phoneRtl.scrollOverflow).toBeLessThanOrEqual(1);
  expect(phoneRtl.overflowingBubblesCount).toBe(0);
  expect(phoneRtl.rtlDirection).toBe('rtl');
  expect(phoneRtl.rtlFitsLane).toBe(true);

  // 5. Phone width at 200% zoom
  await page.evaluate(() => {
    document.documentElement.dir = 'ltr';
    document.documentElement.classList.remove('is-rtl');
    document.documentElement.style.zoom = '2';
  });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  const phone200 = await measureChatLayout();
  expect(phone200.scrollOverflow).toBeLessThanOrEqual(1);
  expect(phone200.overflowingBubblesCount).toBe(0);

  // 6. Real Settings -> General -> Message Text Size scales message text & bubble geometry together on Desktop
  await page.evaluate(() => {
    document.documentElement.style.zoom = '1';
  });
  await page.setViewportSize({width: 1440, height: 900});
  const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
  await bottomBar.getByRole('button', {name: 'Settings'}).click();
  await expect(page.getByTestId('settings-overview')).toBeVisible();
  await page.getByRole('button', {name: /General/}).click();
  const slider = page.getByTestId('general-text-size-input');
  await expect(slider).toBeVisible();
  await slider.evaluate((input) => {
    input.value = '20';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await bottomBar.getByRole('button', {name: 'Chats'}).click();
  await expect(page.locator('.chat.active .bubble', {hasText: 'Document ellipsis check'})).toBeVisible();
  const scaled = await measureChatLayout();
  expect(scaled.incomingMsgFontSize).toBeCloseTo(20, 0);
  expect(scaled.bubbleMax).toBeGreaterThan(desktop100.bubbleMax);
  expect(scaled.fwdFontSize).toBeLessThan(scaled.incomingMsgFontSize);
  expect(scaled.scrollOverflow).toBeLessThanOrEqual(1);
});
