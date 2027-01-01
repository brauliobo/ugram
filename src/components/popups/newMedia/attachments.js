import {getOverlayRoot} from '@helpers/appWindow';
import {toastNew} from '@components/toast';
import {createPosterFromMedia, createPosterFromVideo} from '@helpers/createPoster';
import {i18n} from '@lib/langPack';
import calcImageInBox from '@helpers/calcImageInBox';
import getGifDuration from '@helpers/getGifDuration';
import gifToVideo, {canConvertGifToVideo} from '@helpers/gifToVideo';
import movToVideo from '@helpers/movToVideo';
import getFileMimeType from '@helpers/files/getFileMimeType';
import deferredPromise from '@helpers/cancellablePromise';
import toHHMMSS from '@helpers/string/toHHMMSS';
import createVideo from '@helpers/dom/createVideo';
import {makeMediaSize} from '@helpers/mediaSize';
import onMediaLoad from '@helpers/onMediaLoad';
import readAudioTags from '@helpers/files/readAudioTags';
import wrapDocument from '@components/wrappers/document';
import wrapVideo from '@components/wrappers/video';
import wrapMediaSpoiler, {toggleMediaSpoiler} from '@components/wrappers/mediaSpoiler';
import scaleMediaElement from '@helpers/canvas/scaleMediaElement';
import {doubleRaf} from '@helpers/schedulers';
import {getPreviewBytesFromURL} from '@helpers/bytes/getPreviewURLFromBytes';
import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import Button from '@components/buttonTsx';
import AUDIO_MIME_TYPES_SUPPORTED from '@environment/audioMimeTypeSupport';
import handleVideoLeak from '@helpers/dom/handleVideoLeak';
import pause from '@helpers/schedulers/pause';
import Icon from '@components/icon';
import {IS_MOBILE} from '@environment/userAgent';
import MarkupTooltip from '@components/chat/markupTooltip';
import backend from '@backend';
import {MAX_EDITABLE_VIDEO_SIZE, supportsVideoEncoding} from '@components/mediaEditor/support';
import {
  MAX_WIDTH,
  PHOTO_COMPRESSED_QUALITY,
  PHOTO_HEAVY_BYTES
} from '@components/popups/newMedia/constants';
import {animateValue} from '@helpers/animateValue';
import {lerp} from '@helpers/lerp';
import {THUMB_TYPE_FULL} from '@backend/constants';

export async function applyMediaSpoilerItem(popup, item, noAnimation) {
  const spoilerToggle = item.itemDiv.querySelector('.spoiler-toggle');
  if(spoilerToggle) {
    spoilerToggle.dataset.disabled = 'true';
  }
  const middleware = item.middlewareHelper.get();
  const {width: widthStr, height: heightStr} = item.itemDiv.style;
  let width;
  let height;
  if(item.itemDiv.classList.contains('album-item')) {
    const {width: containerWidthStr, height: containerHeightStr} = item.itemDiv.parentElement.style;
    const containerWidth = parseInt(containerWidthStr);
    const containerHeight = parseInt(containerHeightStr);
    width = +widthStr.slice(0, -1) / 100 * containerWidth;
    height = +heightStr.slice(0, -1) / 100 * containerHeight;
  } else {
    width = parseInt(widthStr);
    height = parseInt(heightStr);
  }
  const {url} = await scaleMediaElement({
    media: item.itemDiv.firstElementChild,
    boxSize: makeMediaSize(40, 40),
    mediaSize: makeMediaSize(width, height),
    toDataURL: true,
    quality: 0.2
  });
  const strippedBytes = getPreviewBytesFromURL(url);
  item.strippedBytes = strippedBytes;
  const photo = backend.model.media.createStrippedPhoto(strippedBytes);
  const mediaSpoiler = await wrapMediaSpoiler({
    middleware,
    width,
    height,
    animationGroup: popup.animationGroup,
    media: photo
  });
  if(!middleware()) {
    return;
  }
  if(!noAnimation) {
    mediaSpoiler.classList.add('is-revealing');
  }
  item.mediaSpoiler = mediaSpoiler;
  item.itemDiv.append(mediaSpoiler);
  await doubleRaf();
  if(!middleware()) {
    return;
  }
  toggleMediaSpoiler({
    mediaSpoiler,
    reveal: false
  });
  if(spoilerToggle) {
    spoilerToggle.dataset.toggled = 'true';
    delete spoilerToggle.dataset.disabled;
  }
}

