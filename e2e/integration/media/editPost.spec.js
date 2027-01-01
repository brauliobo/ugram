import {installElectronHostFake} from '../../../src/tests/fakes/electronHost';
import {expect, test} from '../telegram';

for(const kind of ['video', 'photo']) {
  test(`opens the media editor for a channel ${kind}`, async({page, telegram, boot}) => {
    const {world} = telegram;
    const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
    const channel = world.addChannel({title: 'Gallery', creator: alice});
    const options = {caption: 'New release', width: 64, height: 64};
    if(kind === 'video') world.files.media.sendVideo(alice, channel, {...options, minBytes: 600_000});
    else world.files.media.sendPhoto(alice, channel, {...options, thumb: false, stripped: false});
    await page.addInitScript(installElectronHostFake);
    await boot([alice]);
    await page.locator('.chatlist-chat', {hasText: 'Gallery'}).click();
    const bubble = page.locator('.bubble', {hasText: options.caption});
    const media = bubble.locator(kind === 'video' ? 'video.media-video' : 'img.media-photo').last();
    await expect(media).toBeVisible();
    await expect(bubble.locator('.preloader-container')).toHaveCount(0);
    if(kind === 'photo') await expect(media).toHaveJSProperty('naturalWidth', options.width);
    const download = telegram.hold('upload.getFile');
    await media.click({button: 'right'});
    await page.locator('.btn-menu.active .btn-menu-item', {hasText: `Edit this ${kind}`}).click();
    const editor = page.locator('.media-editor__overlay');
    try {
      await expect(editor).toBeVisible();
    } finally {
      download.release();
    }
    await expect(editor.getByLabel('Brightness')).toBeVisible();
    if(kind === 'video') await expect(editor.locator('video')).toHaveJSProperty('videoWidth', options.width);
    await editor.locator('.media-editor__topbar-cancel').click();
    await expect(editor).toHaveCount(0);
    await media.click();
    const viewer = page.locator('.media-viewer-whole.active');
    const edit = viewer.locator(`[aria-label="Edit this ${kind}"]`);
    await expect(edit).toBeVisible();
    await edit.click();
    await expect(viewer).toHaveCount(0);
    const brightness = editor.getByLabel('Brightness');
    await expect(brightness).toBeVisible();
    await brightness.fill('20');
    await brightness.dispatchEvent('change');
    await editor.getByRole('button', {name: 'Done'}).click();
    await expect(page.locator('.popup-new-media')).toBeVisible();
    await expect(editor).toHaveCount(0);
  });
}

test('offers only caption editing for a video over the editor limit', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const channel = world.addChannel({title: 'Gallery', creator: alice});
  world.files.media.sendVideo(alice, channel, {caption: 'Full recording', minBytes: 101 * 1024 * 1024});
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Gallery'}).click();
  await page.locator('.bubble', {hasText: 'Full recording'}).click({button: 'right'});
  const menu = page.locator('.btn-menu.active');
  await expect(menu.getByText('Edit', {exact: true})).toBeVisible();
  await expect(menu.getByText('Edit this video')).toHaveCount(0);
  await expect(menu.getByText('Show in Folder')).toHaveCount(0);
});
