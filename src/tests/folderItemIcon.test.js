import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const folderItemSource = readFileSync(resolve(process.cwd(), 'src/components/sidebarLeft/foldersSidebarContent/FolderItem.vue'), 'utf8');
const animatedIconSource = readFileSync(resolve(process.cwd(), 'src/components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue'), 'utf8');
describe('folder item icon rendering', () => {
    it('keeps fallback folder glyphs on the tgico font path', () => {
        expect(folderItemSource).toContain('span.folders-sidebar__folder-item-icon.tgico(v-else)');
        expect(folderItemSource).not.toContain('span.folders-sidebar__folder-item-icon(v-else)');
    });
    it('keeps custom emoji and document icons on the animated icon path', () => {
        expect(folderItemSource).toContain('FolderAnimatedIcon(');
        expect(folderItemSource).toContain(':doc-id="item?.iconDocId"');
        expect(folderItemSource).toContain(':emoji="item?.emojiIcon"');
        expect(folderItemSource).toContain('@fail="iconFailed = true"');
        expect(animatedIconSource).toContain('wrapSingleEmoji');
        expect(animatedIconSource).toContain('wrapSticker');
    });
});
