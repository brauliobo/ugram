import { rgbIntToHex } from '@helpers/color';
import backend from '@backend';
// * pure: pick the tint for the peer-color background-emoji pattern (replies/quotes/web pages)
export default function pickPatternEmojiColor(color, isNight, peerGradientColors) {
    if (backend.model.peer.isColorCollectible(color)) {
        const details = backend.model.peer.colorDetails(color);
        const val = isNight && details?.darkAccentColor ? details.darkAccentColor : details?.accentColor;
        return rgbIntToHex(val);
    }
    return peerGradientColors[0];
}
