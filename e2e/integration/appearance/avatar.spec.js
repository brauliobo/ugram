import {PNG} from 'pngjs';
import {expect, test} from '../telegram';

for(const group of [false, true]) {
  test(`generates a ${group ? 'group' : 'profile'} photo in the avatar editor`, async({page, telegram, boot}, info) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({colorScheme: group ? 'light' : 'dark'});
    const star = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 100;
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffca28';
      context.font = '96px sans-serif';
      context.textAlign = 'center';
      context.fillText('★', 50, 84);
      return canvas.toDataURL('image/webp').split(',')[1];
    });
    const {world} = telegram;
    const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
    const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
    world.addContact(alice, bob);
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello'});
    world[group ? 'groupPhotoEmojis' : 'profilePhotoEmojis'] = [world.files.customEmoji(511, star).id];
    await boot([alice]);
    if(group) {
      await page.locator('.btn-new-menu').click();
      await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'New Group'}).click();
      await page.getByTestId('add-members-tab').locator('.peer-selector-row', {hasText: 'Bob'}).click();
      await page.getByTestId('add-members-next').click();
    } else {
      await page.locator('#column-left .sidebar-tools-button').click();
      await page.locator('.btn-menu.active').getByRole('menuitem', {name: /Settings/}).click();
      await page.getByTestId('settings-profile-edit').click();
    }
    await page.getByRole('button', {name: 'Create photo with emoji'}).click();
    await page.locator('.emoji-category .custom-emoji[data-doc-id="511"]').click();
    await expect(page.locator('.media-editor__overlay')).toBeVisible();
    await expect.poll(async() => {
      const {data} = PNG.sync.read(await page.screenshot());
      let goldPixels = 0;
      for(let i = 0; i < data.length; i += 4) {
        if(data[i] > 225 && data[i + 1] > 170 && data[i + 2] < 85) goldPixels++;
      }
      return goldPixels;
    }).toBeGreaterThan(1000);
    await page.screenshot({path: info.outputPath('avatar.png')});
    await page.locator('.media-editor__overlay').getByRole('button', {name: 'Done'}).click();
    if(group) {
      await expect(page.locator('.avatar-edit-canvas')).toHaveAttribute('width', /[1-9]/);
      await page.getByTestId('new-group-next').click();
    } else {
      await page.getByTestId('edit-profile-save').click();
    }
    await expect.poll(() => telegram.requestsOf(group ? 'messages.editChatPhoto' : 'photos.uploadProfilePhoto').length).toBe(1);
  });
}
