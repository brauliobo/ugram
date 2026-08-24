var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { EmoticonsDropdown } from '@components/emoticonsDropdown';
import StickersTab from '@components/emoticonsDropdown/tabs/stickers';
import rootScope from '@lib/rootScope';
import findUpTag from '@helpers/dom/findUpTag';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { createEffect, createRoot, createSignal, onCleanup } from 'solid-js';
import { getOverlayRoot } from '@helpers/appWindow';
import styles from '@components/emojiDropdownButton.module.scss';
const createStickersDropdown = (_a) => {
    var { pivot, onStickerClick, onEmoticonsDropdown } = _a, rest = __rest(_a, ["pivot", "onStickerClick", "onEmoticonsDropdown"]);
    return createRoot((dispose) => {
        const stickersTab = new StickersTab(rootScope.managers);
        const emoticonsDropdown = new EmoticonsDropdown(Object.assign({ tabsToRender: [stickersTab], customParentElement: getOverlayRoot, getOpenPosition: () => {
                const rect = pivot.getBoundingClientRect();
                const cloned = cloneDOMRect(rect);
                cloned.top = rect.bottom + 8;
                return cloned;
            } }, rest));
        // Override the default media click handler from StickersTab so callers
        // receive the picked sticker instead of it being sent through chatInput.
        emoticonsDropdown.onMediaClick = (e) => __awaiter(void 0, void 0, void 0, function* () {
            const target = findUpTag(e.target, 'DIV');
            if (!target)
                return false;
            const docId = target.dataset.docId;
            if (!docId)
                return false;
            onStickerClick({ docId, target });
            emoticonsDropdown.toggle(false);
            return true;
        });
        emoticonsDropdown.getElement().classList.add(styles.EmoticonsDropdown);
        emoticonsDropdown.setTextColor('primary-text-color');
        onEmoticonsDropdown === null || onEmoticonsDropdown === void 0 ? void 0 : onEmoticonsDropdown(emoticonsDropdown);
        // Open immediately when the dropdown is created.
        emoticonsDropdown.toggle(true);
        onCleanup(() => {
            emoticonsDropdown === null || emoticonsDropdown === void 0 ? void 0 : emoticonsDropdown.hideAndDestroy();
        });
        return { emoticonsDropdown, dispose };
    });
};
/**
 * Returns a setter that opens a stickers dropdown anchored to the supplied pivot element.
 * Pass `null` (or any falsy value) to close the dropdown. The dropdown is automatically
 * disposed when the owning reactive scope is cleaned up or when the pivot changes.
 */
export const useStickersDropdown = (_a) => {
    var { onStickerClick } = _a, rest = __rest(_a, ["onStickerClick"]);
    const [pivot, setPivot] = createSignal(null);
    createEffect(() => {
        const pivotEl = pivot();
        if (!pivotEl)
            return;
        const { emoticonsDropdown, dispose } = createStickersDropdown(Object.assign({ pivot: pivotEl, onStickerClick }, rest));
        subscribeOn(emoticonsDropdown)('close', () => {
            setPivot(null);
        });
        onCleanup(dispose);
    });
    return setPivot;
};
export default createStickersDropdown;
