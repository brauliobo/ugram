import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const chatSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chat.scss'), 'utf8');
const bubbleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss'), 'utf8');
const baseSource = readFileSync(resolve(process.cwd(), 'src/scss/base.scss'), 'utf8');
const typographySource = readFileSync(resolve(process.cwd(), 'src/scss/components/_typography.scss'), 'utf8');
const foldersSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_foldersSidebar.scss'), 'utf8');
const rowSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_row.scss'), 'utf8');
const sectionSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_section.scss'), 'utf8');
const chatInputSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chat.scss'), 'utf8');
const stateSource = readFileSync(resolve(process.cwd(), 'src/config/state.js'), 'utf8');
describe('chat typography and forwarded-message layout', () => {
    it('defines a rem-based semantic scale for readable surfaces', () => {
        expect(typographySource).toContain('--type-size-message: var(--type-size-lg);');
        expect(typographySource).toContain('--type-size-folder-label: var(--type-size-xs);');
        expect(typographySource).toContain('--type-size-settings-label: var(--type-size-md);');
        expect(typographySource).toContain('--type-leading-message: var(--type-leading-body);');
        expect(typographySource).toContain('--messages-time-text-size: var(--type-size-message-meta);');
        expect(typographySource).not.toContain('font-size: 10px');
    });
    it('adopts the scale across navigation, messages, forwarded metadata, and composer', () => {
        expect(foldersSource).toContain('font-size: var(--type-size-folder-label);');
        expect(rowSource).toContain('font-size: var(--type-size-chat-title);');
        expect(sectionSource).toContain('font-size: var(--type-size-settings-label);');
        expect(chatInputSource).toContain('font-size: var(--type-size-composer);');
        expect(typographySource).toContain('.folders-sidebar__folder-item');
        expect(typographySource).toContain('.row-title {');
        expect(typographySource).toContain('.sidebar-left-section {');
        expect(typographySource).toContain('.bubble {');
        expect(typographySource).toContain('font-size: var(--messages-text-size);');
        expect(typographySource).toContain('font-size: var(--type-size-message-secondary);');
        expect(typographySource).toContain('.input-message-input,');
    });
    it('widens desktop bubbles to the available reading column', () => {
        expect(chatSource).toContain('--max-width: var(--message-bubble-max-width)');
        expect(chatSource).toContain('max-width: var(--message-lane-width, var(--chat-width))');
        expect(bubbleSource).toContain('max-width: string.unquote(\'min(var(--max-content-width, 100%), var(--max-width))\')');
    });
    it('keeps handheld sizing and global user preferences intact', () => {
        expect(bubbleSource).toContain('--max-width: calc(100% - var(--message-handhelds-margin)) !important');
        expect(baseSource).toContain('--messages-text-size: 16px');
        expect(stateSource).toContain('messagesTextSize: 16');
    });
    it('raises only chat message reading text and preserves document filename behavior', () => {
        expect(bubbleSource).toContain('font-size: var(--messages-text-size)');
        expect(bubbleSource).toContain('text-overflow: ellipsis');
        expect(bubbleSource).toContain('white-space: nowrap');
    });
    it('keeps forwarded metadata below the primary message hierarchy', () => {
        expect(bubbleSource).toContain('font-size: var(--messages-secondary-text-size);');
        expect(bubbleSource).toContain('line-height: var(--messages-secondary-line-height);');
        expect(bubbleSource).toContain('font-size: inherit;');
    });
});
