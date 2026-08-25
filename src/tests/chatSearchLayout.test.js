import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const chatTopbarStyles = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chatTopbar.scss'), 'utf8');
const chatTopbarVue = readFileSync(resolve(process.cwd(), 'src/vue/chat/ChatTopbarShell.vue'), 'utf8');
describe('Swift desktop chat search layout', () => {
    it('keeps the title row and places the existing search container below it', () => {
        const desktopRule = chatTopbarStyles.slice(chatTopbarStyles.lastIndexOf('@include respond-to(not-handhelds)'));
        expect(desktopRule).toContain('html.is-ugram-ux-swift');
        expect(desktopRule).toContain('.chat:has(.topbar-search-container)');
        expect(desktopRule).toContain('> .chat-info-container');
        expect(desktopRule).toContain('inset-block-start: var(--ugram-shell-toolbar-height)');
        expect(desktopRule).toContain('inset-block-end: auto');
        expect(desktopRule).toContain('opacity: 1 !important');
    });

    it('leaves Vue topbar width ownership to the layout stylesheet', () => {
        expect(chatTopbarVue).not.toContain('style="width: var(--chat-width)');
        expect(chatTopbarVue).not.toContain('style="width: var(--detail-chrome-width');
    });

    it('scopes the placement change to non-handheld layouts', () => {
        const desktopRuleStart = chatTopbarStyles.lastIndexOf('@include respond-to(not-handhelds)');
        const swiftDesktopRule = chatTopbarStyles.slice(desktopRuleStart);
        expect(desktopRuleStart).toBeGreaterThan(-1);
        expect(swiftDesktopRule.indexOf('html.is-ugram-ux-swift')).toBeGreaterThan(0);
        expect(swiftDesktopRule.indexOf('.topbar:has(.topbar-search-container)')).toBeGreaterThan(0);
    });
});
