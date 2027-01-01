import {expect, test} from '../telegram';
import {request, required} from './helpers';

test('corrects a service error on a saved field and shares personal details and address', async({page, telegram, boot}) => {
  const scope = JSON.stringify({v: 1, data: [{type: 'personal_details', native_names: true}, 'address']});
  const {alice, bot, button, open, popup, unlock, world} = await request(
    {page, telegram, boot}, scope, [required('PersonalDetails', {native_names: true}), required('Address')]
  );
  await open('tg://resolve?domain=telegrampassport&');
  await popup.getByTestId('password-popup-input').fill('incorrect');
  await button('Continue').click();
  await expect(popup.getByRole('alert')).toBeVisible();
  await unlock();
  await popup.getByTestId('passport-PersonalDetails').click();
  const field = (name) => popup.locator('[name="' + name + '"]');
  await field('firstName').fill('Alice');
  await field('lastName').fill('Example');
  await field('birthDate').fill('1990-01-02');
  await field('gender').selectOption('female');
  await field('countryCode').selectOption('US');
  await field('residenceCountryCode').selectOption('US');
  await button('Save').click();
  await expect(popup.getByTestId('passport-PersonalDetails')).toContainText('Alice Example');
  await popup.getByTestId('passport-Address').click();
  await field('streetLine1').fill('100 Example Street');
  await field('city').fill('Example City');
  await field('countryCode').selectOption('US');
  await field('postCode').fill('12345');
  await button('Save').click();
  await expect(button('Authorize')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  const saved = world.account(alice.id).passport.get('secureValueTypeAddress');
  bot.passport.errors.push({
    _: 'secureValueErrorData', type: saved.type, data_hash: saved.data.data_hash, field: 'post_code', text: 'Check postal code'
  });
  await open('https://t.me/telegrampassport?');
  await unlock();
  await expect(button('Authorize')).toBeDisabled();
  await popup.getByTestId('passport-Address').click();
  await expect(popup.locator('.ds-text-field', {has: page.locator('[name=postCode]')})).toContainText('Check postal code');
  await field('postCode').fill('12346');
  await button('Save').click();
  await button('Authorize').click();
  await expect(popup).toContainText('Your information has been shared');
  expect(telegram.requestsOf('help.getPassportConfig')).toHaveLength(2);
  expect(telegram.requestsOf('account.acceptAuthorization')).toHaveLength(1);
});