export function removeMediaSpoilerItem(item) {
  const spoilerToggle = item.itemDiv.querySelector('.spoiler-toggle');
  if(spoilerToggle) {
    spoilerToggle.dataset.disabled = 'true';
  }
  toggleMediaSpoiler({
    mediaSpoiler: item.mediaSpoiler,
    reveal: true,
    destroyAfter: true
  });
  if(spoilerToggle) {
    delete spoilerToggle.dataset.toggled;
    delete spoilerToggle.dataset.disabled;
  }
  item.mediaSpoiler = undefined;
}

export function getMediaConversion(popup, file) {
  let conversion = popup.fileConversions.get(file);
  if(!conversion) {
    let progressValue = 0;
    const progress = [() => progressValue, (value) => {
      progressValue = value;
    }];
    const infoDeferred = deferredPromise();
    const convertedPromise = getFileMimeType(file) === 'image/gif' ?
      popup.openAnimationDeferred.then(() => gifToVideo(file, progress[1])) :
      movToVideo(file, progress[1], (info) => infoDeferred.resolve(info), popup.openAnimationDeferred);
    const promise = convertedPromise.then((converted) => {
      popup.convertedFiles.set(file, {
        file: popup.wrapMediaEditorBlobInFile(file, converted.blob, true),
        width: converted.width,
        height: converted.height,
        duration: Math.ceil(converted.duration)
      });
    }, (err) => {
      console.error('media conversion error', err);
      popup.failedConversions.add(file);
      if(!popup.destroyed) {
        toastNew({langPackKey: 'Error.AnError'});
        if(popup.willAttach.stars && popup.hasUnpayableMedia()) {
          popup.setPaidMedia(undefined);
        }
      }
    }).finally(() => {
      popup.fileConversions.delete(file);
      infoDeferred.resolve(undefined);
      if(!popup.destroyed) {
        popup.updateConfirmLock();
        pause(0).then(() => popup.attachFiles());
      }
    });
    popup.fileConversions.set(file, conversion = {promise, progress, info: infoDeferred});
    popup.updateConfirmLock();
  }
  return conversion;
}

export async function convertGifMedia(popup, params) {
  const {itemDiv} = params;
  const file = params.file;
  const img = new Image();
  itemDiv.append(img);
  const url = params.objectURL = params.objectURLs.create(file);
  await renderImageFromUrlPromise(img, url);
  params.width = img.naturalWidth;
  params.height = img.naturalHeight;
  const conversion = popup.getMediaConversion(file);
  popup.mountItemProgress(itemDiv, conversion.progress, conversion.promise);
}

export async function convertMovMedia(popup, params) {
  const {itemDiv} = params;
  const file = params.file;
  const conversion = popup.getMediaConversion(file);
  const video = createVideo({middleware: params.middlewareHelper.get()});
  video.src = params.objectURL = params.objectURLs.create(file);
  video.autoplay = true;
  video.controls = false;
  video.muted = true;
  video.addEventListener('timeupdate', () => {
    video.pause();
  }, {once: true});
  itemDiv.append(video);
  const info = await conversion.info;
  params.width = info?.width || 320;
  params.height = info?.height || 240;
  popup.mountItemProgress(itemDiv, conversion.progress, conversion.promise);
}

