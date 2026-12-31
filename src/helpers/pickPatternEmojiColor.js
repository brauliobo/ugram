import { rgbIntToHex } from '@helpers/color';
import backend from '@backend';
// * pure: pick the tint for the peer-color background-emoji pattern (replies/quotes/web pages)
export default function pickPatternEmojiColor(color, isNight, peerGradientColors) {
    if (backend.model.peer.isColorCollectible(color)) {
        const val = isNight && color.dark_accent_color ? color.dark_accent_color : color.accent_color;
        return rgbIntToHex(val);
    }
    return peerGradientColors[0];
}
