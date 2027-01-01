import {chatWithBob} from '../chat';

const latin1 = (bytes) => Buffer.from(bytes).toString('latin1');

it('enables, verifies with lock/unlock, changes, and disables passcode lock while encrypting stored data', async() => {
  const {server, user, alice} = await chatWithBob();
  const {authKey} = [...server.sessions.values()].find((session) => session.userId === alice.id);

  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-privacy"]');
  await user.click('[data-testid="privacy-row-passcode"]:not([aria-disabled="true"])');
  await user.see('.privacy-and-security-container:not(.active)');
  await user.click('[data-testid="passcode-lock-turn-on"]');

  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '1234');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Set passcode');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '1234');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');

  await user.gone('[data-testid="passcode-enter-password"]');
  await user.see('[data-testid="passcode-lock-enabled"]');

  // Nothing readable remains in plain localStorage; the encrypted payload in IDB shows no session data.
  for(const name of ['user_auth', 'account1', 'dc']) expect(localStorage.getItem(name)).toBeNull();
  const cipher = await new Promise((resolve, reject) => {
    const request = indexedDB.open('tweb-common');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const getRequest = db.transaction('localStorage__encrypted', 'readonly').objectStore('localStorage__encrypted').get('data');
      getRequest.onerror = () => reject(getRequest.error);
      getRequest.onsuccess = () => {
        db.close();
        resolve(getRequest.result);
      };
    };
  });
  expect(cipher).toBeInstanceOf(Uint8Array);
  expect(cipher.byteLength).toBeGreaterThan(authKey.length);
  for(const secret of ['user_auth', 'account1', 'dc2_auth_key', 'dc2_server_salt', authKey, String(alice.id)]) {
    expect(latin1(cipher)).not.toContain(secret);
  }

  // Close back to Privacy and Security, then verify wrong vs right passcode on re-entry.
  await user.click('.tabs-tab.active:not(.from) .sidebar-close-button');
  await user.gone('[data-testid="passcode-lock-settings"]');
  await user.see('[data-testid="privacy-row-passcode"]', 'On');
  await user.click('[data-testid="privacy-row-passcode"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Next');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '9999');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.see('[data-testid="passcode-enter-error"]');

  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '1234');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.gone('[data-testid="passcode-enter-password"]');
  await user.see('[data-testid="passcode-lock-enabled"]');

  // Change passcode to 5678 and verify old passcode is rejected on re-entry.
  await user.click('[data-testid="passcode-lock-change"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Next');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '5678');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Set passcode');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '5678');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.gone('[data-testid="passcode-enter-password"]');
  await user.see('[data-testid="passcode-lock-enabled"]');

  await user.click('.tabs-tab.active:not(.from) .sidebar-close-button');
  await user.gone('[data-testid="passcode-lock-settings"]');
  await user.click('[data-testid="privacy-row-passcode"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Next');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '1234');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.see('[data-testid="passcode-enter-error"]');

  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '5678');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.gone('[data-testid="passcode-enter-password"]');
  await user.see('[data-testid="passcode-lock-enabled"]');

  await user.click('[data-testid="passcode-lock-turn-off"]');
  await user.click('.popup-confirmation .popup-button.danger');
  await user.gone('[data-testid="passcode-lock-settings"]');
  await user.see('[data-testid="privacy-row-passcode"]', 'Off');
});
