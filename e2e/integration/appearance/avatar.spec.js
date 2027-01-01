import {expect, test} from '../telegram';
import {openSettings} from '../settings/helpers';

for(const group of [false, true]) {
  test(`generates a ${group ? 'group' : 'profile'} photo in the avatar editor`, async({page, telegram, boot}, info) => {
    const {world} = telegram;
    const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
    const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
    world.addContact(alice, bob);
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello'});
    world[group ? 'groupPhotoEmojis' : 'profilePhotoEmojis'] = [world.files.customEmoji(511).id];
    await boot([alice]);
    if(group) {
      await page.locator('.btn-new-menu').click();
      await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'New Group'}).click();
      await page.getByTestId('add-members-tab').locator('.peer-selector-row', {hasText: 'Bob'}).click();
      await page.getByTestId('add-members-next').click();
    } else {
      await openSettings(page);
      await page.getByTestId('settings-profile-edit').click();
    }
    await page.getByRole('button', {name: 'Create photo with emoji'}).click();
    await page.locator('.emoji-category .custom-emoji[data-doc-id="511"]').click();
    await expect(page.locator('.media-editor__overlay')).toBeVisible();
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
