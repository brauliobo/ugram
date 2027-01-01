import backend from '@backend';
import PopupElement from '@components/popups';
import PopupPeer from '@components/popups/peer';
import {toastNew} from '@components/toast';
import getStream from '@lib/calls/helpers/getStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';

export function approveDevice(token, onLinked) {
  const popup = PopupElement.createPopup(PopupPeer, 'popup-link-device', {
    titleLangKey: 'AuthAnotherClient',
    descriptionLangKey: 'AuthAnotherClientInfo',
    buttons: [{
      langKey: 'LinkDesktopDevice',
      callback: async() => {
        try {
          const session = await backend.account.linkDevice(token);
          onLinked?.(session);
          toastNew({langPackKey: 'LinkDeviceDone'});
        } catch {
          toastNew({langPackKey: 'LinkDeviceFailed'});
        }
      }
    }]
  });
  popup.show();
}

export async function scanDevice(onLinked) {
  const popup = PopupElement.createPopup(PopupPeer, 'popup-scan-device', {
    titleLangKey: 'LinkDesktopDevice',
    descriptionLangKey: 'LinkDesktopScan',
    buttons: [{langKey: 'Cancel', isCancel: true}]
  });
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.style.width = '100%';
  popup.description.after(video);
  const active = popup.middlewareHelper.get();
  popup.show();
  try {
    const {default: decode} = await import('jsqr');
    if(!active()) return;
    const stream = await getStream({video: {...getVideoConstraints(), frameRate: {ideal: 8, max: 12}}});
    active.onDestroy(() => stream.getTracks().forEach((track) => track.stop()));
    if(!active()) return;
    video.srcObject = stream;
    await video.play();
    const canvas = document.createElement('canvas');
    const width = canvas.width = Math.min(video.videoWidth, 640);
    const height = canvas.height = Math.round(width * video.videoHeight / video.videoWidth);
    const context = canvas.getContext('2d', {willReadFrequently: true});
    const scan = () => {
      if(!active()) return;
      context.drawImage(video, 0, 0, width, height);
      const code = decode(context.getImageData(0, 0, width, height).data, width, height);
      if(!code) {
        video.requestVideoFrameCallback(scan);
        return;
      }
      popup.hide();
      const match = /^tg:\/\/login\?token=([\w-]+={0,2})$/.exec(code.data);
      if(match) approveDevice(match[1], onLinked);
      else toastNew({langPackKey: 'LinkDeviceFailed'});
    };
    if(active()) video.requestVideoFrameCallback(scan);
  } catch {
    if(!active()) return;
    popup.hide();
    toastNew({langPackKey: 'LinkDeviceCameraError'});
  }
}
