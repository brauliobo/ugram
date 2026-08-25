import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const settingsOverviewSource = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/SettingsOverviewTab.vue'), 'utf8');
const sidebarSource = readFileSync(resolve(process.cwd(), 'src/components/sidebarLeft/index.js'), 'utf8');
const shellSource = readFileSync(resolve(process.cwd(), 'src/ugram/scss/ugram.scss'), 'utf8');
describe('settings overview surface', () => {
    it('imports the icon renderer used by the Pug template', () => {
        expect(settingsOverviewSource).toMatch(/import\s+\{\s*getIconContent\s*\}\s+from\s+['"]@components\/icon['"];?/);
        expect(settingsOverviewSource).toContain('{{ getIconContent(\'search\') }}');
    });
    it('owns its profile header in Vue without Solid or imperative widget mounting', () => {
        expect(settingsOverviewSource).toMatch(/SettingsOverviewProfileHeader/);
        expect(settingsOverviewSource).toMatch(/createSettingsOverviewProfileController/);
        expect(settingsOverviewSource).toMatch(/createSettingsOverviewProfileActions/);
        expect(settingsOverviewSource).not.toMatch(/solid-js|PeerProfile|ButtonIcon|ButtonMenuToggle|\brender\(|profileHost|headerActionsHost/);
    });
    it('opens Contacts from the desktop person toolbar button', () => {
        expect(sidebarSource).toMatch(/addButton\('user', DESKTOP_BOTTOM_BAR_LABELS\[0\],[\s\S]*?this\.createTab\(AppContactsTab\)\.open\(\)/);
    });
    it('fills the settings viewport behind short overview content', () => {
        expect(shellSource).toMatch(/#column-left > \.sidebar-slider > \.settings-container \.sidebar-content\s*\{\s*background: var\(--ugram-shell-sidebar-background\);\s*\}/);
    });
});
