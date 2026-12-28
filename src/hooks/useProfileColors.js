import { createMemo, createSignal } from 'solid-js';
import { usePeer } from '@helpers/solid/peers';
import useIsNightTheme from '@hooks/useIsNightTheme';
let signal;
export default function useProfileColors() {
    return signal !== null && signal !== void 0 ? signal : (signal = createSignal());
}
export function usePeerProfileAppearance(peerId) {
    const [colorOptions] = useProfileColors();
    const isNightTheme = useIsNightTheme();
    const peer = usePeer(() => peerId);
    return createMemo(() => {
        var _a;
        const _peer = peer();
        const emojiStatus = _peer === null || _peer === void 0 ? void 0 : _peer.emoji_status;
        if ((emojiStatus === null || emojiStatus === void 0 ? void 0 : emojiStatus._) === 'emojiStatusCollectible') {
            return {
                bgColors: [emojiStatus.center_color, emojiStatus.edge_color],
                backgroundEmojiId: emojiStatus.pattern_document_id,
                radial: true
            };
        }
        const profileColor = _peer === null || _peer === void 0 ? void 0 : _peer.profile_color;
        if ((profileColor === null || profileColor === void 0 ? void 0 : profileColor._) !== 'peerColor') {
            return {};
        }
        const colorOption = (_a = colorOptions()) === null || _a === void 0 ? void 0 : _a.find((colorOption) => colorOption.color_id === profileColor.color);
        const colorSet = (isNightTheme() && (colorOption === null || colorOption === void 0 ? void 0 : colorOption.dark_colors) ? colorOption.dark_colors : colorOption === null || colorOption === void 0 ? void 0 : colorOption.colors);
        return {
            bgColors: colorSet === null || colorSet === void 0 ? void 0 : colorSet.bg_colors,
            backgroundEmojiId: profileColor.background_emoji_id
        };
    });
}
