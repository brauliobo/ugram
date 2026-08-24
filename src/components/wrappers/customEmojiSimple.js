var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
export function wrapAdaptiveCustomEmoji(options) {
    const { docId, size, wrapOptions, as } = options;
    const container = document.createElement(as || 'div');
    container.classList.add('custom-emoji');
    if (wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.textColor) {
        container.classList.add('emoji-status-text-color');
    }
    const loadPromise = (() => __awaiter(this, void 0, void 0, function* () {
        const doc = yield rootScope.managers.appEmojiManager.getCustomEmojiDocument(docId);
        yield wrapSticker({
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
    }))();
    return { container, loadPromise };
}
