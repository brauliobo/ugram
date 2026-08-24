import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const settingsOverviewSource = readFileSync(
  resolve(process.cwd(), 'src/components/vueTabs/SettingsOverviewTab.vue'),
  'utf8'
);
const sidebarSource = readFileSync(
  resolve(process.cwd(), 'src/components/sidebarLeft/index.ts'),
  'utf8'
);

describe('settings overview surface', () => {
  it('imports the icon renderer used by the Pug template', () => {
    expect(settingsOverviewSource).toContain('import {getIconContent} from \'@components/icon\';');
    expect(settingsOverviewSource).toContain('{{ getIconContent(\'search\') }}');
  });

  it('opens Contacts from the desktop person toolbar button', () => {
    expect(sidebarSource).toMatch(
      /addButton\('user', DESKTOP_BOTTOM_BAR_LABELS\[0\],[\s\S]*?this\.createTab\(AppContactsTab\)\.open\(\)/
    );
  });
});
