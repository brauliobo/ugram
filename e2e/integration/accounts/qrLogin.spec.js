import {expect, test} from '../telegram';
import {scanLoginQr} from '../../../src/tests/telegramApi/world/login';

function paintedQrPixelCount(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas[class*=qrCanvas]');
    if(!canvas) return 0;
    const ctx = canvas.getContext('2d');
    if(!ctx) return 0;
    const {data} = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let painted = 0;
    for(let i = 0; i < data.length; i += 4) {
      if(data[i + 3]) ++painted;
    }
    return painted;
  });
}

test('renders the QR code and signs in once scanned', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot();

  await expect(page.locator('[data-testid=auth-sign-qr-card]')).toBeVisible();
  await expect.poll(() => paintedQrPixelCount(page)).toBeGreaterThan(0);

  await telegram.request('auth.exportLoginToken');
  scanLoginQr(telegram, alice);

  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await expect(page.locator('#auth-flow-root')).toHaveCount(0);
});
