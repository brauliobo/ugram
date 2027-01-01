import {installElectronHostFake} from '../../../src/tests/fakes/electronHost';
import {expect, test} from '../telegram';

test('reveals a saved channel video from its bubble and viewer', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const channel = world.addChannel({title: 'Gallery', creator: alice});
  world.files.media.sendVideo(alice, channel, {caption: 'Trailer', fileName: 'clip.mp4'});
  world.files.media.sendVideo(alice, channel, {caption: 'Feature', fileName: 'clip.mp4'});
  await page.addInitScript(installElectronHostFake);
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Gallery'}).click();

  const video = caption => page.locator('.bubble', {hasText: caption}).locator('video.media-video');
  const menu = page.locator('.btn-menu.active');
  const folder = menu.locator('.btn-menu-item', {hasText: 'Show in Folder'});
  const download = menu.locator('.btn-menu-item', {hasText: 'Download'});
  const saved = () => page.evaluate(() => window.__electronHostLog.savedFiles);
  const opened = () => page.evaluate(() => window.__electronHostLog.openedFiles);
  await video('Feature').click({button: 'right'});
  await expect(download).toBeVisible();
  await expect(folder).toHaveCount(0);
  await download.click();
  await expect.poll(saved).toHaveLength(1);
  const [{filePath}] = await saved();
  const reveal = {action: 'showInFolder', filePath};

  await video('Feature').click({button: 'right'});
  await expect(folder).toBeVisible();
  await folder.click();
  await expect.poll(opened).toEqual([reveal]);
  await video('Trailer').click({button: 'right'});
  await expect(download).toBeVisible();
  await expect(folder).toHaveCount(0);
  await page.keyboard.press('Escape');

  await video('Feature').click();
  const player = page.locator('.media-viewer-whole.active video.ckin__video');
  await expect(player).toBeVisible();
  await player.click({button: 'right'});
  await expect(folder).toBeVisible();
  await folder.click();
  await expect.poll(opened).toEqual([reveal, reveal]);
  await expect.poll(saved).toHaveLength(1);
});
