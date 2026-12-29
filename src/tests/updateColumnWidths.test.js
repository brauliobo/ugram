import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {calculateDetailChromeWidth, FOLDERS_SIDEBAR_WIDTH, shouldRightColumnFloat} from '@helpers/updateColumnWidths';
import {SHELL_GEOMETRY, clampShellListWidth, getShellCssVariables, getShellScreen} from '@/ugram/ux/shellGeometry';
describe('detail chrome width', () => {
    test('keeps the full pane when the right sidebar floats', () => {
        expect(calculateDetailChromeWidth(820, 360, false, false, 1280)).toBe(820);
    });
    test('reserves the docked right sidebar', () => {
        expect(calculateDetailChromeWidth(1180, 360, true, false, 1920)).toBe(812);
    });
    test('uses the viewport width on handheld layouts', () => {
        expect(calculateDetailChromeWidth(320, 280, true, true, 390)).toBe(390);
    });
    test('never returns a negative pane width', () => {
        expect(calculateDetailChromeWidth(240, 360, true, false, 1280)).toBe(0);
    });
    test('docks the right sidebar side-by-side on 1280px desktop to reduce chat width instead of overlaying', () => {
        expect(shouldRightColumnFloat({
            availableWidth: 1280,
            foldersOffset: 80,
            isFloatingLeft: false,
            isMobile: false,
            layoutLeftWidth: 340,
            rightWidth: 340
        })).toBe(false);
        expect(shouldRightColumnFloat({
            availableWidth: 1000,
            foldersOffset: 80,
            isFloatingLeft: false,
            isMobile: false,
            layoutLeftWidth: 340,
            rightWidth: 340
        })).toBe(true);
        expect(shouldRightColumnFloat({
            availableWidth: 1280,
            isFloatingLeft: true,
            isMobile: false
        })).toBe(true);
    });
});
describe('folders sidebar geometry', () => {
    test('uses the macOS desktop rail width', () => {
        expect(FOLDERS_SIDEBAR_WIDTH).toBe(72);
    });
    test('resets the production list column offset inside the docked shell grid', () => {
        const styles = readFileSync(resolve(process.cwd(), 'src/ugram/scss/ugram.scss'), 'utf8');

        expect(styles).toMatch(/#column-left\s*\{\s*margin:\s*0;/);
    });
});
describe('central shell geometry', () => {
    test('publishes TelegramSwift proportions and rounded shell layer', () => {
        expect(SHELL_GEOMETRY).toMatchObject({
            outerInset: 8,
            paneGap: 8,
            paneRadius: 16,
            folderRailWidth: 72,
            listDefaultWidth: 340,
            listMinWidth: 260,
            listMaxWidth: 480,
            conversationMinWidth: 380,
            toolbarHeight: 50,
            searchHeight: 36,
            bottomBarHeight: 50,
            composerHeight: 50
        });
        expect(getShellCssVariables()['--ugram-ux-shell-pane-radius']).toBe('16px');
        expect(getShellCssVariables()['--ugram-ux-shell-titlebar-height']).toBe('50px');
        expect(getShellCssVariables()['--ugram-ux-shell-titlebar-height']).toBe(getShellCssVariables()['--ugram-ux-shell-toolbar-height']);
        expect(getShellCssVariables()).toMatchObject({
            '--ugram-ux-shell-control-size': '44px',
            '--ugram-ux-shell-folder-item-gap': '2px',
            '--ugram-ux-shell-folder-item-padding-block-start': '0px',
            '--ugram-ux-shell-folder-item-padding-block-end': '0px',
            '--ugram-ux-shell-folder-icon-size': '32px',
            '--ugram-ux-shell-folder-item-height': '60px',
            '--ugram-ux-shell-folder-label-size': '11px',
            '--ugram-ux-shell-folder-label-leading': '14px',
            '--ugram-ux-shell-folder-menu-icon-size': '24px'
        });
    });
    test('uses exact responsive boundaries', () => {
        expect([599, 600, 601, 680, 681].map(getShellScreen)).toEqual([
            'mobile',
            'mobile',
            'tablet',
            'tablet',
            'desktop'
        ]);
    });
    test('clamps list resizing to 260 through 480 pixels', () => {
        expect([220, 260, 420, 480, 520].map(clampShellListWidth)).toEqual([260, 260, 420, 480, 480]);
    });
});
