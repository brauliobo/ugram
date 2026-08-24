import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const chatSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chat.scss'), 'utf8');
const bubbleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss'), 'utf8');
const baseSource = readFileSync(resolve(process.cwd(), 'src/scss/base.scss'), 'utf8');
const stateSource = readFileSync(resolve(process.cwd(), 'src/config/state.js'), 'utf8');
describe('chat typography and forwarded-message layout', () => {
    it('widens desktop bubbles to the available reading column', () => {
        expect(chatSource).toContain('--max-width: 42rem');
        expect(chatSource).not.toContain('--max-width: 30rem');
        expect(bubbleSource).toContain('max-width: string.unquote(\'min(var(--max-content-width, 100%), var(--max-width))\')');
    });
    it('keeps handheld sizing and global user preferences intact', () => {
        expect(bubbleSource).toContain('--max-width: calc(100% - var(--message-handhelds-margin)) !important');
        expect(baseSource).toContain('--messages-text-size: 16px');
        expect(stateSource).toContain('messagesTextSize: 16');
    });
    it('raises only chat message reading text and preserves document filename behavior', () => {
        expect(bubbleSource).toContain('font-size: calc(var(--messages-text-size) + 1px)');
        expect(bubbleSource).toContain('text-overflow: ellipsis');
        expect(bubbleSource).toContain('white-space: nowrap');
    });
    it('keeps forwarded metadata below the primary message hierarchy', () => {
        expect(bubbleSource).toContain('font-size: var(--messages-secondary-text-size);');
        expect(bubbleSource).toContain('line-height: var(--messages-secondary-line-height);');
        expect(bubbleSource).toContain('font-size: inherit;');
    });
    it('lets desktop media use the shared message width while handheld bubbles remain capped', () => {
        expect(bubbleSource).toContain('--max-content-width: string.unquote(\'min(420px, var(--max-width))\');');
        expect(bubbleSource).toContain('width: 100%;');
        expect(bubbleSource).toContain('max-width: calc(100% - var(--message-handhelds-margin)) !important');
    });
    it('keeps forwarded headers, nested media, captions, and documents inside the widened content box', () => {
        expect(bubbleSource).toContain('&.forwarded {');
        expect(bubbleSource).toContain('.bubble-content-wrapper,');
        expect(bubbleSource).toContain('.bubble-content,');
        expect(bubbleSource).toContain('.message,');
        expect(bubbleSource).toContain('.attachment,');
        expect(bubbleSource).toContain('.document-wrapper {');
        expect(bubbleSource).toContain('.forwarded-header {');
        expect(bubbleSource).toContain('max-width: 100%;');
        expect(bubbleSource).not.toContain('context.isStandaloneMedia || true');
    });
});
