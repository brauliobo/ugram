import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';
const chatSource = readFileOrBundle('src/scss/partials/_chat.scss');
const bubbleSource = readFileOrBundle('src/scss/partials/_chatBubble.scss');
const baseSource = readFileOrBundle('src/scss/base.scss');
const typographySource = readFileOrBundle('src/scss/components/_typography.scss');
const tokensSource = readFileOrBundle('src/scss/components/_tokens.scss');
const foldersSource = readFileOrBundle('src/scss/partials/_foldersSidebar.scss');
const rowSource = readFileOrBundle('src/scss/partials/_row.scss');
const sectionSource = readFileOrBundle('src/scss/partials/_section.scss');
const chatInputSource = chatSource;
const stateSource = readFileOrBundle('src/config/state.js');
describe('chat typography and forwarded-message layout', () => {
    it('defines a rem-based semantic scale for readable surfaces', () => {
        expect(tokensSource).toContain('--ds-text-xs: .71875rem;');
        expect(tokensSource).toContain('--ds-text-lg: .8125rem;');
        expect(tokensSource).toContain('--ds-leading-message: 1.28125rem;');
        expect(typographySource).toContain('--type-caption-size: var(--ds-text-xs);');
        expect(typographySource).toContain('--type-message-size: var(--ds-text-lg);');
        expect(typographySource).toContain('--type-message-leading: var(--ds-leading-message);');
        expect(typographySource).toContain('--messages-text-size: var(--type-message-size);');
        expect(typographySource).toContain('--messages-time-text-size: var(--type-caption-size);');
        expect(typographySource).not.toContain('font-size: 10px');
    });
    it('adopts the scale across navigation, messages, forwarded metadata, and composer', () => {
        expect(foldersSource).toContain('font-size: var(--ugram-ux-shell-folder-label-size, var(--ds-text-xs));');
        expect(foldersSource).toContain('line-height: var(--ugram-ux-shell-folder-label-leading, var(--ds-leading-tight));');
        expect(rowSource).toContain('font-size: var(--row-title-size);');
        expect(sectionSource).toContain('font-size: var(--settings-label-size);');
        expect(chatInputSource).toContain('font-size: var(--type-composer-size);');
        expect(bubbleSource).toContain('font-size: var(--messages-text-size);');
        expect(bubbleSource).toContain('font-size: var(--messages-secondary-text-size);');
        expect(chatInputSource).toContain('.input-message-input {');
    });
    it('widens desktop bubbles to the available reading column', () => {
        expect(chatSource).toContain('--max-width: var(--message-bubble-max-width)');
        expect(chatSource).toContain('max-width: var(--message-lane-width, var(--chat-width))');
        expect(bubbleSource).toContain('max-width: string.unquote(\'min(var(--max-content-width, 100%), var(--max-width))\')');
    });
    it('keeps handheld sizing and global user preferences intact', () => {
        expect(bubbleSource).toContain('--max-width: min(calc(100% - var(--message-handhelds-margin)), var(--message-bubble-max-width)) !important');
        expect(baseSource).not.toContain('--messages-text-size:');
        expect(typographySource).toContain('--type-message-size: var(--ds-text-xl);');
        expect(stateSource).toContain('messagesTextSize: 13');
    });
    it('raises only chat message reading text and preserves document filename behavior', () => {
        expect(bubbleSource).toContain('font-size: var(--messages-text-size)');
        expect(bubbleSource).toContain('text-overflow: ellipsis');
        expect(bubbleSource).toContain('white-space: nowrap');
    });
    it('keeps forwarded metadata below the primary message hierarchy', () => {
        expect(typographySource).toContain('--messages-forwarded-text-size: var(--type-caption-size);');
        expect(typographySource).toContain('--messages-forwarded-line-height: var(--type-caption-leading);');
        expect(bubbleSource).toContain('font-size: var(--messages-forwarded-text-size);');
        expect(bubbleSource).toContain('line-height: var(--messages-forwarded-line-height);');
        expect(bubbleSource).toContain('-webkit-line-clamp: 2;');
        expect(bubbleSource).toContain('overflow-wrap: anywhere;');
        expect(bubbleSource).toContain('font-size: inherit;');
    });
});