function attachMediaHoverActions(popup, params, file, isVideo) {
  const {itemDiv} = params;
  const showActions = async() => {
    if(popup.activeActionsMenuItemDiv === itemDiv || popup.destroyed) {
      return;
    }
    const bcr = itemDiv.getBoundingClientRect();
    if(!popup.canShowActionsForBcr(bcr)) {
      return;
    }
    popup.hideActiveActionsMenu();
    popup.activeActionsMenuItemDiv = itemDiv;
    const actions = document.createElement('div');
    popup.activeActionsMenu = actions;
    actions.classList.add('popup-item-media-action-menu');
    const itemCls = 'popup-item-media-action';
    const canEditVideo = (await supportsVideoEncoding()) && file.size <= MAX_EDITABLE_VIDEO_SIZE;
    let equalizeIcon;
    if(!popup.willAttach.stars && getFileMimeType(file) !== 'image/gif' && (!isVideo || canEditVideo)) {
      import('@components/mediaEditor');
      equalizeIcon = Icon('equalizer', itemCls);
      equalizeIcon.addEventListener('click', async() => {
        popup.hideActiveActionsMenu();
        MarkupTooltip.getInstance().hide();
        popup.btnConfirmOnEnter.disabled = true;
        const source = itemDiv.querySelector('video') || itemDiv.querySelector('img');
        if(!source) {
          return;
        }
        const {openMediaEditorFromMedia} = await import('@components/mediaEditor');
        popup.isMediaEditorOpen = true;
        const mediaSrc = params.objectURLs.create(file);
        openMediaEditorFromMedia({
          source,
          rect: itemDiv.getBoundingClientRect(),
          animatedCanvasSize: [params.width, params.height],
          mediaType: isVideo ? 'video' : 'image',
          mediaSrc,
          getMediaBlob: async() => file,
          imageType: 'image/jpeg',
          imageQuality: file.size > PHOTO_HEAVY_BYTES ? PHOTO_COMPRESSED_QUALITY : undefined,
          onEditFinish: (result) => {
            params.editResult = result;
            popup.attachFiles();
          },
          editingMediaState: params.editResult?.editingMediaState,
          onClose: (hasGif) => {
            params.objectURLs.release(mediaSrc);
            popup.isMediaEditorOpen = false;
            if(!hasGif) {
              popup.updateConfirmLock();
            }
          },
          canImageResultInGIF: !popup.isEditingMediaFromAlbum() && canEditVideo
        });
      });
    }
    let spoilerToggle;
    if(!popup.willAttach.stars) {
      spoilerToggle = document.createElement('span');
      spoilerToggle.classList.add(itemCls, 'spoiler-toggle');
      if(params.mediaSpoiler) {
        spoilerToggle.dataset.toggled = 'true';
      }
      spoilerToggle.append(Icon('mediaspoiler', 'spoiler-on'), Icon('mediaspoileroff', 'spoiler-off'));
      spoilerToggle.addEventListener('click', () => {
        if(spoilerToggle.dataset.disabled) {
          return;
        }
        spoilerToggle.dataset.toggled = spoilerToggle.dataset.toggled === 'true' ? 'false' : 'true';
        !params.mediaSpoiler ? popup.applyMediaSpoiler(params) : popup.removeMediaSpoiler(params);
      });
    }
    const deleteIcon = Icon('delete', itemCls);
    deleteIcon.addEventListener('click', () => popup.removeFile(params));
    const resultPromise = params?.editResult?.getResult();
    let cancelBtn;
    if(resultPromise instanceof Promise) {
      actions.classList.add('popup-item-media-action-menu-cancel');
      cancelBtn = document.createElement('div');
      cancelBtn.append(i18n('Cancel'));
      cancelBtn.classList.add('popup-item-media-action-menu-cancel-btn');
      cancelBtn.addEventListener('click', () => {
        params?.editResult?.cancel?.();
      });
    }
    actions.append(...[cancelBtn, equalizeIcon, spoilerToggle, deleteIcon].filter(Boolean));
    actions.style.left = bcr.left + bcr.width / 2 + 'px';
    actions.style.top = bcr.bottom + 'px';
    getOverlayRoot().append(actions);
    await doubleRaf();
    actions.style.opacity = '1';
    const listener = (e) => {
      if(e.target?.closest?.('.popup-item-media-action-menu') ||
        e.target === itemDiv ||
        itemDiv.contains(e.target)) {
        return;
      }
      popup.hideActiveActionsMenu();
    };
    popup.actionsMenuListenerSetter.add(document)('pointermove', listener);
    popup.actionsMenuListenerSetter.add(document)('keydown', () => {
      popup.hideActiveActionsMenu();
    }, {capture: true});
    if(IS_MOBILE) {
      popup.actionsMenuListenerSetter.add(document)('pointerdown', listener);
    }
  };
  params.activateActions = () => {
    itemDiv.addEventListener('pointermove', showActions);
    itemDiv.addEventListener('pointerup', showActions);
    if(itemDiv.matches(':hover')) showActions();
  };
}

