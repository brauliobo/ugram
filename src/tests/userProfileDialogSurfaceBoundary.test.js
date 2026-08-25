import fs from 'node:fs';
import path from 'node:path';

describe('user profile dialog surface boundary', () => {
  test('keeps production menu, row, sidebar and state imports in the adapter', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/components/profile/userProfileDialogSurface.jsx'),
      'utf8'
    );

    for(const forbidden of [
      'buttonMenuToggle',
      'rowTsx',
      'createContextMenu',
      'sidebarRight',
      '@stores/',
      'rootScope',
      'appImManager'
    ]) {
      expect(source).not.toContain(forbidden);
    }
  });

  test('uses the native session avatar and owns its Vue lifecycle', () => {
    const popup = fs.readFileSync(
      path.join(process.cwd(), 'src/components/autonomousDialogList/userProfilePopup.jsx'),
      'utf8'
    );
    const header = fs.readFileSync(
      path.join(process.cwd(), 'src/components/profile/userProfileDialogHeader.jsx'),
      'utf8'
    );

    expect(popup).toContain('UserProfileDialogHeader');
    expect(header).toContain("import SessionAvatar from '@components/vueTabs/SessionAvatar.vue'");
    expect(header).toContain('avatarMount?.unmount()');
  });

  test('keeps the profile QR action keyboard accessible', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/components/peerProfile.jsx'),
      'utf8'
    );

    expect(source).toContain("icon=\"qr\" tabIndex={0} aria-label={i18n('QRCode.Title').textContent}");
  });
});
