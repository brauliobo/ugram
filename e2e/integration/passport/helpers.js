import {generateKeyPairSync} from 'node:crypto';
import {expect} from '../telegram';
import {twoStepPassword} from '../../../src/tests/telegramApi/world/srp';

export const required = (name, pFlags = {}) => ({_: 'secureRequiredType', type: {_: 'secureValueType' + name}, pFlags});

export async function request({page, telegram, boot}, scope, requiredTypes) {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const password = 'example password';
  alice.password = twoStepPassword(password, {email: 'alice@example.com'});
  const bot = world.addUser({firstName: 'Example Service', bot: true, username: 'example_service_bot'});
  const {publicKey, privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
  const key = publicKey.export({type: 'pkcs1', format: 'pem'});
  bot.passport = {key, scope, required: requiredTypes, errors: []};
  const query = new URLSearchParams({bot_id: bot.id, public_key: key, scope, nonce: 'example-request'});
  const url = await boot([alice]);
  await page.setViewportSize({width: 390, height: 844});
  const open = async(prefix) => {
    await page.goto(url + '#?tgaddr=' + encodeURIComponent(prefix + query));
    await expect(popup).toContainText('Example Service');
  };
  const popup = page.getByTestId('passport');
  const button = (name) => popup.getByRole('button', {name, exact: true});
  const unlock = async(current = password) => {
    await popup.getByTestId('password-popup-input').fill(current);
    await button('Continue').click();
    await expect(popup.getByRole('button', {name: 'Continue'})).toHaveCount(0);
  };
  return {alice, bot, button, open, password, popup, privateKey, unlock, world};
}
