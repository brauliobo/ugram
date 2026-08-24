var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import wrapSticker from '@components/wrappers/sticker';
import noop from '@helpers/noop';
import createMiddleware from '@helpers/solid/createMiddleware';
import { useIsCleaned } from '@hooks/useIsCleaned';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import { createEffect, createResource, createSignal, untrack } from 'solid-js';
function useStickerRenderer(options) {
    const { container } = options;
    const [playerToColor, setPlayerToColor] = createSignal();
    createEffect(() => {
        var _a;
        (_a = playerToColor()) === null || _a === void 0 ? void 0 : _a.setColor(options.color(), true);
    });
    createEffect(() => {
        var _a;
        const size = options.size();
        const color = untrack(options.color);
        const middleware = createMiddleware().get();
        const isCleaned = useIsCleaned();
        container.replaceChildren();
        setPlayerToColor();
        const animate = !((_a = options.dontAnimate) === null || _a === void 0 ? void 0 : _a.call(options));
        (() => __awaiter(this, void 0, void 0, function* () {
            var _a;
            try {
                const promise = yield wrapSticker({
                    doc: options.doc,
                    div: container,
                    group: 'none',
                    width: size,
                    height: size,
                    play: animate,
                    loop: animate,
                    withThumb: false,
                    middleware,
                    textColor: color
                });
                const attribute = options.doc.attributes.find((attribute) => attribute._ === 'documentAttributeCustomEmoji');
                if (attribute === null || attribute === void 0 ? void 0 : attribute.pFlags.text_color) {
                    const renderResult = yield promise.render.catch(noop);
                    if (isCleaned())
                        return;
                    if (renderResult instanceof LottiePlayer)
                        setPlayerToColor(renderResult);
                }
            }
            catch (_b) {
                if (isCleaned())
                    return;
                (_a = options.onFail) === null || _a === void 0 ? void 0 : _a.call(options);
            }
        }))();
    });
}
export default function EmojiDocumentIcon(props) {
    const container = (<div class={props.class}/>);
    const [doc] = createResource(() => props.docId, (docId) => props.managers.appEmojiManager.getCustomEmojiDocument(docId));
    createEffect(() => {
        var _a;
        if (doc.loading)
            return;
        const loadedDoc = doc.error ? undefined : doc();
        if (!loadedDoc) {
            (_a = props.onFail) === null || _a === void 0 ? void 0 : _a.call(props);
            return;
        }
        useStickerRenderer({
            container,
            doc: loadedDoc,
            color: () => props.color,
            size: () => props.size,
            dontAnimate: () => props.dontAnimate,
            onFail: () => { var _a; return (_a = props.onFail) === null || _a === void 0 ? void 0 : _a.call(props); }
        });
    });
    return container;
}