export async function attachMediaItem(popup, params) {
  const {itemDiv} = params;
  itemDiv.classList.add('popup-item-media');
  let file = params.file;
  if(getFileMimeType(file) === 'image/gif' && file.size <= MAX_EDITABLE_VIDEO_SIZE && !popup.failedConversions.has(file)) {
    const converted = popup.convertedFiles.get(file);
    if(converted) {
      file = converted.file;
      params.width = converted.width;
      params.height = converted.height;
      params.duration = converted.duration;
      params.isAnimated = true;
    } else if(await canConvertGifToVideo()) {
      return popup.convertGifMedia(params);
    }
  } else if(popup.canConvertMov(file)) {
    const converted = popup.convertedFiles.get(file);
    if(converted) {
      file = converted.file;
      params.width = converted.width;
      params.height = converted.height;
      params.duration = converted.duration;
    } else {
      return popup.convertMovMedia(params);
    }
  }

  const isVideo = getFileMimeType(file).startsWith('video/');
  const editResult = params.editResult;
  let promise;

  function addVideoTime() {
    if(params.isAnimated || !params.duration) {
      return;
    }
    const videoTime = document.createElement('span');
    videoTime.classList.add('video-time');
    videoTime.textContent = toHHMMSS(params.duration, false);
    itemDiv.append(videoTime);
  }

  function addGifLabel() {
    if(!params.isAnimated) {
      return;
    }
    const gifLabel = i18n('AttachGif');
    gifLabel.classList.add('video-time');
    itemDiv.append(gifLabel);
  }

  if(editResult) {
    const putEditedImage = async(blob, saveObjectURL = false) => {
      const url = params.objectURLs.create(blob);
      if(saveObjectURL) {
        params.objectURL = url;
      }
      const img = new Image();
      await renderImageFromUrlPromise(img, url);
      img.className = 'popup-item-media-extend-full';
      itemDiv.append(img);
      params.width = editResult.width;
      params.height = editResult.height;
    };

    const putEditedVideo = async(result) => {
      const video = createVideo({middleware: params.middlewareHelper.get()});
      const url = params.objectURLs.create(result.blob);
      video.src = params.objectURL = url;
      video.autoplay = true;
      video.controls = false;
      video.muted = true;
      video.loop = true;
      video.className = 'popup-item-media-extend-full';
      itemDiv.append(video);
      await onMediaLoad(video);
      params.width = editResult.width;
      params.height = editResult.height;
      params.duration = video.duration;
      params.isAnimated = backend.model.media.canVideoBeAnimated({
        noSound: !result.hasSound,
        size: result.blob.size,
        isEditingMediaFromAlbum: popup.isEditingMediaFromAlbum()
      });
      const thumb = result.thumb || (await createPosterFromVideo(video));
      params.thumb = Object.assign({
        url: params.objectURLs.create(thumb.blob),
        isCover: !params.isAnimated && !!result.thumb
      }, thumb);
    };

    const result = editResult.getResult();
    if(!(result instanceof Promise)) {
      if(editResult.isVideo) {
        await putEditedImage(editResult.preview);
        await putEditedVideo(result);
        addGifLabel();
        addVideoTime();
      } else {
        await putEditedImage(result.blob, true);
      }
    } else {
      await putEditedImage(editResult.preview);
      popup.mountItemProgress(itemDiv, editResult.creationProgress, result);
      popup.updateConfirmLock();
      result.then(() => {
        if(!popup.destroyed) {
          pause(0).then(() => !popup.destroyed && popup.attachFiles());
        }
      }).catch(async() => {
        params.editResult = undefined;
        if(!popup.destroyed) {
          pause(0).then(() => !popup.destroyed && popup.attachFiles());
        }
        popup.hideActiveActionsMenu();
      }).finally(() => {
        popup.updateConfirmLock();
        popup.hideActiveActionsMenu();
      });
    }
  } else if(isVideo) {
    const video = createVideo({middleware: params.middlewareHelper.get()});
    video.src = params.objectURL = params.objectURLs.create(file);
    video.autoplay = true;
    video.controls = false;
    video.muted = true;
    video.addEventListener('timeupdate', () => {
      video.pause();
    }, {once: true});
    itemDiv.append(video);
    let error;
    try {
      const loadPromise = onMediaLoad(video);
      await handleVideoLeak(video, loadPromise);
    } catch(err) {
      error = err;
    }
    params.width = video.videoWidth;
    params.height = video.videoHeight;
    params.duration = Math.floor(video.duration);
    if(error) {
      throw error;
    }
    const audioDecodedByteCount = video.webkitAudioDecodedByteCount;
    if(audioDecodedByteCount !== undefined && !params.isAnimated) {
      params.isAnimated = backend.model.media.canVideoBeAnimated({
        noSound: !audioDecodedByteCount,
        size: file.size,
        isEditingMediaFromAlbum: popup.isEditingMediaFromAlbum()
      });
    }
    const thumb = await createPosterFromVideo(video);
    params.thumb = Object.assign({url: params.objectURLs.create(thumb.blob)}, thumb);
    addGifLabel();
    addVideoTime();
  } else {
    const img = new Image();
    itemDiv.append(img);
    const url = params.objectURL = params.objectURLs.create(file);
    await renderImageFromUrlPromise(img, url);
    const mimeType = getFileMimeType(params.file);
    const scaled = await popup.scaleImageForTelegram(img, mimeType, file.size, params.objectURLs, true);
    if(scaled) {
      params.objectURL = scaled.url;
      params.scaledBlob = scaled.blob;
    }
    params.width = img.naturalWidth;
    params.height = img.naturalHeight;
    if(getFileMimeType(file) === 'image/gif') {
      params.isAnimated = true;
      promise = Promise.all([
        getGifDuration(img).then((duration) => {
          params.duration = Math.ceil(duration);
        }),
        createPosterFromMedia(img).then((thumb) => {
          params.thumb = Object.assign({url: params.objectURLs.create(thumb.blob)}, thumb);
        })
      ]).then(() => {});
    }
  }

  attachMediaHoverActions(popup, params, file, isVideo);
  return promise;
}

