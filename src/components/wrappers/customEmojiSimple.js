import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
import backend from '@backend';
export function wrapAdaptiveCustomEmoji(options) {
    const { docId, size, wrapOptions, as } = options;
    const container = document.createElement(as || 'div');
    container.classList.add('custom-emoji');
    if (wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.textColor) {
        container.classList.add('emoji-status-text-color');
    }
    const loadPromise = (async() => {
        const doc = await backend.stickers.getCustomEmojiDocument(docId);
        await wrapSticker({
            doc,
            div: container,
            width: size,
            height: size,
            play: false,
            withThumb: false,
            group: 'none',
            static: !(wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.textColor),
            middleware: wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.middleware,
            textColor: wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.textColor,
            lazyLoadQueue: (wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.lazyLoadQueue) === false ? undefined : wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.lazyLoadQueue,
            managers: wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.managers
        }).then(res => res.render);
    })();
    return { container, loadPromise };
}
