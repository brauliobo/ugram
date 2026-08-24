import { getHexColorFromTelegramColor, hexToRgb, hexaToHsla } from '@helpers/color';
import themeController from '@helpers/themeController';
const DialogColorsFg = [['#CC5049'], ['#D67722'], ['#955CDB'], ['#40A920'], ['#309EBA'], ['#368AD1'], ['#C7508B']], DialogColors = ['red', 'orange', 'violet', 'green', 'cyan', 'blue', 'pink'];
const _DialogColorsFg = DialogColorsFg;
export function getPeerColorIndexById(peerId) {
    return Math.abs(+peerId) % 7;
}
export function getPeerAvatarColorByPeer(peer) {
    let idx = getPeerColorIndexByPeer(peer);
    if (idx === -1) {
        return;
    }
    let color = DialogColors[idx];
    if (!color) {
        const fgColor = DialogColorsFg[idx];
        if (!fgColor) {
            return DialogColors[getPeerColorIndexById(peer.id)];
        }
        const hsla = hexaToHsla(fgColor[0]);
        const hue = hsla.h;
        if (hue >= 345 || hue < 29)
            idx = 0; // red
        else if (hue < 67)
            idx = 1; // orange
        else if (hue < 140)
            idx = 3; // green
        else if (hue < 199)
            idx = 4; // cyan
        else if (hue < 234)
            idx = 5; // blue
        else if (hue < 301)
            idx = 2; // violet
        else
            idx = 6; // pink
        color = DialogColors[idx];
    }
    return color;
}
export function getPeerColorIndexByPeer(peer) {
    var _a;
    if (!peer)
        return -1;
    const peerColor = peer.color;
    return (_a = peerColor === null || peerColor === void 0 ? void 0 : peerColor.color) !== null && _a !== void 0 ? _a : getPeerColorIndexById(peer.id);
}
export function getPeerColorsByPeer(peer) {
    var _a;
    const colorIndex = getPeerColorIndexByPeer(peer);
    return (_a = DialogColorsFg[colorIndex]) !== null && _a !== void 0 ? _a : [];
}
function replaceColors(writeIn, peerColorOptions, dark) {
    for (const peerColorOption of peerColorOptions) {
        const colorSet = (dark ? peerColorOption.dark_colors : peerColorOption.colors);
        const colors = colorSet === null || colorSet === void 0 ? void 0 : colorSet.colors;
        if (!(colors === null || colors === void 0 ? void 0 : colors.length)) {
            continue;
        }
        const c = colors.map((color) => getHexColorFromTelegramColor(color));
        writeIn[peerColorOption.color_id] = c;
    }
    return writeIn;
}
export function makeColorsGradient(colors, partSize) {
    const length = colors.length;
    partSize || (partSize = 5);
    if (length !== 3) {
        colors = colors.slice().reverse();
    }
    const str = colors.map((color, idx, arr) => {
        // const startPercents = +(idx * 100 / arr.length).toFixed(2);
        // const endPercents = +((idx + 1) * 100 / arr.length).toFixed(2);
        const startValue = idx * partSize + 'px';
        const endValue = (idx + 1) * partSize + 'px';
        return [
            `${color} ${startValue}`,
            `${color} ${endValue}`
        ].join(', ');
    }).join(', ');
    return `repeating-linear-gradient(-45deg, ${str})`;
}
export function setPeerColors(peerColorOptions, user) {
    let newColors = replaceColors(_DialogColorsFg.slice(), peerColorOptions);
    if (themeController.isNight()) {
        newColors = replaceColors(newColors, peerColorOptions, true);
    }
    DialogColorsFg.splice(0, DialogColorsFg.length, ...newColors);
    newColors.forEach((colors, index) => {
        const peerProperty = `--peer-${index}`;
        const borderBackgroundProperty = `${peerProperty}-border-background`;
        const colorRgbProperty = `${peerProperty}-color-rgb`;
        document.documentElement.style.setProperty(colorRgbProperty, hexToRgb(colors[0]).join(','));
        if (colors.length > 1) {
            const gradient = makeColorsGradient(colors);
            document.documentElement.style.setProperty(borderBackgroundProperty, gradient);
        }
        else {
            document.documentElement.style.removeProperty(borderBackgroundProperty);
        }
    });
    // set my peer color
    const myColors = getPeerColorsByPeer(user);
    const properties = [
        ['--peer-border-background', '--primary-color', myColors.length],
        ['--message-out-peer-border-background', '--message-out-primary-color', myColors.length],
        ['--message-out-peer-1-border-background', '--message-out-primary-color', 1],
        ['--message-out-peer-2-border-background', '--message-out-primary-color', 2],
        ['--message-out-peer-3-border-background', '--message-out-primary-color', 3],
        ['--message-empty-peer-1-border-background', '--message-empty-primary-color', 1],
        ['--message-empty-peer-2-border-background', '--message-empty-primary-color', 2],
        ['--message-empty-peer-3-border-background', '--message-empty-primary-color', 3]
    ];
    properties.forEach(([peerProperty, colorProperty, length]) => {
        let borderBackground;
        if (length > 1) {
            const colors = [
                `rgba(var(${colorProperty}-rgb), .4)`,
                `rgba(var(${colorProperty}-rgb), .2)`,
                `var(${colorProperty})`
            ];
            if (length === 2) {
                colors.shift();
            }
            borderBackground = makeColorsGradient(colors);
        }
        else {
            borderBackground = `var(${colorProperty})`;
        }
        document.documentElement.style.setProperty(peerProperty, borderBackground);
    });
}
