import {expect, test} from './telegram';

async function watchSearchTransition(page) {
  await page.evaluate(() => {
    window.__searchTransitionObserver?.disconnect();
    const search = document.querySelector('#search-container');
    const slider = search.parentElement;
    const states = [];
    window.__searchTransitionLog = states;
    const observer = new MutationObserver(() => {
      states.push({
        animating: slider.classList.contains('animating'),
        to: search.classList.contains('to'),
        active: search.classList.contains('active'),
        animations: search.getAnimations().map((a) => ({
          name: a.animationName || '',
          playState: a.playState
        }))
      });
    });
    observer.observe(slider, {attributes: true, attributeFilter: ['class']});
    observer.observe(search, {attributes: true, attributeFilter: ['class']});
    window.__searchTransitionObserver = observer;
  });
}

test('global search plays its fade animation and finishes at once when animations are off', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});

  await boot([alice]);
  const chat = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(chat).toBeVisible();

  const searchInput = page.locator('#column-left .input-search-input');
  const searchPane = page.locator('#search-container');
  const slider = page.locator('#column-left .item-main > .sidebar-content');

  await watchSearchTransition(page);
  await searchInput.click();
  await expect(searchPane).toHaveClass(/\bactive\b/);
  await expect(slider).not.toHaveClass(/\banimating\b/);

  const animatedLog = await page.evaluate(() => window.__searchTransitionLog);
  expect(animatedLog.some((entry) =>
    entry.animating && entry.to && entry.animations.some((a) => a.playState === 'running')
  )).toBe(true);

  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.locator('#column-left .sidebar-back-button').click();
  await expect(searchPane).not.toHaveClass(/\bactive\b/);

  await watchSearchTransition(page);
  await searchInput.click();
  await expect(searchPane).toHaveClass(/\bactive\b/);
  await expect(slider).not.toHaveClass(/\banimating\b/);

  const reducedLog = await page.evaluate(() => window.__searchTransitionLog);
  expect(reducedLog.some((entry) => entry.animations.some((a) => a.playState === 'running'))).toBe(false);
  expect(reducedLog.at(-1)).toMatchObject({animating: false, to: false, active: true});
});
