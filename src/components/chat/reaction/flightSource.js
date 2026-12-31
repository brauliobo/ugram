import callbackify from '@helpers/callbackify';
import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import {getMiddleware} from '@helpers/middleware';
import liteMode from '@helpers/liteMode';
import apiManagerProxy from '@lib/apiManagerProxy';
import CustomEmojiElement from '@lib/customEmoji/element';
import noop from '@helpers/noop';
import {FLIGHT_SOURCE_SIZE, isDocCached} from '@components/chat/reaction/shared';
import backend from '@backend';

const REACTION_SOURCE_FILL = 0.9;
const REACTION_SOURCE_ALPHA_THRESHOLD = 8;

function getMediaDimensions(media) {
  if(media instanceof HTMLVideoElement) {
    return {width: media.videoWidth, height: media.videoHeight};
  }
  if(media instanceof HTMLImageElement) {
    return {width: media.naturalWidth, height: media.naturalHeight};
  }
  return {width: media.width, height: media.height};
}

function getReactionStickerDoc(reaction, managers) {
  if(reaction._ === 'reactionEmoji') {
    return callbackify(apiManagerProxy.getReaction(reaction.emoticon), (availableReaction) => {
      if(!availableReaction) {
        return;
      }
      const candidates = [
        availableReaction.center_icon,
        availableReaction.static_icon,
        availableReaction.select_animation,
        availableReaction.appear_animation
      ].filter(Boolean);
      const cached = candidates.find(isDocCached);
      return cached || candidates[0];
    });
  } else if(reaction._ === 'reactionCustomEmoji') {
    return backend.stickers.getCustomEmojiDocument(reaction.document_id);
  }
}

