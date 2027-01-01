import {expect} from '../telegram';

export async function captureThemes(page, info, name) {
  for(const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    if(colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/night/);
    await page.screenshot({path: info.outputPath(colorScheme + '-' + name + '.png'), animations: 'disabled'});
  }
}
