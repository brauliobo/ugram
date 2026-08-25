import wrapEmojiText, {EmojiTextTsx, wrapEmojiTextWithEntities} from '@lib/richTextProcessor/wrapEmojiText';

vi.mock('@lib/richTextProcessor/wrapRichText', () => ({
    default: (text) => {
        const fragment = document.createDocumentFragment();
        if(text)
            fragment.append(text);
        return fragment;
    }
}));

function render(fragment) {
    const host = document.createElement('div');
    host.append(fragment);
    return host;
}

describe('wrapEmojiText', () => {
    it('renders emoji text through the framework-neutral rich-text pipeline', () => {
        const host = render(wrapEmojiText('Hello 😀'));

        expect(host.textContent).toBe('Hello 😀');
        expect(host.childNodes.length).toBeGreaterThan(0);
    });

    it('preserves explicit entity input without Solid lifecycle ownership', () => {
        const host = render(wrapEmojiTextWithEntities({
            text: 'Saved 😀',
            entities: []
        }));
        const element = EmojiTextTsx({
            text: 'Saved 😀',
            entities: []
        });

        expect(host.textContent).toBe('Saved 😀');
        expect(element.tagName).toBe('SPAN');
        expect(element.textContent).toBe('Saved 😀');
    });
});
