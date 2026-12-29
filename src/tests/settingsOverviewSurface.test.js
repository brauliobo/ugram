import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
const settingsOverviewSource = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/SettingsOverviewTab.vue'), 'utf8');
const settingsOverviewPopupSource = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/SettingsOverviewActionPopup.vue'), 'utf8');
const settingsOverviewActionsSource = readFileSync(resolve(process.cwd(), 'src/vue/settings/settingsOverviewActions.js'), 'utf8');
const settingsOverviewControllerSource = readFileSync(resolve(process.cwd(), 'src/vue/settings/settingsOverviewController.js'), 'utf8');
const sidebarSource = readFileSync(resolve(process.cwd(), 'src/components/sidebarLeft/index.js'), 'utf8');
const shellSource = readFileSync(resolve(process.cwd(), 'src/ugram/scss/ugram.scss'), 'utf8');
function expectPugTemplateToCompile(source, filename) {
    const parsed = parse(source, {filename});
    expect(parsed.errors).toEqual([]);
    const template = parsed.descriptor.template;
    const compiled = compileTemplate({filename, id: filename, preprocessLang: template.lang, source: template.content});
    expect(compiled.errors).toEqual([]);
}
describe('settings overview surface', () => {
    it('compiles its native Vue Pug templates', () => {
        expectPugTemplateToCompile(settingsOverviewSource, 'SettingsOverviewTab.vue');
        expectPugTemplateToCompile(settingsOverviewPopupSource, 'SettingsOverviewActionPopup.vue');
    });
    it('imports the icon renderer and StandardSearchInput used by the Pug template', () => {
        expect(settingsOverviewSource).toMatch(/import\s+\{\s*getIconContent\s*\}\s+from\s+['"]@components\/icon['"];?/);
        expect(settingsOverviewSource).toContain('{{ getIconContent(row.icon) }}');
        expect(settingsOverviewSource).toContain('StandardSearchInput(');
    });
    it('owns its profile header in Vue without Solid or imperative widget mounting', () => {
        expect(settingsOverviewSource).toMatch(/SettingsOverviewProfileHeader/);
        expect(settingsOverviewSource).toMatch(/createSettingsOverviewProfileController/);
        expect(settingsOverviewSource).toMatch(/createSettingsOverviewProfileActions/);
        expect(settingsOverviewSource).not.toMatch(/solid-js|PeerProfile|ButtonIcon|ButtonMenuToggle|\brender\(|profileHost|headerActionsHost/);
    });
    it('owns every overview action and popup in Vue without a rendered Solid dependency', () => {
        const actionGraph = [
            settingsOverviewSource,
            settingsOverviewPopupSource,
            settingsOverviewActionsSource,
            settingsOverviewControllerSource
        ].join('\n');
        expect(settingsOverviewSource).toMatch(/SettingsOverviewActionPopup/);
        expect(settingsOverviewSource).toMatch(/createSettingsOverviewActions/);
        expect(settingsOverviewPopupSource).toContain('<template lang="pug">');
        expect(actionGraph).not.toMatch(/solid-js|@components\/popups|showPickUserPopup|PopupElement|\brender\(|invokeApi/);
    });
    it('opens Contacts from the desktop person toolbar button', () => {
        expect(sidebarSource).toMatch(/addButton\(\s*'contacts',\s*'user',\s*DESKTOP_BOTTOM_BAR_LABELS\[0\],\s*\(\) => \{\s*this\.openDesktopNavigationTab\(AppContactsTab\);\s*\}\);/);
        expect(sidebarSource).toMatch(/openDesktopNavigationTab\(ctor\)\s*\{[\s\S]*?this\.closeTabsBefore\(\(\) => \{\s*this\.createTab\(ctor\)\.open\(\);\s*\}\);/);
    });
    it('fills the settings viewport behind short overview content', () => {
        expect(shellSource).toMatch(/#column-left > \.sidebar-slider > \.settings-container \.sidebar-content\s*\{\s*background: var\(--ugram-shell-sidebar-background\);\s*\}/);
    });
});
