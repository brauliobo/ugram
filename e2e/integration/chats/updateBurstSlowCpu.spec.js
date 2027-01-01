import {expect, test} from '../telegram';
import {installChatlistFrameProbe} from '../../../src/tests/fakes/chatlistFrameProbe';

const peerUser = (user) => ({_: 'peerUser', user_id: user.id});
const CHATS = 40;
const BURST_ROUNDS = 3;

test('a burst of chat updates on a slow CPU reorders the list without flicker', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const senders = [];
  for(let i = 0; i < CHATS; ++i) {
    const user = telegram.world.addUser({firstName: `Sender${String(i).padStart(2, '0')}`, phone: `1555020${String(i).padStart(4, '0')}`});
    telegram.world.send(user.id, peerUser(alice), {text: `hello ${i}`});
    senders.push(user);
  }

  const url = await boot([alice]);
  await expect(page.locator('.chatlist-chat', {hasText: 'Sender39'})).toBeVisible();
  await expect(page.locator('.chatlist .loading-dialog-skeleton')).toHaveCount(0);
  await page.goto('about:blank');
  const differencesBefore = telegram.requestsOf('updates.getDifference').length;

  for(let round = 0; round < BURST_ROUNDS; ++round) {
    for(let i = 0; i < CHATS; ++i) {
      telegram.world.send(senders[i].id, peerUser(alice), {text: `burst ${round}-${i}`});
    }
  }

  telegram.world.send(senders[33].id, peerUser(alice), {text: 'caught up'});
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: 6});
  await page.addInitScript(`(${installChatlistFrameProbe})()`);
  await page.goto(url);
  const seeFirst = async(index, text) => {
    const id = String(senders[index].id);
    await expect(page.locator(`.chatlist-chat[data-peer-id="${id}"]`)).toContainText(text);
    await expect.poll(() => page.evaluate(() => window.__chatlistProbe.settledFirst)).toBe(id);
  };
  await seeFirst(33, 'caught up');
  expect(telegram.requestsOf('updates.getDifference').length).toBeGreaterThan(differencesBefore);
  await expect(page.locator('.chatlist-chat', {hasText: 'Sender39'})).toContainText(`burst ${BURST_ROUNDS - 1}-39`);

  const startupMoves = await page.evaluate(() => window.__chatlistProbe.moves);
  expect(startupMoves).toContain(String(senders[33].id));
  telegram.world.send(senders[35].id, peerUser(alice), {text: 'live update'});
  await seeFirst(35, 'live update');
  const probe = await page.evaluate(() => window.__chatlistProbe);
  expect(probe.stages).toEqual(['snapshot', 'live']);
  expect(probe.moves.slice(startupMoves.length)).toContain(String(senders[35].id));
  expect(probe.blankFrames).toBe(0);
  expect(probe.skeletons).toBe(0);
  expect(probe.jumps).toEqual([]);

  await page.emulateMedia({reducedMotion: 'reduce'});
  telegram.world.send(senders[32].id, peerUser(alice), {text: 'reduced motion'});
  await seeFirst(32, 'reduced motion');
  expect(await page.evaluate(() => window.__chatlistProbe.moves)).toEqual(probe.moves);
});
