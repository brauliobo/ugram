import themeController from '@helpers/themeController';
import pickPatternEmojiColor from '@helpers/pickPatternEmojiColor';
import { getPeerColorsByPeer } from '@appManagers/utils/peers/getPeerColorById';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import wrapEmojiPattern from '@components/wrappers/emojiPattern';
import wrapSticker from '@components/wrappers/sticker';
import backend from '@backend';
export { pickPatternEmojiColor };
// * Background-emoji pattern geometry, ported 1:1 from tdesktop's FillBackgroundEmoji
// * (Telegram/SourceFiles/history/view/history_view_reply.cpp:267 — the non-quote variant,
// * shared there by replies, contacts AND web pages). tdesktop renders three cached emoji
// * frame sizes (kSize1/2/3 = 12/16/20, reply.cpp:237-239) and lays out 9 instances, each
// * anchored from the box's RIGHT edge (reply.cpp:296-310). Tuple = [distanceFromRight, top, sizeIndex, opacity].
const TDESKTOP_PATTERN_SIZES = [12, 16, 20];
const TDESKTOP_PATTERN = [
    [28, 4, 2, .32],
    [51, 15, 1, .32],
    [64, -2, 0, .28],
    [87, 11, 1, .24],
    [125, -2, 2, .16],
    [28, 31, 1, .24],
    [72, 33, 2, .2],
    [46, 52, 1, .24],
    [24, 55, 2, .18]
];
// * The canvas is pinned to the box's right edge (CSS inset-inline-end: 0), so a right-anchored
// * tdesktop x maps to a left-origin x of `width - distanceFromRight`. Width seats the leftmost
// * emoji (125); height covers the lowest (55 + 20). The quote-like box's overflow:hidden then
// * clips it to the real reply/webpage height — mirroring tdesktop's `if(y >= rect.height()) return`.
export const PEER_COLOR_PATTERN_CANVAS_WIDTH = 130;
export const PEER_COLOR_PATTERN_CANVAS_HEIGHT = 76;
export const PEER_COLOR_PATTERN_EMOJI_SIZE = 24; // source raster >= the largest draw size (20)
export const PEER_COLOR_PATTERN_POSITIONS = TDESKTOP_PATTERN.map(([xFromRight, y, sizeIndex, alpha]) => [PEER_COLOR_PATTERN_CANVAS_WIDTH - xFromRight, y, TDESKTOP_PATTERN_SIZES[sizeIndex], alpha]);
// * shared peer-color background-emoji pattern (replies, quotes, contacts, web pages)
export default function wrapPeerColorPattern(options) {
    const { peerId, container, middleware } = options;
    const peer = apiManagerProxy.getPeer(peerId);
    const color = peer === null || peer === void 0 ? void 0 : peer.color;
    const docId = color === null || color === void 0 ? void 0 : color.background_emoji_id;
    if (docId) {
        const emojiColor = pickPatternEmojiColor(color, themeController.isNight(), getPeerColorsByPeer(peer));
        wrapEmojiPattern({
            docId,
            container,
            middleware,
            color: emojiColor,
            colorAsOut: options.colorAsOut,
            useHighlightingColor: options.useHighlightingColor,
            positions: options.positions || PEER_COLOR_PATTERN_POSITIONS,
            canvasWidth: options.canvasWidth || PEER_COLOR_PATTERN_CANVAS_WIDTH,
            canvasHeight: options.canvasHeight || PEER_COLOR_PATTERN_CANVAS_HEIGHT,
            emojiSize: options.emojiSize || PEER_COLOR_PATTERN_EMOJI_SIZE
        }).then((canvas) => {
            if (middleware && !middleware())
                return;
            if (options.canvasClassName)
                canvas.classList.add(options.canvasClassName);
        });
    }
    if (options.withCollectible && (color === null || color === void 0 ? void 0 : color._) === 'peerColorCollectible') {
        const div = document.createElement('div');
        div.classList.add('reply-collectible');
        container.classList.add('has-collectible');
        container.appendChild(div);
        backend.stickers.getCustomEmojiDocument(color.gift_emoji_id).then((doc) => {
            if (middleware && !middleware())
                return;
            if (!doc)
                return;
            return wrapSticker({
                doc,
                div,
                middleware,
                width: 24,
                height: 24
            });
        });
    }
}
