import { getRgbColorFromTelegramColor, rgbIntToHex } from '@helpers/color';
import themeController from '@helpers/themeController';
import {makeColorsGradient} from '@helpers/dom/setPeerColors';
import backend from '@backend';
export function setPeerColorToElement({ peerId, element, messageHighlighting, colorAsOut, color }) {
    const colorProperty = '--peer-color-rgb';
    const borderBackgroundProperty = '--peer-border-background';
    // if(!peerId) {
    //   element.style.removeProperty(colorProperty);
    //   element.style.removeProperty(borderBackgroundProperty);
    //   return;
    // }
    const peer = backend.peers.peek(peerId);
    if(!color && backend.model.peer.isUser(peer))
        color = backend.model.peer.profileColor(peer);
    let peerColorRgbValue, peerBorderBackgroundValue;
    if (messageHighlighting || colorAsOut) {
        const colors = backend.model.peer.colors(peer);
        const length = colors.length;
        const property = messageHighlighting ? 'message-empty' : 'message-out';
        peerColorRgbValue = `var(--${property}-primary-color-rgb)`;
        peerBorderBackgroundValue = `var(--${property}-peer-${Math.max(1, length)}-border-background)`;
    }
    else if(backend.model.peer.isColorCollectible(color)) {
        const details = backend.model.peer.colorDetails(color);
        let colors = details.colors;
        let accentColor = details.accentColor;
        if (themeController.isNight()) {
            if (details.darkAccentColor)
                accentColor = details.darkAccentColor;
            if (details.darkColors)
                colors = details.darkColors;
        }
        peerColorRgbValue = getRgbColorFromTelegramColor(accentColor).join(', ');
        peerBorderBackgroundValue = makeColorsGradient(colors.map(it => rgbIntToHex(it)));
    }
    else {
        const colorIndex = (color ? backend.model.peer.colorDetails(color)?.colorId : undefined) ?? backend.model.peer.colorIndex(peer);
        if (colorIndex === -1) {
            element.style.removeProperty(colorProperty);
            element.style.removeProperty(borderBackgroundProperty);
            return;
        }
        peerColorRgbValue = `var(--peer-${colorIndex}-color-rgb)`;
        peerBorderBackgroundValue = `var(--peer-${colorIndex}-border-background)`;
    }
    element.style.setProperty(colorProperty, peerColorRgbValue);
    element.style.setProperty(borderBackgroundProperty, peerBorderBackgroundValue);
}
