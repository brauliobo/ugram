import cancelEvent from '@helpers/dom/cancelEvent';
import safePlay from '@helpers/dom/safePlay';
import getImageFromStrippedThumb from '@helpers/getImageFromStrippedThumb';
import withTimeout from '@helpers/schedulers/withTimeout';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import useContentSettings from '@stores/contentSettings';
import confirmationPopup from '@components/confirmationPopup';
import DotRenderer from '@components/dotRenderer';
import Icon from '@components/icon';
import {AgeVerificationPopup} from '@components/popups/ageVerification';
import SetTransition from '@components/singleTransition';
import {toastNew} from '@components/toast';
import backend from '@backend';
import {PhotoSizeKind} from '@backend/model';

const SPOILER_READY_TIMEOUT = 2000;
const sensitiveSpoilers = new Set();

export function clearSensitiveSpoilers() {
  for(const spoiler of sensitiveSpoilers) {
    toggleMediaSpoiler({
      mediaSpoiler: spoiler,
      reveal: true,
      destroyAfter: true
    });
  }
  sensitiveSpoilers.clear();
}

export function toggleMediaSpoiler(options) {
  const {mediaSpoiler, reveal, destroyAfter} = options;
  SetTransition({
    element: mediaSpoiler,
    forwards: reveal,
    className: 'is-revealing',
    duration: 250,
    onTransitionEnd: () => {
      if(reveal && destroyAfter) {
        mediaSpoiler.remove();
        mediaSpoiler.middlewareHelper?.destroy();
      }
    }
  });
}

// * the media under the spoiler as it is shown: the largest picture of it there is - the blurred fill beside a fitted
// * photo (wrapPhoto) and a thumbnail still in place are small ones
export function getRevealSource(mediaSpoiler) {
  const parent = mediaSpoiler.parentElement;
  if(!parent) return;

  let source, sourceArea = 0;
  for(const element of parent.querySelectorAll('img, video, canvas')) {
    if(mediaSpoiler.contains(element)) continue;
    let area = 0;
    if(element instanceof HTMLImageElement && element.complete) area = element.naturalWidth * element.naturalHeight;
    else if(element instanceof HTMLVideoElement && element.readyState >= 2) area = element.videoWidth * element.videoHeight;
    else if(element instanceof HTMLCanvasElement) area = element.width * element.height;
    if(area > sourceArea) {
      source = element;
      sourceArea = area;
    }
  }

  return source;
}

function revealSpoilerWithAnimation(options) {
  const {mediaSpoiler, event} = options;
  const thumbnailCanvas = mediaSpoiler.querySelector('canvas.media-spoiler-thumbnail');
  const canvas = mediaSpoiler.querySelector('canvas.canvas-dots');
  const controls = DotRenderer.getImageSpoilerByElement(canvas);
  if(!controls || !thumbnailCanvas || !('clientX' in event)) return false;

  const {clientX, clientY} = event;
  const rect = canvas.getBoundingClientRect();
  const isInside = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
  const from = isInside ? event : {clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2};
  const result = controls.revealWithAnimation(from, thumbnailCanvas, getRevealSource(mediaSpoiler));
  if(!result) return false;

  return result.then(() => {
    mediaSpoiler?.remove?.();
    mediaSpoiler?.middlewareHelper?.destroy?.();
  });
}

export function onMediaSpoilerClick(options) {
  const {mediaSpoiler, event} = options;
  const contentSettings = useContentSettings();
  cancelEvent(event);

  if(mediaSpoiler.classList.contains('is-revealing') || mediaSpoiler.dataset.isRevealing) {
    return;
  }

  if(mediaSpoiler.dataset.isSensitive) {
    if(!contentSettings.sensitiveCanChange()) {
      toastNew({langPackKey: 'SensitiveContentUnavailable'});
      return;
    }
    if(contentSettings.needAgeVerification() && !contentSettings.ageVerified()) {
      AgeVerificationPopup.create().then((verified) => {
        if(verified) {
          clearSensitiveSpoilers();
        }
      });
      return;
    }
    confirmationPopup({
      titleLangKey: '18Plus',
      descriptionLangKey: 'SensitiveContentDesc',
      button: {
        langKey: 'SensitiveContentConfirm'
      },
      checkbox: {
        text: 'SensitiveContentRemember'
      }
    }).then((remember) => {
      if(remember) {
        backend.privacy.setContentSettings({sensitive_enabled: true});
        clearSensitiveSpoilers();
        return;
      }
      delete mediaSpoiler.dataset.isSensitive;
      onMediaSpoilerClick(options);
    });
    return;
  }

  const video = mediaSpoiler.parentElement?.querySelector('video');
  if(video && !mediaSpoiler.parentElement?.querySelector('.video-play')) {
    video.autoplay = true;
    safePlay(video);
  }

  if(revealSpoilerWithAnimation({mediaSpoiler, event})) {
    mediaSpoiler.dataset.isRevealing = 'true';
    return;
  }

  toggleMediaSpoiler({
    mediaSpoiler,
    reveal: true,
    destroyAfter: true
  });
}

function wrapMediaSpoilerWithImage(options) {
  const {middleware, image} = options;
  if(!middleware()) {
    return;
  }

  image.classList.add('media-spoiler-thumbnail');
  const container = document.createElement('div');
  container.classList.add('media-spoiler-container');
  container.middlewareHelper = middleware.create();
  const {canvas, readyResult} = DotRenderer.create({
    ...options,
    thumbnail: image,
    middleware: container.middlewareHelper.get()
  });
  container.append(image, canvas);
  return {container, readyResult};
}

export function hasSensitiveSpoiler(container) {
  return container.querySelector('.media-spoiler-container[data-is-sensitive]') != null;
}

export default async function wrapMediaSpoiler(options) {
  const {media, sensitive} = options;
  const sizes = media.sizes || media.thumbs;
  const thumb = sizes.find((size) => backend.model.media.photoSizeKind(size) === PhotoSizeKind.STRIPPED);
  if(!thumb) {
    return;
  }

  const {image, loadPromise} = getImageFromStrippedThumb(media, thumb, true);
  await loadPromise;
  const {container, readyResult} = wrapMediaSpoilerWithImage({...options, image});
  if(sensitive) {
    const div = document.createElement('div');
    div.classList.add('sensitive-content-warning');
    div.replaceChildren(Icon('eyecross_outline'), i18n('18Plus'));
    container.prepend(div);
    container.dataset.isSensitive = 'true';
    sensitiveSpoilers.add(container);
    options.middleware.onClean(() => {
      sensitiveSpoilers.delete(container);
    });
  }

  if(readyResult instanceof Promise) {
    await withTimeout(readyResult, SPOILER_READY_TIMEOUT);
  }

  return container;
}
