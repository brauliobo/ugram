import {gzipSync} from 'node:zlib';
import {PNG} from 'pngjs';
import {expect, test} from '../telegram';
import {makeJpeg} from '../../../src/tests/telegramApi/world/mediaBytes';
import {enableEffects, enableReactions} from '../../../src/tests/telegramApi/world/reactions';

import cubigator from '../../../public/assets/tgs/Cubigator2.json';
import cake from '../../../public/assets/tgs/Cake.json';
import key from '../../../public/assets/tgs/key.json';
import jolly from '../../../public/assets/tgs/jolly_roger.json';
import hand from '../../../public/assets/tgs/hand_stop.json';

const tgsBytes = (animation) => new Uint8Array(gzipSync(JSON.stringify(animation)));

const countColorPixels = (pngBuffer, colors) => {
  const {data} = PNG.sync.read(pngBuffer);
  return colors.map(([r, g, b]) => {
    let count = 0;
    for(let i = 0; i < data.length; i += 4) {
      if(data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255) {
        ++count;
      }
    }
    return count;
  });
};

const hasVisibleContent = (pngBuffer) => {
  const {data} = PNG.sync.read(pngBuffer);
  let nonUniform = 0;
  const r0 = data[0];
  const g0 = data[1];
  const b0 = data[2];
  for(let i = 0; i < data.length; i += 4) {
    if(data[i + 3] > 20 && (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) > 25)) {
      ++nonUniform;
    }
  }
  return nonUniform > 30;
};

