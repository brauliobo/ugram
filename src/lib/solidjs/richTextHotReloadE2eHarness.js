import wrapEmojiText, {EmojiTextTsx} from '@lib/richTextProcessor/wrapEmojiText';
import {useHotReloadGuard, withHotReloadGuard} from '@lib/solidjs/hotReloadGuard';

function readGuardState() {
    const outer = {name: 'outer'};
    const inner = {name: 'inner'};
    let observed;
    const nested = withHotReloadGuard(outer, () => {
        observed = useHotReloadGuard().name;
        return withHotReloadGuard(inner, () => useHotReloadGuard().name);
    });
    let cleaned = false;
    try {
        useHotReloadGuard();
    }
    catch(error) {
        cleaned = /outside/.test(error.message);
    }
    return {observed, nested, cleaned};
}

export function mountRichTextHotReloadE2E() {
    window.__richTextHotReloadE2E?.destroy();
    const host = document.createElement('div');
    host.className = 'rich-text-hot-reload-e2e-host';
    host.dataset.testid = 'rich-text-hot-reload-e2e';
    const richText = document.createElement('div');
    richText.dataset.testid = 'rich-text-hot-reload-content';
    const adapter = EmojiTextTsx({text: 'Hello 😀'});
    adapter.dataset.testid = 'rich-text-hot-reload-adapter';
    host.append(richText, adapter);
    document.body.append(host);

    const render = (text) => {
        richText.replaceChildren(wrapEmojiText(text));
        adapter.replaceChildren(wrapEmojiText(text));
    };
    const getState = () => ({
        text: richText.textContent,
        adapterText: adapter.textContent,
        emojiCount: richText.querySelectorAll('.emoji').length,
        adapterEmojiCount: adapter.querySelectorAll('.emoji').length,
        guard: readGuardState()
    });
    const destroy = () => {
        host.remove();
        delete window.__richTextHotReloadE2E;
    };
    const state = {getState, render, destroy};
    window.__richTextHotReloadE2E = state;
    render('Hello 😀');
    return state;
}