function normalizeReactionSource(canvas) {
  const {width, height} = canvas;
  const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1;
  for(let y = 0; y < height; ++y) {
    for(let x = 0; x < width; ++x) {
      if(data[(y * width + x) * 4 + 3] < REACTION_SOURCE_ALPHA_THRESHOLD) {
        continue;
      }
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if(right < left || bottom < top) {
    throw new Error('rendered media has no visible pixels');
  }
  const inkWidth = right - left + 1;
  const inkHeight = bottom - top + 1;
  const size = Math.min(Math.max(width, height), Math.ceil(Math.max(inkWidth, inkHeight) / REACTION_SOURCE_FILL));
  const normalized = document.createElement('canvas');
  normalized.width = normalized.height = size;
  normalized.getContext('2d').drawImage(
    canvas,
    left,
    top,
    inkWidth,
    inkHeight,
    Math.round((size - inkWidth) / 2),
    Math.round((size - inkHeight) / 2),
    inkWidth,
    inkHeight
  );
  return normalized;
}

export function mediaToCanvas(media) {
  const {width, height} = getMediaDimensions(media);
  if(!width || !height) {
    throw new Error('rendered media has no size');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(media, 0, 0);
  return normalizeReactionSource(canvas);
}

// * snapshot the clicked element's CURRENT pixels synchronously - an INSTANT
// * flight source so the generic copies fly from frame 0 even before the clean
// * first-frame render is ready
function captureClickedSnapshot(container) {
  if(!container) {
    return;
  }
  try {
    let snapshot;
    const media = container instanceof HTMLImageElement || container instanceof HTMLCanvasElement || container instanceof HTMLVideoElement ?
      container :
      Array.from(container.querySelectorAll('canvas, img.media-sticker, video.media-sticker, img.emoji')).find((media) => !media.closest('.hide'));
    if(media) {
      const {width, height} = getMediaDimensions(media);
      if(!width || !height) {
        return;
      }
      snapshot = document.createElement('canvas');
      snapshot.width = width;
      snapshot.height = height;
      snapshot.getContext('2d').drawImage(media, 0, 0);
    } else {
      // * a custom emoji is painted on the shared renderer canvas - copy its region
      const customEmoji = container instanceof CustomEmojiElement ?
        container :
        container.querySelector('custom-emoji-element');
      const rendererCanvas = customEmoji?.renderer?.canvas;
      if(!rendererCanvas) {
        return;
      }
      const canvasRect = rendererCanvas.getBoundingClientRect();
      const rect = customEmoji.getBoundingClientRect();
      if(!rect.width || !rect.height || !canvasRect.width || !canvasRect.height) {
        return;
      }
      const scaleX = rendererCanvas.width / canvasRect.width;
      const scaleY = rendererCanvas.height / canvasRect.height;
      snapshot = document.createElement('canvas');
      snapshot.width = Math.max(1, Math.round(rect.width * scaleX));
      snapshot.height = Math.max(1, Math.round(rect.height * scaleY));
      snapshot.getContext('2d').drawImage(
        rendererCanvas,
        (rect.left - canvasRect.left) * scaleX,
        (rect.top - canvasRect.top) * scaleY,
        snapshot.width,
        snapshot.height,
        0,
        0,
        snapshot.width,
        snapshot.height
      );
    }
    return normalizeReactionSource(snapshot);
  } catch(err) {
    void err;
    return;
  }
}

function renderReactionFirstFrame(reaction, managers) {
  const middlewareHelper = getMiddleware();
  return Promise.resolve(getReactionStickerDoc(reaction, managers)).then((doc) => {
    if(!doc) {
      throw new Error('no sticker document for the reaction');
    }
    const div = document.createElement('div');
    return wrapSticker({
      div,
      doc,
      width: FLIGHT_SOURCE_SIZE,
      height: FLIGHT_SOURCE_SIZE,
      play: false,
      loop: false,
      withThumb: false,
      needFadeIn: false,
      group: 'none',
      managers,
      middleware: middlewareHelper.get(),
      noOffscreen: true
    }).then(({render}) => render).then((result) => new Promise((resolve, reject) => {
      const snapshot = (source) => {
        try {
          const canvas = mediaToCanvas(source);
          resolve(canvas);
        } catch(err) {
          reject(err);
        }
      };
      if(result instanceof LottiePlayer) {
        let settled = false;
        const cleanup = () => {
          result.removeEventListener('firstFrame', onFirstFrame);
          result.removeEventListener('error', onError);
          result.removeEventListener('destroy', onDestroy);
        };
        const onFirstFrame = () => {
          if(settled) {
            return;
          }
          settled = true;
          cleanup();
          snapshot(result.canvas[0]);
        };
        const onError = (error) => {
          if(settled) {
            return;
          }
          settled = true;
          cleanup();
          reject(error);
        };
        const onDestroy = () => onError(result.error || new Error('reaction first-frame player destroyed'));
        if(result.hasFailed) {
          onError(result.error);
        } else if(result.hasRenderedFirstFrame) {
          onFirstFrame();
        } else {
          result.addEventListener('firstFrame', onFirstFrame);
          result.addEventListener('error', onError);
          result.addEventListener('destroy', onDestroy);
          result.loadPromise.catch(onError);
        }
      } else {
        snapshot((Array.isArray(result) ? result[0] : result) || div.querySelector('img, canvas'));
      }
    }));
  }).finally(() => middlewareHelper.destroy());
}

let stashedFlightSource;

export function stashFlightSource(reaction, container, managers) {
  if(!liteMode.isAvailable('effects_reactions') ||
    !reaction ||
    reaction._ === 'reactionEmpty' ||
    reaction._ === 'reactionPaid') {
    return;
  }
  const snapshot = captureClickedSnapshot(container);
  const firstFrame = renderReactionFirstFrame(reaction, managers);
  firstFrame.catch(noop);
  stashedFlightSource = {reaction, snapshot, firstFrame, time: Date.now()};
}

// * peeked, not consumed: both the activation flight and the reaction element
// * placeholder use it; the TTL is what retires it
export function peekStashedFlightSource(reaction) {
  const stashed = stashedFlightSource;
  if(!stashed) {
    return;
  }
  if((Date.now() - stashed.time) > 5e3) {
    stashedFlightSource = undefined;
    return;
  }
  const [a, b] = [stashed.reaction, reaction];
  const same = a._ === b._ && ((a._ === 'reactionEmoji' && a.emoticon === b.emoticon) ||
    (a._ === 'reactionCustomEmoji' && '' + a.document_id === '' + b.document_id));
  if(!same) {
    return;
  }
  return {snapshot: stashed.snapshot, firstFrame: stashed.firstFrame};
}
