import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const registryPath = resolve(process.cwd(), 'src/components/solidJsTabs/tabs.js');
const registry = readFileSync(registryPath, 'utf8');
describe('Vue tab registry migration', () => {
    it('routes the remaining legacy tab families through Vue/Pug SFCs', () => {
        expect(registry).not.toContain('scaffoldSolidJSTab');
        [
            'ChatFoldersTab.vue',
            'EditFolderTab.vue',
            'MyStoriesTab.vue',
            'ArchivedTab.vue',
            'TwoFactorVerificationTab.vue',
            'PrivateSearchTab.vue',
            'AddMembersTab.vue'
        ].forEach((screen) => {
            expect(registry).toContain(screen);
        });
    });
    it('removes the obsolete top-level Solid wrapper files', () => {
        [
            'src/components/sidebarLeft/tabs/chatFolders.jsx',
            'src/components/sidebarLeft/tabs/editFolder.jsx',
            'src/components/sidebarLeft/tabs/myStories.jsx',
            'src/components/sidebarLeft/tabs/archivedTab.jsx',
            'src/components/sidebarLeft/tabs/2fa/index.jsx',
            'src/components/sidebarRight/tabs/search.jsx',
            'src/components/sidebarRight/tabs/editChat.jsx'
        ].forEach((file) => {
            expect(existsSync(resolve(process.cwd(), file)), file).toBe(false);
        });
    });
});