export async function attachDocumentItem(popup, params) {
  const {itemDiv} = params;
  itemDiv.classList.add('popup-item-document');
  const editResult = await params.editResult?.getResult();
  const file = editResult ?
    popup.wrapMediaEditorBlobInFile(params.file, editResult.blob, params.editResult?.isVideo) :
    params.file;
  const isPhoto = getFileMimeType(file).startsWith('image/');
  const isAudio = AUDIO_MIME_TYPES_SUPPORTED.has(getFileMimeType(file));
  if(isPhoto || isAudio || file.size < 20e6) {
    params.objectURL || (params.objectURL = params.objectURLs.create(file));
  }
  const attributes = [];
  let img;
  let coverUrl;
  if(isPhoto && params.objectURL) {
    img = new Image();
    await renderImageFromUrlPromise(img, params.objectURL);
    const scaled = await popup.scaleImageForTelegram(img, file.type, file.size, params.objectURLs);
    if(scaled) {
      params.objectURL = scaled.url;
    }
  }
  if(isAudio && params.objectURL) {
    const tagsPromise = readAudioTags(file);
    let duration;
    try {
      const audio = new Audio();
      audio.src = params.objectURL;
      audio.muted = true;
      audio.autoplay = true;
      await onMediaLoad(audio);
      duration = params.duration = audio.duration;
    } catch(err) {
      console.error('audio loading error', err);
    }
    const {title, performer, cover} = await tagsPromise;
    params.audioTitle = title;
    params.audioPerformer = performer;
    if(cover) {
      params.thumb = cover;
      coverUrl = params.objectURLs.create(cover.blob);
    }
  }
  let cacheContext;
  if(params.objectURL) {
    cacheContext = {
      url: params.objectURL,
      downloaded: file.size,
      type: THUMB_TYPE_FULL
    };
  }
  const docDiv = await wrapDocument({
    message: backend.model.media.createPreviewDocumentMessage({
      file,
      isAudio,
      isPhoto,
      duration: params.duration,
      title: params.audioTitle,
      performer: params.audioPerformer
    }),
    middleware: params.middlewareHelper.get(),
    cacheContext,
    cover: coverUrl
  });
  if(isPhoto) {
    params.width = img.naturalWidth;
    params.height = img.naturalHeight;
  }
  itemDiv.append(docDiv);
  Button.Icon({
    icon: 'delete',
    class: 'popup-item-document-delete',
    noRipple: true,
    onClick: (e) => {
      e.stopPropagation();
      popup.removeFile(params);
    },
    ref: (ref) => itemDiv.append(ref)
  });
}

