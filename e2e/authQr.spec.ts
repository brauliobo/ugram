import {test, expect} from './fixtures';

function paintedQrPixelCount(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[class*=qrCanvas]');
    if(!canvas) return 0;

    const ctx = canvas.getContext('2d');
    if(!ctx) return 0;

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let painted = 0;
    for(let i = 0; i < data.length; i += 4) {
      if(data[i + 3]) ++painted;
    }

    return painted;
  });
}

test('renders login QR code canvas', async({page}) => {
  await page.goto('./', {waitUntil: 'domcontentloaded'});

  await page.evaluate(() => {
    const managers = (window as any).rootScope.managers;
    managers.apiManager = {
      invokeApi: async(method: string) => {
        if(method === 'auth.exportLoginToken') {
          return {
            _:       'auth.loginToken',
            token:   new Uint8Array([1, 3, 3, 7, 9, 11, 13, 17]),
            expires: Date.now() / 1000 + 60
          };
        }

        return {_: 'nearestDc', country: 'US', this_dc: 2, nearest_dc: 2};
      },
      getNetworkerVoid: async(): Promise<undefined> => undefined
    };
    managers.appStateManager = {pushToState: async(): Promise<undefined> => undefined};
    managers.timeManager = {getServerTimeOffset: async(): Promise<number> => 0};
  });

  await page.getByText(/Log in by QR Code/).click();

  await expect(page.getByText('Scan with Telegram app on your phone')).toBeVisible();
  await expect.poll(() => paintedQrPixelCount(page)).toBeGreaterThan(0);
});
