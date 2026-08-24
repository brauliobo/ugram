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
});
