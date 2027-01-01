import {chromium} from '@playwright/test';
import {expect, test as base} from '../telegram';

const test = base.extend({
  profile: async({}, use, testInfo) => {
    const launch = () => chromium.launchPersistentContext(testInfo.outputPath('profile'));
    let context = await launch();
    try {
      await use({
        page: context.pages()[0],
        async restart() {
          await context.close();
          context = await launch();
          return context.pages()[0];
        }
      });
    } finally {
      await context.close();
    }
  },
  page: async({profile}, use) => use(profile.page)
});

test('keeps the chat list when closing at first render', async({profile, page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  const held = telegram.hold('messages.getDialogs');
  const url = await boot([alice]);
  await held.next();
  held.release();
  const conversation = (view) => view.locator('.chatlist-chat', {hasText: 'Bob'}).getByText('Hello Alice');
  await conversation(page).waitFor();

  const reopened = await profile.restart();
  await reopened.goto(url);
  await expect(conversation(reopened)).toBeVisible();
});
