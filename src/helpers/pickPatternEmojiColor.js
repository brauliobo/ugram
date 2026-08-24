import { rgbIntToHex } from '@helpers/color';
// * pure: pick the tint for the peer-color background-emoji pattern (replies/quotes/web pages)
export default function pickPatternEmojiColor(color, isNight, peerGradientColors) {
    if ((color === null || color === void 0 ? void 0 : color._) === 'peerColorCollectible') {
        const val = isNight && color.dark_accent_color ? color.dark_accent_color : color.accent_color;
        return rgbIntToHex(val);
    }
    return peerGradientColors[0];
}
