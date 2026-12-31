import { IS_WEBM_SUPPORTED } from '@environment/videoSupport';
import { rgbIntToHex } from '@helpers/color';
import mediaSizes from '@helpers/mediaSizes';
import rootScope from '@lib/rootScope';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {customEmojiStore, getCachedCustomEmoji} from '@stores/uiQueries';
import { Sparkles } from '@components/sparkles';
import wrapSticker from '@components/wrappers/sticker';
import backend from '@backend';
import {EmojiStatusKind} from '@backend/model';
const RENDER_SPARKLES = false; // performance issues
export default async function wrapEmojiStatus({ wrapOptions, emojiStatus, size = mediaSizes.active.emojiStatus }) {
        const { middleware, animationGroup, textColor } = wrapOptions;
        const container = document.createElement('span');
        container.classList.add('emoji-status');
        const result = fromLocalThenFetch(getCachedCustomEmoji(emojiStatus.document_id), () => customEmojiStore.request(emojiStatus.document_id));
        const wrap = async(doc) => {
            if (!middleware())
                return;
            const loadPromises = [];
            if (backend.model.media.isCustomEmojiTextColor(doc)) {
                container.classList.add('emoji-status-text-color');
            }
            await wrapSticker({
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
            await Promise.all(loadPromises);
        };
        if (backend.model.peer.emojiStatusKind(emojiStatus) === EmojiStatusKind.COLLECTIBLE && RENDER_SPARKLES) {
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
            await p;
        }
        return container;
    }
