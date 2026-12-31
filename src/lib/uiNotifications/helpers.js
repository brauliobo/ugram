import {FontFamily} from '@config/font';
import {createAppURLForAccount} from '@lib/accounts/createAppURLForAccount';
import {getPlatformMultimodal, getPlatformShell} from '@/ugram/platform';

export const NOTIFICATION_OPEN_CHANNEL_NAME = 'ugram_notification_open';

export function focusTelegramWorkspace(accountNumber) {
  const multimodal = getPlatformMultimodal();
  const accountId = accountNumber !== undefined && accountNumber !== null ? String(accountNumber) : undefined;
  if(typeof multimodal?.focusWorkspace === 'function') {
    return Promise.resolve(
      accountId !== undefined ?
        multimodal.focusWorkspace('telegram', accountId) :
        multimodal.focusWorkspace('telegram')
    ).catch(() => {});
  }
  if(accountId !== undefined && typeof multimodal?.switchTelegramAccount === 'function') {
    return Promise.resolve(multimodal.switchTelegramAccount(accountNumber, {switchMode: true, focus: true})).catch(() => {});
  }
  if(typeof multimodal?.switchMode === 'function') {
    return Promise.resolve(multimodal.switchMode('telegram')).catch(() => {});
  }
}

export function hasDesktopTelegramMultimodal() {
  const multimodal = getPlatformMultimodal();
  return typeof multimodal?.focusWorkspace === 'function' ||
    typeof multimodal?.switchTelegramAccount === 'function';
}

export function broadcastNotificationOpen(payload) {
  if(typeof BroadcastChannel !== 'function') {
    return;
  }
  try {
    const channel = new BroadcastChannel(NOTIFICATION_OPEN_CHANNEL_NAME);
    channel.postMessage(payload);
    channel.close();
  } catch(_err) {}
}

export function openDifferentAccountNotification(accountNumber, target, fallbackParams) {
  if(hasDesktopTelegramMultimodal()) {
    void focusTelegramWorkspace(accountNumber);
    broadcastNotificationOpen({accountNumber, ...target});
    return;
  }
  const url = createAppURLForAccount(accountNumber, fallbackParams);
  getPlatformShell().openExternal?.(url);
}

export function drawNotificationFaviconDataUrl(count) {
  const canvas = document.createElement('canvas');
  canvas.width = 32 * window.devicePixelRatio;
  canvas.height = canvas.width;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, canvas.width / 2, 0, 2 * Math.PI, false);
  ctx.fillStyle = '#3390ec';
  ctx.fill();
  let fontSize = 24;
  let str = '' + count;
  if(count < 10) {
    fontSize = 22;
  } else if(count < 100) {
    fontSize = 20;
  } else {
    str = '99+';
    fontSize = 16;
  }
  fontSize *= window.devicePixelRatio;
  ctx.font = `700 ${fontSize}px ${FontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'white';
  ctx.fillText(str, canvas.width / 2, canvas.height * .5625);
  return canvas.toDataURL();
}
