import { getRgbColorFromTelegramColor, rgbIntToHex } from '@helpers/color';
import themeController from '@helpers/themeController';
import {getPeerColorsByPeer, getPeerColorIndexByPeer} from '@appManagers/utils/peers/getPeerColorById';
import {makeColorsGradient} from '@helpers/dom/setPeerColors';
import backend from '@backend';
export function setPeerColorToElement({ peerId, element, messageHighlighting, colorAsOut, color }) {
    var _a;
    const colorProperty = '--peer-color-rgb';
    const borderBackgroundProperty = '--peer-border-background';
    // if(!peerId) {
    //   element.style.removeProperty(colorProperty);
    //   element.style.removeProperty(borderBackgroundProperty);
    //   return;
    // }
    const peer = backend.peers.peekPeer(peerId);
    if (!color && (peer === null || peer === void 0 ? void 0 : peer._) === 'user')
        color = peer.color;
    let peerColorRgbValue, peerBorderBackgroundValue;
    if (messageHighlighting || colorAsOut) {
        const colors = getPeerColorsByPeer(peer);
        const length = colors.length;
        const property = messageHighlighting ? 'message-empty' : 'message-out';
        peerColorRgbValue = `var(--${property}-primary-color-rgb)`;
        peerBorderBackgroundValue = `var(--${property}-peer-${Math.max(1, length)}-border-background)`;
    }
    else if ((color === null || color === void 0 ? void 0 : color._) === 'peerColorCollectible') {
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
        const colorIndex = (_a = color === null || color === void 0 ? void 0 : color.color) !== null && _a !== void 0 ? _a : getPeerColorIndexByPeer(peer);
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
