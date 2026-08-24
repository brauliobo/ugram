import { calculateDetailChromeWidth, FOLDERS_SIDEBAR_WIDTH } from '@helpers/updateColumnWidths';
describe('detail chrome width', () => {
    test('keeps the full pane when the right sidebar floats', () => {
        expect(calculateDetailChromeWidth(820, 360, false, false, 1280)).toBe(820);
    });
    test('reserves the docked right sidebar', () => {
        expect(calculateDetailChromeWidth(1180, 360, true, false, 1920)).toBe(820);
    });
    test('uses the viewport width on handheld layouts', () => {
        expect(calculateDetailChromeWidth(320, 280, true, true, 390)).toBe(390);
    });
    test('never returns a negative pane width', () => {
        expect(calculateDetailChromeWidth(240, 360, true, false, 1280)).toBe(0);
    });
});
describe('folders sidebar geometry', () => {
    test('uses the macOS desktop rail width', () => {
        expect(FOLDERS_SIDEBAR_WIDTH).toBe(80);
    });
});
