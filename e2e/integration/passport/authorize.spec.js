import {createDecipheriv, createHash, pbkdf2Sync, privateDecrypt} from 'node:crypto';
import {expect, test} from '../telegram';
import {request, required} from './helpers';
import {openSettingsSubtab} from '../settings/helpers';

const digest = (hash, bytes) => createHash(hash).update(bytes).digest();
function decrypt(material, bytes) {
  const decipher = createDecipheriv('aes-256-cbc', material.subarray(0, 32), material.subarray(32, 48));
  decipher.setAutoPadding(false);
  return Buffer.concat([decipher.update(bytes), decipher.final()]);
}

function open(bytes, secret, hash) {
  const data = decrypt(digest('sha512', Buffer.concat([secret, hash])), bytes);
  expect(digest('sha256', data)).toEqual(Buffer.from(hash));
  expect(data[0]).toBeGreaterThanOrEqual(32);
  return data.subarray(data[0]);
}

test('shares encrypted scans and verified contacts and retains access after changing the password', async({page, telegram, boot}) => {
  const scope = JSON.stringify({v: 1, data: [{one_of: [{type: 'passport', translation: true}, 'identity_card']}, 'phone', 'email']});
  const identity = [required('Passport', {translation_required: true}), required('IdentityCard')];
  const {alice, bot, button, open: openLink, password, popup, privateKey, unlock, world} = await request(
    {page, telegram, boot}, scope, [{_: 'secureRequiredTypeOneOf', types: identity}, required('Phone'), required('Email')]
  );
  await openLink('tg://passport?');
  await unlock();
  await expect(button('Authorize')).toBeDisabled();
  await popup.getByTestId('passport-Passport').click();
  await popup.getByLabel('Document number').fill('EXAMPLE123');
  const image = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    context.fillStyle = '#dcecf8';
    context.fillRect(0, 0, 300, 150);
    context.fillStyle = '#173750';
    context.font = 'bold 20px sans-serif';
    context.fillText('SAMPLE DOCUMENT', 24, 52);
    context.fillText('EXAMPLE123', 24, 94);
    return canvas.toDataURL().split(',')[1];
  }), 'base64');
  for(const name of ['frontSide', 'translation']) {
    await popup.locator('input[name="' + name + '"]').setInputFiles({name: 'scan.png', mimeType: 'image/png', buffer: image});
    await expect(popup.locator('img[alt]')).toHaveCount(name === 'frontSide' ? 1 : 2);
  }
  await button('Save').click();
  await expect(popup.getByTestId('passport-Passport')).toContainText('EXAMPLE123');
  for(const [kind, contact, code] of [['Phone', '15550100001', '12345'], ['Email', 'alice@example.com', '123456']]) {
    await popup.getByTestId('passport-' + kind).click();
    await popup.locator('[name=contact]').fill(contact);
    await button('Save').click();
    await popup.getByLabel('Verification code').fill(code);
    await button('Continue').click();
    await expect(popup.getByTestId('passport-' + kind)).toContainText(contact);
  }
  await button('Authorize').click();
  await expect(popup).toContainText('Your information has been shared');
  const {credentials, value_hashes} = bot.passport.authorization;
  expect(value_hashes).toHaveLength(3);
  const secret = privateDecrypt({key: privateKey, oaepHash: 'sha1'}, credentials.secret);
  const details = JSON.parse(open(credentials.data, secret, credentials.hash));
  expect(details.nonce).toBe('example-request');
  expect(Object.keys(details.secure_data)).toEqual(['passport']);
  const {passport} = details.secure_data;
  const account = world.account(alice.id);
  const saved = account.passport.get('secureValueTypePassport');
  const settings = alice.secureSettings;
  const material = pbkdf2Sync(password, settings.secure_algo.salt, 100000, 64, 'sha512');
  const master = decrypt(material, settings.secure_secret);
  expect(master.reduce((sum, byte) => sum + byte, 0) % 255).toBe(239);
  expect(digest('sha256', master).readBigInt64LE()).toBe(BigInt(settings.secure_secret_id));
  const docSecret = decrypt(digest('sha512', Buffer.concat([master, saved.data.data_hash])), saved.data.secret);
  expect(docSecret.toString('base64')).toBe(passport.data.secret);
  expect(JSON.parse(open(saved.data.data, docSecret, saved.data.data_hash))).toEqual({document_no: 'EXAMPLE123'});
  for(const [record, info] of [[saved.front_side, passport.front_side], [saved.translation[0], passport.translation[0]]]) {
    const {bytes} = account.passportFiles.get(String(record.id));
    expect(open(bytes, Buffer.from(info.secret, 'base64'), Buffer.from(info.file_hash, 'base64')).readUInt16BE()).toBe(0xffd8);
  }
  expect(telegram.requestsOf('account.verifyPhone')).toHaveLength(1);
  expect(telegram.requestsOf('account.verifyEmail')).toHaveLength(1);
  expect(alice.loginEmail).toBeUndefined();
  await button('Done').click();
  await expect(popup).toHaveCount(0);
  await page.setViewportSize({width: 1280, height: 800});
  await expect(page).not.toHaveURL(/tgaddr/);
  await page.reload();
  const {childTab} = await openSettingsSubtab(page, 'settings-row-privacy', 'privacy-and-security-settings');
  await childTab.getByTestId('privacy-row-two-factor').click();
  const nextPassword = 'new example password';
  const submit = async(step, text) => {
    const tab = page.locator('.tabs-tab.active:not(.from)');
    await tab.getByTestId('two-factor-' + step + '-input').fill(text);
    await tab.getByTestId('two-factor-' + step + '-continue').click();
  };
  await submit('enter-password', password);
  await page.getByTestId('two-factor-main-change').click();
  await submit('enter-password', nextPassword);
  await submit('re-enter-password', nextPassword);
  await submit('hint', 'example');
  await submit('email', 'alice@example.com');
  await page.getByTestId('two-factor-set-return').click();
  await page.getByTestId('settings-row-privacy').click();
  await page.locator('.tabs-tab.active:not(.from)').getByTestId('privacy-row-passport').click();
  await page.setViewportSize({width: 390, height: 844});
  await unlock(nextPassword);
  expect(telegram.requestsOf('account.getAllSecureValues')).toHaveLength(1);
  await popup.getByTestId('passport-Passport').click();
  await expect(popup.getByLabel('Document number')).toHaveValue('EXAMPLE123');
  await expect(popup.locator('img[alt]')).toHaveCount(2);
  await button('Delete').click();
  await page.locator('.popup-confirmation .popup-button.danger').click();
  await expect(popup.getByTestId('passport-Passport')).toContainText('Add');
  expect(telegram.requestsOf('account.deleteSecureValue')).toHaveLength(1);
});