test('V09: animated .tgs stickers, Fitz skin-tone colors, reactions and effects render, play, swap without blank frames and clean up failures', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const bobPeer = {_: 'peerUser', user_id: alice.id};

  const cubigatorBytes = tgsBytes(cubigator);
  const cakeBytes = tgsBytes(cake);
  const keyBytes = tgsBytes(key);
  const jollyBytes = tgsBytes(jolly);
  const handBytes = tgsBytes(hand);
  const brokenBytes = new Uint8Array(gzipSync('{not-json'));

  const animatedPack = world.stickers.addSet({
    title: 'Animated Vibes',
    shortName: 'animated_vibes',
    installed: true,
    stickers: [
      {alt: '🐊', mimeType: 'application/x-tgsticker', bytes: cubigatorBytes, thumbBytes: makeJpeg({width: 90, height: 90})},
      {alt: '🎂', mimeType: 'application/x-tgsticker', bytes: cakeBytes, thumbBytes: makeJpeg({width: 90, height: 90})},
      {alt: '💀', mimeType: 'application/x-tgsticker', bytes: brokenBytes, thumbBytes: makeJpeg({width: 90, height: 90})}
    ]
  });

  // Animated emoji system set with authored Fitz color replacements (✋, ✋🏽 tone 3, ✋🏿 tone 5).
  world.stickers.setSystemSet('inputStickerSetAnimatedEmoji', {
    title: 'AnimatedEmoji',
    shortName: 'AnimatedEmoji',
    stickers: [
      {alt: '✋', mimeType: 'application/x-tgsticker', bytes: handBytes, thumbBytes: makeJpeg({width: 90, height: 90})},
      {alt: '✋🏽', mimeType: 'application/x-tgsticker', bytes: handBytes, thumbBytes: makeJpeg({width: 90, height: 90})},
      {alt: '✋🏿', mimeType: 'application/x-tgsticker', bytes: handBytes, thumbBytes: makeJpeg({width: 90, height: 90})}
    ]
  });

  // Available reactions (regular & toggle target) backed by real .tgs documents.
  const {available} = enableReactions(world, {
    reactions: [
      {emoticon: '❤️', title: 'Heart', bytes: cakeBytes},
      {emoticon: '🔥', title: 'Fire', bytes: keyBytes}
    ],
    top: ['❤️', '🔥']
  });

  for(const reaction of available) {
    reaction.around_animation = reaction.effect_animation;
    reaction.center_icon = reaction.activate_animation;
  }

  // Two free message effects for composer selection + swap + bubble playback.
  enableEffects(world, ['🎉', '☠️'], [cakeBytes, jollyBytes]);
  const [firstEffect, secondEffect] = world.effects.effects;

  // Bob sends:
  // 1) plain text target for reactions
  // 2) animated sticker (valid .tgs with thumb -> canvas no-blink handover)
  // 3) corrupted .tgs sticker (must fail cleanly, zero unhandled rejections)
  world.send(bob.id, bobPeer, {text: 'React to me'});
  world.send(bob.id, bobPeer, {media: {_: 'messageMediaDocument', pFlags: {}, document: animatedPack.documents[0]}});
  world.send(bob.id, bobPeer, {media: {_: 'messageMediaDocument', pFlags: {}, document: animatedPack.documents[2]}});

  await page.addInitScript(() => {
    window.__v09Rejections = [];
    window.addEventListener('unhandledrejection', (event) => {
      window.__v09Rejections.push(String(event.reason));
    });
    // Track thumb -> canvas handover on the valid sticker wrapper without altering app code.
    window.__v09Handover = {sawEmptyAfterMedia: false, maxCanvasesSeen: 0, sawThumbThenCanvas: false};
    const obs = new MutationObserver(() => {
      const wrapper = document.querySelector(`.chat.active .media-sticker-wrapper[data-doc-id="${window.__v09ValidDocId}"]`);
      if(!wrapper) return;
      const canvases = wrapper.querySelectorAll('canvas.lottie').length;
      const thumbs = wrapper.querySelectorAll('img.thumbnail, svg.lottie-vector').length;
      window.__v09Handover.maxCanvasesSeen = Math.max(window.__v09Handover.maxCanvasesSeen, canvases);
      if(canvases > 0 || thumbs > 0) {
        window.__v09HadMedia = true;
      } else if(window.__v09HadMedia && wrapper.isConnected) {
        window.__v09Handover.sawEmptyAfterMedia = true;
      }
      if(canvases > 0 && thumbs > 0) {
        window.__v09Handover.sawThumbThenCanvas = true;
      }
    });
    window.addEventListener('DOMContentLoaded', () => {
      obs.observe(document.body, {childList: true, subtree: true});
    });
  });

  await boot([alice]);
  await page.evaluate((docId) => {
    window.__v09ValidDocId = docId;
  }, animatedPack.documents[0].id);

  // Wait for startup animated emoji sticker set fetch before rendering toned emoji messages.
  await expect.poll(() =>
    telegram.requestsOf('messages.getStickerSet').some((r) => r.params.stickerset?._ === 'inputStickerSetAnimatedEmoji')
  ).toBe(true);

  // Open Bob's chat and verify real animated .tgs sticker renders cleanly with single canvas & no blank frame.
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const validSticker = page.locator(`.chat.active .bubble .media-sticker-wrapper[data-doc-id="${animatedPack.documents[0].id}"]`);
  const validCanvas = validSticker.locator('canvas.lottie');
  await expect(validCanvas).toHaveCount(1);
  await expect(validCanvas).toBeVisible();
  await expect.poll(async() => hasVisibleContent(await validSticker.screenshot())).toBe(true);

  const handover = await page.evaluate(() => window.__v09Handover);
  expect(handover.sawEmptyAfterMedia).toBe(false);
  expect(handover.maxCanvasesSeen).toBe(1);

  // Corrupted .tgs sticker was downloaded, failed cleanly inside tlottie, left 0 canvases and 0 unhandled rejections.
  const brokenSticker = page.locator(`.chat.active .bubble .media-sticker-wrapper[data-doc-id="${animatedPack.documents[2].id}"]`);
  await expect(brokenSticker).toBeVisible();
  await expect.poll(() =>
    telegram.requestsOf('upload.getFile').some((r) => String(r.params.location?.id) === String(animatedPack.documents[2].id))
  ).toBe(true);
  await expect(brokenSticker.locator('canvas.lottie')).toHaveCount(0);
  expect(await page.evaluate(() => window.__v09Rejections)).toEqual([]);

  // Fitz skin-tone color replacements on real chat emoji bubbles (✋🏽 -> tone 3, ✋🏿 -> tone 5).
  const composerInput = page.locator('.chat.active .input-message-input[contenteditable="true"]:not(.input-field-input-fake)');
  const sendBtn = page.locator('.chat.active [data-testid="chat-composer-send"]');
  await composerInput.fill('✋🏽');
  await expect(sendBtn).toHaveAttribute('aria-label', 'Send Message');
  await sendBtn.click();
  await expect.poll(() => telegram.requestsOf('messages.sendMessage').length).toBe(1);
  await expect(composerInput).toBeEmpty();
  await expect(sendBtn).not.toHaveAttribute('aria-label', 'Send Message');

  await composerInput.fill('✋🏿');
  await expect(sendBtn).toHaveAttribute('aria-label', 'Send Message');
  await sendBtn.click();
  await expect.poll(() => telegram.requestsOf('messages.sendMessage').length).toBe(2);
  await expect(composerInput).toBeEmpty();

  const palette = [[191, 142, 104], [89, 68, 58]];
  const tone3Bubble = page.locator('.chat.active .bubble.emoji-big', {has: page.locator('.media-sticker-wrapper[data-sticker-emoji="✋🏽"]')});
  const tone5Bubble = page.locator('.chat.active .bubble.emoji-big', {has: page.locator('.media-sticker-wrapper[data-sticker-emoji="✋🏿"]')});
  await expect(tone3Bubble.locator('canvas.lottie')).toHaveCount(1);
  await expect(tone5Bubble.locator('canvas.lottie')).toHaveCount(1);

  for(const [index, bubble] of [tone3Bubble, tone5Bubble].entries()) {
    await expect.poll(async() => {
      const counts = countColorPixels(await bubble.locator('canvas.lottie').screenshot(), palette);
      return counts[index] > 20 && counts[1 - index] === 0;
    }).toBe(true);
  }

  // React to Bob's text message, then swap reaction and confirm single player & server sync.
  await page.evaluate(() => {
    const vibrate = navigator.vibrate.bind(navigator);
    window.vibrations = [];
    navigator.vibrate = (pattern) => {
      window.vibrations.push(pattern);
      return vibrate(pattern);
    };
  });
  const reactBubble = page.locator('.chat.active .bubble.is-in', {hasText: 'React to me'});
  const effectCanvas = page.locator('.emoji-animation-container .emoji-animation canvas.lottie');
  const reactionButtons = page.locator('.btn-menu.active .btn-menu-reactions .btn-menu-reactions-reaction');
  for(const index of [0, 1]) {
    await reactBubble.click({button: 'right'});
    await reactionButtons.nth(index).click();
    await expect.poll(() => telegram.requestsOf('messages.sendReaction').length).toBe(index + 1);
    await expect(reactBubble.locator('.reaction')).toHaveCount(1);
    await expect(effectCanvas).toBeVisible();
    await expect(effectCanvas).toHaveCount(0);
    expect(await page.evaluate(() => window.vibrations)).toEqual([]);
  }

  // Composer message effect: pick effect 1 -> swap to effect 2 -> send -> replay on bubble.
  await composerInput.fill('Message with animated effect');
  await sendBtn.click({button: 'right'});
  const sendMenuEffects = page.locator('.menu-send.active .btn-menu-reactions-reaction');
  await expect(sendMenuEffects).toHaveCount(2);
  await sendMenuEffects.first().click();

  const selectedEffect = page.locator('.chat.active [data-testid="chat-composer-selected-effect"]');
  await expect(selectedEffect).toHaveClass(/is-visible/);
  await expect(selectedEffect.locator(`.btn-send-effect[data-doc-id="${firstEffect.static_icon_id}"] img`)).toBeVisible();

  await sendBtn.click({button: 'right'});
  await expect(sendMenuEffects.nth(1)).toBeVisible();
  await sendMenuEffects.nth(1).click();
  await expect(selectedEffect.locator('.btn-send-effect')).toHaveCount(1);
  await expect(selectedEffect.locator(`.btn-send-effect[data-doc-id="${secondEffect.static_icon_id}"] img`)).toBeVisible();

  await sendBtn.click();
  const effectOutBubble = page.locator('.chat.active .bubble.is-out', {hasText: 'Message with animated effect'});
  await expect(effectOutBubble).toBeVisible();
  await expect(effectOutBubble.locator(`.time-effect[data-doc-id="${secondEffect.static_icon_id}"] img`)).toBeVisible();
  const sentWithEffect = telegram.requestsOf('messages.sendMessage').find((r) => String(r.params.effect) === secondEffect.id);
  expect(sentWithEffect).toBeTruthy();

  // Wait for any send-time effect animation to finish, then clicking the effect badge replays it cleanly.
  await expect(page.locator('.emoji-animation-container .emoji-animation')).toHaveCount(0);
  await effectOutBubble.locator(`.time-effect[data-effect-id="${secondEffect.id}"]`).click();
  await expect(effectCanvas).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.vibrations)).toContain(100);

  // Emoticons -> Stickers panel renders the animated pack cleanly (1 canvas per animated item, zero rejections).
  await page.locator('.chat.active .btn-icon.toggle-emoticons').click();
  await page.locator('[data-testid="emoticons-tab-stickers"]').click();
  const panelValid = page.locator(`#content-stickers .media-sticker-wrapper[data-doc-id="${animatedPack.documents[1].id}"]`);
  await expect(panelValid).toBeVisible();
  await expect(panelValid.locator('canvas.lottie')).toHaveCount(1);

  expect(telegram.requestsOf('messages.getStickerSet').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('upload.getFile').length).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__v09Rejections)).toEqual([]);
});
