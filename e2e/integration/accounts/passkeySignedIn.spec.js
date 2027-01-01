import {generateKeyPairSync, randomBytes} from 'node:crypto';
import {expect, test} from '../telegram';

test('switches to an already signed-in account when its passkey is chosen', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});

  const {privateKey, publicKey} = generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
  const rawId = randomBytes(16);
  alice.passkey = {id: rawId.toString('base64url'), publicKey};

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const {authenticatorId} = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true
    }
  });
  await cdp.send('WebAuthn.addCredential', {
    authenticatorId,
    credential: {
      credentialId: rawId.toString('base64'),
      isResidentCredential: true,
      rpId: 'localhost',
      privateKey: privateKey.export({type: 'pkcs8', format: 'der'}).toString('base64'),
      userHandle: Buffer.from(`2:${alice.id}`).toString('base64'),
      signCount: 0
    }
  });

  await boot([alice]);
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Add Account'}).click();
  await expect(page.locator('[data-testid=auth-passkey-button]')).toBeVisible();

  await page.locator('[data-testid=auth-passkey-button]').click();

  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await expect(page.locator('#auth-flow-root')).toHaveCount(0);
  expect(telegram.requestsOf('auth.finishPasskeyLogin')).toHaveLength(0);
});
