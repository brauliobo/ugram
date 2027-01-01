import {expect, test} from '../telegram';
import {makeJpeg} from '../../../src/tests/telegramApi/world/mediaBytes';

for(const kind of ['group', 'channel']) {
  test(`creates a ${kind} with the photo cropped in the avatar editor`, async({page, telegram, boot}) => {
    const {world} = telegram;
    const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
    const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
    world.addContact(alice, bob);
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello'});
    await boot([alice]);
    await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toBeVisible();
    const group = kind === 'group';
    await page.locator('.btn-new-menu').click();
    await page.locator('.btn-menu.active .btn-menu-item', {hasText: group ? 'New Group' : 'New Channel'}).click();
    if(group) {
      await page.getByTestId('add-members-tab').locator('.peer-selector-row', {hasText: 'Bob'}).click();
      await page.getByTestId('add-members-next').click();
      await expect(page.getByTestId('new-group-name')).toHaveValue('Alice & Bob');
    }
    await page.getByTestId(`new-${kind}-name`).fill('Book club');
    const chooser = page.waitForEvent('filechooser');
    if(group) await page.locator('.creation-avatar-editor[aria-busy="false"]').press('Enter');
    else await page.locator('.creation-avatar-editor .avatar-edit').click();
    await (await chooser).setFiles({
      name: 'books.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(makeJpeg({width: 320, height: 240}))
    });
    await page.locator('.media-editor__overlay').getByRole('button', {name: 'Done'}).click();
    await expect(page.locator('.avatar-edit-canvas')).toHaveAttribute('width', /[1-9]/);
    await page.getByTestId(`new-${kind}-next`).click();
    await expect(page.locator('.chat.active .chat-info .peer-title')).toHaveText('Book club');
    await expect(page.locator('.chat.active .chat-info img.avatar-photo')).toBeVisible();
    const [upload] = telegram.requestsOf('upload.saveFilePart');
    const [edit] = telegram.requestsOf(group ? 'messages.editChatPhoto' : 'channels.editPhoto');
    expect(edit.params.photo).toMatchObject({_: 'inputChatUploadedPhoto', file: {id: upload.params.file_id}});
  });
}
