import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {makeJpeg} from '../../telegramApi/world/mediaBytes';

function withMockedFileInput(file, fn) {
  const origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function() {
    if(this.type === 'file') {
      Object.defineProperty(this, 'files', {
        configurable: true,
        value: [file]
      });
      this.dispatchEvent(new Event('change', {bubbles: true}));
      return;
    }
    return origClick.call(this);
  };
  return Promise.resolve().then(fn).finally(() => {
    HTMLInputElement.prototype.click = origClick;
  });
}

it('shows an optimistic wallpaper preview on upload, supports cancelling mid-upload, and installs a completed upload', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const {user} = await boot({server, accounts: [alice]});

  await user.click('[data-navigation-id="settings"]');
  await user.click('[data-testid="settings-row-general"]');
  await user.click('[data-testid="general-chat-background"]');
  await user.see('[data-testid="chat-background-settings"]');
  await user.see('[data-testid="chat-background-grid"][aria-busy="false"]');

  const initialCount = document.querySelectorAll('[data-testid="chat-background-grid"] .grid-item').length;

  // 1. Cancel an in-flight upload cleanly while saveFilePart is held
  const cancelHold = server.hold('upload.saveFilePart');
  const canceledFile = new File([makeJpeg({width: 80, height: 80})], 'canceled-bg.jpg', {type: 'image/jpeg'});
  await withMockedFileInput(canceledFile, async() => {
    await user.click('[data-testid="chat-background-upload"]');
    await user.see('[data-testid="chat-background-grid"] .grid-item .preloader-container');
  });

  const midCount = document.querySelectorAll('[data-testid="chat-background-grid"] .grid-item').length;
  expect(midCount).toBe(initialCount + 1);

  await user.click('[data-testid="chat-background-grid"] .grid-item .preloader-container');
  await user.gone('[data-testid="chat-background-grid"] .grid-item .preloader-container');
  await expect.poll(() => document.querySelectorAll('[data-testid="chat-background-grid"] .grid-item').length).toBe(initialCount);
  cancelHold.release();
  expect(server.requestsOf('account.uploadWallPaper')).toHaveLength(0);

  // 2. Upload completes and persists on the server
  const completeHold = server.hold('upload.saveFilePart');
  const savedFile = new File([makeJpeg({width: 96, height: 96})], 'saved-bg.jpg', {type: 'image/jpeg'});
  await withMockedFileInput(savedFile, async() => {
    await user.click('[data-testid="chat-background-upload"]');
    await user.see('[data-testid="chat-background-grid"] .grid-item .preloader-container');
  });

  const uploadWallPaperReq = server.request('account.uploadWallPaper');
  completeHold.release();
  await uploadWallPaperReq;
  await user.gone('[data-testid="chat-background-grid"] .grid-item .preloader-container');
  expect(server.requestsOf('upload.saveFilePart').length).toBeGreaterThanOrEqual(1);
  expect(document.querySelectorAll('[data-testid="chat-background-grid"] .grid-item').length).toBe(initialCount + 1);
});
