import {readFileSync} from 'node:fs';

function readSource(relativePath) {
    return readFileSync(`${process.cwd()}/src/${relativePath}`, 'utf8');
}

describe('route/runtime Vapor bridge', () => {
    it('keeps scaffolded routes on the centralized Vapor region contract', () => {
        const source = readSource('components/vueTabs/scaffoldVueTab.js');

        expect(source).not.toContain('import {mountVue,');
        expect(source).not.toMatch(/\bmountVue\(/);
        expect(source).toContain('import {mountVueRegion, VueRegionMode} from \'@/vue\';');
        expect(source).toContain('vapor = true');
        expect(source).toContain('mode: vapor ? VueRegionMode.PURE_VAPOR : VueRegionMode.VAPOR_WITH_VDOM');
    });

    it('keeps folder rendering on a dedicated pure-Vapor region', () => {
        const source = readSource('components/sidebarLeft/foldersSidebarContent/index.js');

        expect(source).not.toMatch(/\bmountVue\(/);
        expect(source).toContain('mountVueRegion');
        expect(source).toContain('mode: VueRegionMode.PURE_VAPOR');
    });

    it('routes contacts and creation flows through pure Vapor SFCs', () => {
        const routes = readSource('components/solidJsTabs/tabs.js');

        for(const name of ['AppContactsTab', 'AppNewGroupTab', 'AppNewChannelTab']) {
            const start = routes.indexOf(`export const ${name}`);
            const end = routes.indexOf('});', start);
            expect(start, name).toBeGreaterThanOrEqual(0);
            expect(routes.slice(start, end)).toContain('vapor: true');
        }

        for(const path of [
            'components/sidebarLeft/tabs/contacts.vue',
            'components/vueTabs/NewGroupTab.vue',
            'components/vueTabs/NewChannelTab.vue',
            'components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue',
            'components/sidebarLeft/foldersSidebarContent/FolderItem.vue',
            'components/sidebarLeft/foldersSidebarContent/FolderTitle.vue',
            'components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue'
        ]) {
            expect(readSource(path), path).toMatch(/^<script setup vapor>/);
        }
    });

    it('keeps sidebar state subscriptions framework-neutral', () => {
        const source = readSource('components/sidebarLeft/index.js');
        const helper = readSource('helpers/solid/foldersSidebar.js');

        expect(source).not.toMatch(/from ['"]solid-js['"]/);
        expect(source).not.toMatch(/\bcreateRoot\b|\bcreateEffect\b/);
        expect(source).toContain('from \'@stores/foldersSidebar\'');
        expect(source).toContain('from \'@stores/appSettings\'');
        expect(source).toContain('subscribeAccessor');
        expect(helper).not.toContain('solid-js');
        expect(helper).toContain('from \'@stores/foldersSidebar\'');
    });

    it('uses a neutral tab registry for route-to-route lookups', () => {
        const tabs = readSource('components/solidJsTabs/tabs.js');
        const index = readSource('components/solidJsTabs/index.js');

        expect(tabs).toContain('from \'@components/solidJsTabs/tabRegistry\'');
        expect(tabs).not.toContain('from \'@components/solidJsTabs/superTabProvider\'');
        expect(index).toContain('from \'@components/solidJsTabs/tabRegistry\'');
        expect(readSource('components/solidJsTabs/tabRegistry.js')).toContain('export const tabRegistry = {};');
    });

    it('centralizes remaining sidebar and popup mounts behind the region bridge', () => {
        for(const path of [
            'components/vueTabs/autoDeleteMessagesCustomTimePopup.js',
            'components/sidebarLeft/lockButton.js',
            'components/sidebarLeft/chatAutomationConnectionReview.js'
        ]) {
            const source = readSource(path);
            expect(source, path).not.toMatch(/\bmountVue\(/);
            expect(source, path).toContain('mountVueRegion');
            expect(source, path).toContain('mode: VueRegionMode.VAPOR_WITH_VDOM');
        }

        const e2eHarness = readSource('components/sidebarLeft/tabs/contactsBlockedUsersE2eHarness.js');
        expect(e2eHarness).not.toMatch(/\bmountVue\(/);
        expect(e2eHarness).toContain('mode: VueRegionMode.PURE_VAPOR');

        const reorderHarness = readSource('components/folderReorderE2eHarness.js');
        expect(reorderHarness).not.toMatch(/\bmountVue\(/);
        expect(reorderHarness).toContain('mode: VueRegionMode.PURE_VAPOR');
        expect(reorderHarness).toContain('mode: VueRegionMode.VAPOR_WITH_VDOM');
    });
});