export async function attachGifDocumentItem(popup, params) {
  const itemDiv = params.itemDiv;
  itemDiv.classList.add('popup-item-media');
  const doc = params.file;
  params.width = doc.w;
  params.height = doc.h;
  params.duration = doc.duration;
  params.isAnimated = true;
  const size = calcImageInBox(doc.w, doc.h, MAX_WIDTH, 320);
  itemDiv.style.width = size.width + 'px';
  itemDiv.style.height = size.height + 'px';
  const loadPromises = [];
  await wrapVideo({
    doc,
    container: itemDiv,
    boxWidth: size.width,
    boxHeight: size.height,
    lazyLoadQueue: null,
    noInfo: true,
    group: popup.animationGroup,
    middleware: params.middlewareHelper.get(),
    withoutPreloader: true,
    loadPromises
  });
  await Promise.all(loadPromises);
  const gifLabel = i18n('AttachGif');
  gifLabel.classList.add('video-time');
  itemDiv.append(gifLabel);
  return params;
}

export async function runAfterRenderAnimations(popup) {
  const details = popup.willAttach.sendFileDetails.slice();
  const previewAnimations = [];
  details.forEach((params) => {
    const editResult = params.editResult;
    if(editResult?.animatedPreview) {
      const deferred = deferredPromise();
      previewAnimations.push(deferred);
      const img = editResult.animatedPreview;
      const bcr = img.getBoundingClientRect();
      const left = bcr.left + bcr.width / 2;
      const top = bcr.top + bcr.height / 2;
      const width = bcr.width;
      const height = bcr.height;
      const targetBcr = params.itemDiv.getBoundingClientRect();
      const leftDiff = (targetBcr.left + targetBcr.width / 2) - left;
      const topDiff = (targetBcr.top + targetBcr.height / 2) - top;
      animateValue(0, 1, 200, (progress) => {
        img.style.transform = `translate(calc(${progress * leftDiff}px - 50%), calc(${progress * topDiff}px - 50%))`;
        img.style.width = lerp(width, targetBcr.width, progress) + 'px';
        img.style.height = lerp(height, targetBcr.height, progress) + 'px';
      }, {
        onEnd: () => {
          img.remove();
          editResult.animatedPreview = undefined;
          deferred.resolve();
        }
      });
    }
  });
  await Promise.all([popup.openAnimationDeferred, ...previewAnimations]);
  for(const detail of details) {
    if(detail.itemDiv.isConnected) detail.activateActions?.();
  }
}
