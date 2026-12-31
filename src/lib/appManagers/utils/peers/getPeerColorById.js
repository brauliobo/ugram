import {hexaToHsla} from '@helpers/color';

export const DEFAULT_DIALOG_COLORS_FG = Object.freeze([
  ['#CC5049'],
  ['#D67722'],
  ['#955CDB'],
  ['#40A920'],
  ['#309EBA'],
  ['#368AD1'],
  ['#C7508B']
]);

export const DialogColorsFg = DEFAULT_DIALOG_COLORS_FG.slice();
const DialogColors = ['red', 'orange', 'violet', 'green', 'cyan', 'blue', 'pink'];

export function getPeerColorIndexById(peerId) {
  return Math.abs(+peerId) % 7;
}

export function getPeerAvatarColorByPeer(peer) {
  let idx = getPeerColorIndexByPeer(peer);
  if(idx === -1) {
    return;
  }
  let color = DialogColors[idx];
  if(!color) {
    const fgColor = DialogColorsFg[idx];
    if(!fgColor) {
      return DialogColors[getPeerColorIndexById(peer.id)];
    }
    const hsla = hexaToHsla(fgColor[0]);
    const hue = hsla.h;
    if(hue >= 345 || hue < 29) idx = 0; // red
    else if(hue < 67) idx = 1; // orange
    else if(hue < 140) idx = 3; // green
    else if(hue < 199) idx = 4; // cyan
    else if(hue < 234) idx = 5; // blue
    else if(hue < 301) idx = 2; // violet
    else idx = 6; // pink
    color = DialogColors[idx];
  }
  return color;
}

export function getPeerColorIndexByPeer(peer) {
  if(!peer) return -1;
  return peer.color?.color ?? getPeerColorIndexById(peer.id);
}

export function getPeerColorsByPeer(peer) {
  const colorIndex = getPeerColorIndexByPeer(peer);
  return DialogColorsFg[colorIndex] ?? [];
}
