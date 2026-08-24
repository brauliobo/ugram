var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import createMiddleware from '@helpers/solid/createMiddleware';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { onMount } from 'solid-js';
export const StickerPreview = (props) => {
    const { rootScope, wrapSticker } = useHotReloadGuard();
    let container;
    onMount(() => {
        const middleware = createMiddleware().get();
        (() => __awaiter(void 0, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            const doc = (_a = props.doc) !== null && _a !== void 0 ? _a : yield rootScope.managers.appDocsManager.getDoc(props.docId);
            if (!middleware())
                return;
            wrapSticker(Object.assign({ div: container, doc, group: (_b = props.animationGroup) !== null && _b !== void 0 ? _b : 'none', width: (_c = props.width) !== null && _c !== void 0 ? _c : 40, height: (_d = props.height) !== null && _d !== void 0 ? _d : 40, play: true, loop: true, withThumb: false, middleware }, props.stickerOptions));
        }))();
    });
    return (<div ref={(el) => {
            var _a;
            container = el;
            (_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, el);
        }} class={props.class} onClick={props.onClick}/>);
};
export default StickerPreview;
