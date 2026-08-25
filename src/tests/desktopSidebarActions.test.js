import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');
const foldersSource = read('src/components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue');
const foldersMountSource = read('src/components/sidebarLeft/foldersSidebarContent/index.js');
const sidebarSource = read('src/components/sidebarLeft/index.js');
describe('desktop sidebar action consolidation', () => {
    it('does not mount a duplicate tools menu above the folder rail', () => {
        expect(foldersSource).not.toContain('folders-sidebar__menu-button.is-first');
        expect(foldersSource).not.toContain('menuButton');
        expect(foldersMountSource).not.toContain('createToolsMenu(refs.menuButton');
    });
    it('keeps the existing tools menu reachable from the desktop bottom bar', () => {
        expect(sidebarSource).toContain('ButtonIcon(\'more\', { noRipple: true })');
        expect(sidebarSource).toContain('moreButton.dataset.testid = \'desktop-sidebar-more\'');
        expect(sidebarSource).toContain('this.createToolsMenu(moreButton, { top: 8, bottom: 8 }, \'top-right\')');
        expect(sidebarSource).toContain('moreButton.append(this.totalNotificationsCount)');
    });
    it('retains the four primary desktop destinations beside the menu affordance', () => {
        expect(sidebarSource).toMatch(/addButton\('contacts', 'user', DESKTOP_BOTTOM_BAR_LABELS\[0\],[\s\S]*?addButton\('calls', 'phone', DESKTOP_BOTTOM_BAR_LABELS\[1\],[\s\S]*?addButton\('chats', 'message', DESKTOP_BOTTOM_BAR_LABELS\[2\],[\s\S]*?addButton\('settings', 'settings', DESKTOP_BOTTOM_BAR_LABELS\[3\]/);
        expect(sidebarSource).toContain("button.dataset.navigationId = id");
        expect(sidebarSource).toContain("button.setAttribute('aria-current', 'page')");
    });
    it('moves header-menu ownership across the shared desktop breakpoint', () => {
        expect(sidebarSource).toContain("this.toolsBtn.classList.toggle('sidebar-tools-button', !desktop)");
        expect(sidebarSource).toContain('this.updateDesktopNavigationPresentation();');
    });
});
