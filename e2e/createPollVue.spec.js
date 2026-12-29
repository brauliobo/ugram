import {expect, test as base} from '@playwright/test';

const SOURCE = /components\/popups\/createPoll/;
const test = base.extend({
  runtimeErrors: async({page}, use) => {
    const errors = [];
    page.on('console', (message) => {
      if(message.type() === 'error' && SOURCE.test(message.text())) errors.push(message.text());
    });
    page.on('pageerror', (error) => {
      const message = error.stack || error.message;
      if(SOURCE.test(message)) errors.push(message);
    });
    await use(errors);
    expect(errors).toEqual([]);
  }
});

async function mount(page, options = {}) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async({modulePath, options}) => {
    const {mountCreatePollE2E} = await import(modulePath);
    mountCreatePollE2E().show(options);
  }, {modulePath: '/src/components/popups/createPoll/e2eHarness.js', options});
}

test('edits, validates, attaches, configures a quiz, and submits the exact poll payload', async({page, runtimeErrors}) => {
  await mount(page);
  const popup = page.getByTestId('fixture-create-poll');
  await expect(page.getByTestId('create-poll-question')).toBeFocused();
  await page.getByTestId('create-poll-question').fill('Best place?');
  await page.getByTestId('create-poll-option-0').fill('Beach');
  await page.getByTestId('create-poll-option-0').press('Enter');
  await expect(page.getByTestId('create-poll-option-1')).toBeFocused();
  await page.getByTestId('create-poll-option-1').fill('Mountains');
  await page.getByTestId('poll-quiz').check();
  await page.getByTestId('poll-correct-0').click();
  await page.getByTestId('poll-media-button').first().click();
  await page.getByTestId('create-poll-submit').click();
  await expect(popup).toBeHidden();
  const payload = await page.evaluate(() => window.__createPollE2E.calls[0]);
  expect(payload).toMatchObject({
    question: 'Best place?',
    hasCorrectAnswer: true,
    allowAddingOptions: false,
    allowRevoting: false,
    pollOptions: [
      {text: 'Beach', checked: true},
      {text: 'Mountains'}
    ]
  });
  expect(payload.descriptionAttachment.type).toBe('photo');
  expect(runtimeErrors).toEqual([]);
});

test('serializes duration and mutual exclusions deterministically', async({page, runtimeErrors}) => {
  await mount(page);
  await page.getByTestId('create-poll-question').fill('Choose');
  await page.getByTestId('create-poll-option-0').fill('A');
  await page.getByTestId('create-poll-option-1').fill('B');
  await page.getByTestId('poll-show-who-voted').uncheck();
  await page.evaluate(() => window.__createPollE2E.getModel().update({durationLimited: true}));
  await page.getByTestId('poll-duration').click();
  await page.locator('.standard-select-menu [data-value="10800"]').click();
  await page.getByTestId('create-poll-submit').click();
  const payload = await page.evaluate(() => window.__createPollE2E.calls[0]);
  expect(payload).toMatchObject({
    allowAddingOptions: false,
    showWhoVoted: false,
    timeLimit: {type: 'duration', duration: 10800}
  });
  expect(runtimeErrors).toEqual([]);
});

test('uses RTL direction and phone/tablet responsive bounds', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 390, height: 720});
  await mount(page, {rtl: true});
  const popup = page.getByTestId('fixture-create-poll');
  await expect(popup).toHaveAttribute('dir', 'rtl');
  const box = await popup.locator('.create-poll').boundingBox();
  expect(box.width).toBeLessThanOrEqual(390);
  expect(box.height).toBeLessThanOrEqual(720);
  await page.getByTestId('create-poll-option-0').focus();
  await page.getByTestId('create-poll-option-0').press('Backspace');
  await expect(page.getByTestId('create-poll-option-0')).toBeFocused();
  expect(runtimeErrors).toEqual([]);
});
