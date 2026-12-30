import {ObjectURLScope} from '@helpers/objectUrl';
import {createThumbnailCanvas, drawImageCoverToDataUrl} from '@helpers/documentThumbnails/canvasUtils';

const VIDEO_TIMEOUT_MS = 5000;

function isMostlyBlackFrame(videoEl) {
  try {
    const sample = createThumbnailCanvas(16, 16);
    if(!sample) {
      return false;
    }
    const ctx = sample.getContext('2d');
    if(!ctx) {
      return false;
    }
    ctx.drawImage(videoEl, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    const pixels = data.length / 4;
    for(let i = 0; i < data.length; i += 4) {
      sum += (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    }
    return (sum / pixels) < 12;
  } catch(_err) {
    return false;
  }
}

export function extractVideoThumbnailDataUrl(source, size = 108) {
  if(!source || typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const scope = new ObjectURLScope();
    let settled = false;
    let video = null;
    let timer = null;
    let seekAttempted = false;

    const finish = (dataUrl) => {
      if(settled) {
        return;
      }
      settled = true;
      if(timer) {
        clearTimeout(timer);
      }
      if(video) {
        video.onloadeddata = null;
        video.onseeked = null;
        video.onerror = null;
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch(_err) {}
      }
      scope.dispose();
      resolve(dataUrl || null);
    };

    const captureCurrentFrame = () => {
      if(!video || !video.videoWidth || !video.videoHeight) {
        return null;
      }
      return drawImageCoverToDataUrl(
        video,
        video.videoWidth,
        video.videoHeight,
        size,
        {align: 'center', fillBg: '#000000'}
      );
    };

    try {
      const url = source instanceof Blob ? scope.create(source) : String(source);
      video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.crossOrigin = 'anonymous';
      timer = setTimeout(() => finish(null), VIDEO_TIMEOUT_MS);
      video.onerror = () => finish(null);

      video.onseeked = () => {
        finish(captureCurrentFrame());
      };

      video.onloadeddata = () => {
        if(!seekAttempted && Number.isFinite(video.duration) && video.duration > 0.6 && isMostlyBlackFrame(video)) {
          seekAttempted = true;
          try {
            video.currentTime = Math.min(1, video.duration * 0.15);
            return;
          } catch(_err) {
            // Fall through to immediate capture
          }
        }
        finish(captureCurrentFrame());
      };

      video.src = url;
    } catch(_err) {
      finish(null);
    }
  });
}
