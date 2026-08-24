import { getIconForFilter } from '@components/sidebarLeft/foldersSidebarContent/utils';
function makeFilter(pFlags) {
    return { id: 7, pFlags };
}
describe('folder icon mapping', () => {
    test('uses the real folder glyph for generic and mixed folders', () => {
        expect(getIconForFilter(makeFilter({}))).toBe('folder');
        expect(getIconForFilter(makeFilter({ contacts: true, groups: true }))).toBe('folder');
    });
});
