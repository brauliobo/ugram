var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { IS_WEBM_SUPPORTED } from '@environment/videoSupport';
import { rgbIntToHex } from '@helpers/color';
import mediaSizes from '@helpers/mediaSizes';
import rootScope from '@lib/rootScope';
import { Sparkles } from '@components/sparkles';
import wrapSticker from '@components/wrappers/sticker';
const RENDER_SPARKLES = false; // performance issues
export default function wrapEmojiStatus(_a) {
    return __awaiter(this, arguments, void 0, function* ({ wrapOptions, emojiStatus, size = mediaSizes.active.emojiStatus }) {
        const { middleware, animationGroup, textColor } = wrapOptions;
        const container = document.createElement('span');
        container.classList.add('emoji-status');
        const result = yield rootScope.managers.acknowledged.appEmojiManager.getCustomEmojiDocument(emojiStatus.document_id);
        const wrap = (doc) => __awaiter(this, void 0, void 0, function* () {
            if (!middleware())
                return;
            const loadPromises = [];
            const attribute = doc.attributes.find((attr) => attr._ === 'documentAttributeCustomEmoji');
            if (attribute && attribute.pFlags.text_color) {
                container.classList.add('emoji-status-text-color');
            }
            yield wrapSticker({
                doc,
                div: container,
                width: size.width,
                height: size.height,
                loop: 2,
                play: true,
                group: animationGroup || 'EMOJI-STATUS',
                loadPromises,
                middleware,
                static: doc.mime_type === 'video/webm' && !IS_WEBM_SUPPORTED,
                textColor: textColor || 'primary-color'
                // group: 'none'
            });
            if (!middleware())
                return;
            yield Promise.all(loadPromises);
        });
        if (emojiStatus._ === 'emojiStatusCollectible' && RENDER_SPARKLES) {
            container.appendChild(Sparkles({
                mode: 'button',
                isDiv: true,
                containerSize: size
            }));
            container.style.setProperty('--sparkles-color', rgbIntToHex(emojiStatus.center_color));
        }
        if (!middleware()) {
            return container;
        }
        const p = result.result.then(wrap);
        if (result.cached) {
            yield p;
        }
        return container;
    });
}
