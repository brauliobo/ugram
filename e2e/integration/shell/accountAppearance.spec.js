import {expect, test} from '../telegram';

async function openColors(tab) {
  await tab.locator('.ugram-sidebar-bottom-bar').getByRole('button', {name: 'Settings'}).click();
  await tab.getByTestId('settings-row-general').click();
  await tab.getByTestId('general-chat-background').click();
  await tab.getByTestId('chat-background-color').click();
  await expect(tab.getByTestId('background-color-grid')).toBeVisible();
}

test('shares chat background, theme and language with a different signed-in account', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(alice.id, {_: 'peerUser', user_id: bob.id}, {text: 'See you soon'});
  world.languages = [{
    _: 'langPackLanguage',
    pFlags: {official: true},
    name: 'German',
    native_name: 'Deutsch',
    lang_code: 'de',
    plural_code: 'de',
    strings_count: 2,
    translated_count: 2,
    translations_url: 'https://example.com/de'
  }];
  world.langStrings = {de: {LanguageName: 'Deutsch', Search: 'Suchen'}};
  const url = new URL(await boot([alice, bob]));
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  const other = await page.context().newPage();
  other.on('pageerror', (error) => telegram.fail(error));
  url.searchParams.set('account', '2');
  await other.goto(url.href);
  await expect(other.locator('.chatlist-chat', {hasText: 'Alice'})).toBeVisible();

  await Promise.all([openColors(page), openColors(other)]);
  const blue = '[data-color="#008dd0"]';
  await expect(other.locator(blue)).not.toHaveClass(/active/);
  await page.locator(blue).click();
  await expect(page.locator(blue)).toHaveClass(/active/);
  await expect(other.locator(blue)).toHaveClass(/active/);

  const bar = page.locator('.ugram-sidebar-bottom-bar');
  await bar.getByRole('button', {name: 'Chats'}).click();
  await page.locator('#column-left .sidebar-tools-button').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'More'}).hover();
  await page.locator('.sidebar-tools-submenu .btn-menu-item', {hasText: 'Dark Mode'}).click();
  await expect(page.locator('html')).toHaveClass(/night/);
  await expect(other.locator('html')).toHaveClass(/night/);

  await other.locator('.ugram-sidebar-bottom-bar').getByRole('button', {name: 'Chats'}).click();
  for(const tab of [page, other]) {
    await tab.locator('.ugram-sidebar-bottom-bar').getByRole('button', {name: 'Settings'}).click();
    await tab.getByTestId('settings-row-language').click();
    await expect(tab.getByTestId('language-option-de').locator('input')).not.toBeChecked();
  }
  await page.getByTestId('language-option-de').click();
  await telegram.request('langpack.getLangPack', ({lang_code}) => lang_code === 'de');
  for(const tab of [page, other]) {
    await expect(tab.getByTestId('language-option-de').locator('input')).toBeChecked();
  }
  await other.close();
});
