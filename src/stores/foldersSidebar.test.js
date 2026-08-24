import { shouldShowFoldersSidebar } from '@stores/foldersSidebar';
describe('folders sidebar presentation', () => {
    test('forces the vertical rail for Swift desktop', () => {
        expect(shouldShowFoldersSidebar(false, true, false, false)).toBe(true);
    });
    test('does not force the rail on mobile', () => {
        expect(shouldShowFoldersSidebar(false, true, true, true)).toBe(false);
    });
    test('keeps the stored preference as the source outside Swift desktop', () => {
        expect(shouldShowFoldersSidebar(false, false, false, false)).toBe(false);
        expect(shouldShowFoldersSidebar(true, false, false, false)).toBe(true);
    });
});
