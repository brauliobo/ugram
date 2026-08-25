import {ObjectURLScope, pinObjectURL} from '@helpers/objectUrl';
import {snapToViewport} from '@components/mediaEditor/utils';

function waitFor(element, event, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      element.removeEventListener(event, onReady);
      element.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
    };
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Unable to render video timeline'));
    };
    const onAbort = () => {
      cleanup();
      reject(signal.reason || new DOMException('Aborted', 'AbortError'));
    };
    element.addEventListener(event, onReady, {once: true});
    element.addEventListener('error', onError, {once: true});
    signal.addEventListener('abort', onAbort, {once: true});
  });
}

export async function renderMediaEditorTimeline({canvas, signal, source}) {
  if(signal.aborted) return;
  const scope = new ObjectURLScope();
  const video = document.createElement('video');
  let unpin = () => {};
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    if(source instanceof Blob) video.src = scope.create(source);
    else {
      unpin = pinObjectURL(source);
      video.src = source;
    }
    await waitFor(video, 'loadedmetadata', signal);
    const context = canvas.getContext('2d');
    const ratio = video.videoWidth / Math.max(1, video.videoHeight);
    const [, frameHeight] = snapToViewport(ratio, canvas.height, canvas.height);
    const frameWidth = Math.max(1, Math.round(frameHeight * ratio));
    const frames = Math.max(1, Math.ceil(canvas.width / frameWidth));
    for(let index = 0; index < frames && !signal.aborted; index++) {
      const seeked = waitFor(video, 'seeked', signal);
      video.currentTime = video.duration * index / Math.max(1, frames - 1);
      await seeked;
      context.drawImage(video, index * frameWidth, 0, frameWidth + 1, canvas.height);
    }
  } catch(error) {
    if(!signal.aborted) throw error;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    unpin();
    scope.dispose();
  }
}
