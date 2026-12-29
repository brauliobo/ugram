import appDownloadManager from '@lib/appDownloadManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import chooseProfileVideoSize from '@appManagers/utils/photos/chooseProfileVideoSize';
import {rgbIntToHex} from '@helpers/color';
import {pinObjectURL} from '@helpers/objectUrl';
import {getPlatformShell} from '@/ugram/platform';

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;
const WHEEL_ZOOM_STEP = 0.25;
const ROTATE_STEP = 90;

function asText(value) {
  if(value === undefined || value === null) return '';
  if(typeof value === 'string') return value;
  return value.textContent || String(value);
}

function peerName(peer) {
  return peer?.title || [peer?.first_name, peer?.last_name].filter(Boolean).join(' ').trim() || 'Profile';
}

function isUserPeerId(peerId) {
  if(typeof peerId?.isUser === 'function') return peerId.isUser();
  return Number(peerId) > 0;
}

function toUserId(peerId) {
  if(typeof peerId?.toUserId === 'function') return peerId.toUserId();
  return peerId;
}

function toChatId(peerId) {
  if(typeof peerId?.toChatId === 'function') return peerId.toChatId();
  return Math.abs(Number(peerId));
}

function isSelfPeer(peerId, myId) {
  return myId !== undefined &&
    myId !== null &&
    myId !== 0 &&
    peerId !== undefined &&
    peerId !== null &&
    String(peerId) === String(myId);
}

function isPublicPhotoId(photoId, fallbackPhotoId) {
  return Boolean(
    fallbackPhotoId !== undefined &&
    fallbackPhotoId !== null &&
    photoId !== undefined &&
    photoId !== null &&
    String(photoId) === String(fallbackPhotoId)
  );
}

function formatPhotoDate(date) {
  if(typeof date !== 'number' || !Number.isFinite(date) || date <= 0) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(date * 1000));
  } catch{
    return '';
  }
}

function buildMediaTransformStyle(zoom, rotation) {
  if(zoom === MIN_ZOOM && rotation === 0) return undefined;
  return {transform: `scale(${zoom}) rotate(${rotation}deg)`};
}

function computeAvatarPosition(avatarItems, avatarIndex, fallbackPhotoId) {
  const currentItem = avatarItems[avatarIndex];
  const currentId = currentItem?.photoId || currentItem?.photo?.id;
  if(isPublicPhotoId(currentId, fallbackPhotoId)) return '';
  if(fallbackPhotoId !== undefined && fallbackPhotoId !== null) {
    const regularItems = avatarItems.filter((item) => !isPublicPhotoId(item?.photoId || item?.photo?.id, fallbackPhotoId));
    if(regularItems.length <= 1) return '';
    const regularIndex = regularItems.indexOf(currentItem);
    return regularIndex >= 0 ? `${regularIndex + 1} of ${regularItems.length}` : '';
  }
  return avatarItems.length > 1 ? `${avatarIndex + 1} of ${avatarItems.length}` : '';
}

function extractChatPhotoTargets(messages) {
  const loaded = [];
  const seenIds = new Set();
  for(const message of messages || []) {
    const photo = message?.action?.photo;
    if(photo?._ !== 'photo' || !photo.id) continue;
    const key = String(photo.id);
    if(seenIds.has(key)) continue;
    seenIds.add(key);
    loaded.push(normalizeTarget({photo, photoId: photo.id}));
  }
  return loaded.filter(Boolean);
}

function photoSizeWeight(size) {
  if(!size) return 0;
  if(size.w && size.h) return size.w * size.h;
  if(typeof size.size === 'number') return size.size;
  if(Array.isArray(size.sizes) && size.sizes.length) return size.sizes[size.sizes.length - 1] || 0;
  return size.bytes?.length || 0;
}

function pickAvatarThumb(photo) {
  if(!photo || photo._ !== 'photo') return undefined;
  const width = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280;
  const height = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 1280;
  const chosen = choosePhotoSize(photo, width, height);
  if(chosen && chosen._ !== 'photoSizeEmpty') return chosen;
  const sizes = (photo.sizes || photo.thumbs || []).filter((size) => (
    size &&
    size._ !== 'photoSizeEmpty' &&
    (size._ === 'photoSize' || size._ === 'photoSizeProgressive' || size._ === 'photoStrippedSize')
  ));
  if(!sizes.length) return undefined;
  const fullSizes = sizes.filter((size) => size._ !== 'photoStrippedSize');
  const candidates = fullSizes.length ? fullSizes : sizes;
  return candidates.reduce((best, size) => (
    photoSizeWeight(size) > photoSizeWeight(best) ? size : best
  ), candidates[0]);
}

function pickAvatarVideoSize(photo) {
  if(!photo || photo._ !== 'photo') return undefined;
  const preferred = chooseProfileVideoSize(photo, 'full');
  if(preferred?.type === 'u') return preferred;
  const sizes = photo.video_sizes?.filter((size) => size?._ === 'videoSize');
  if(!sizes?.length) return undefined;
  return sizes.find((size) => size.type === 'p') || preferred || sizes[0];
}

function normalizeTarget(target) {
  const item = target?.item || target;
  if(!item) return;
  if(item.photo || item.photoId || item.id) {
    return {
      photo: item.photo || (item._ === 'photo' ? item : undefined),
      photoId: item.photoId || item.id,
      element: target?.element
    };
  }
}

function giftDocument(gift) {
  return gift?.sticker ||
    gift?.collectibleAttributes?.model?.document ||
    gift?.raw?.sticker;
}

function isGiftPinnedFlag(gift) {
  return Boolean(gift?.saved?.pFlags?.pinned_to_top || gift?.pFlags?.pinned_to_top);
}

function giftDetails(gift) {
  const attributes = gift?.collectibleAttributes;
  const backdrop = attributes?.backdrop;
  return {
    backdropStyle: backdrop ? {
      '--profile-gift-edge': rgbIntToHex(backdrop.edge_color),
      '--profile-gift-center': rgbIntToHex(backdrop.center_color)
    } : undefined,
    message: asText(gift?.saved?.message),
    model: asText(attributes?.model?.name),
    pattern: asText(attributes?.pattern?.name),
    backdrop: asText(backdrop?.name),
    title: asText(gift?.raw?.title) || asText(gift?.title) || 'Star Gift'
  };
}

function initialSnapshot(options, avatarTitle) {
  return {
    avatarDate: '',
    avatarLabel: options.kind === 'avatar' ? avatarTitle : '',
    avatarPosition: '',
    avatarUrl: undefined,
    avatarVideoUrl: undefined,
    canDelete: false,
    canDownload: false,
    canSetAsMain: false,
    canZoomIn: options.kind === 'avatar',
    canZoomOut: false,
    deleting: false,
    error: undefined,
    gift: undefined,
    giftDetails: undefined,
    giftDocument: undefined,
    giftUrl: undefined,
    hasNext: false,
    hasPrevious: false,
    isGiftPinned: false,
    isPublicPhoto: false,
    isZoomed: false,
    kind: options.kind,
    loading: true,
    mediaTransformStyle: undefined,
    rotation: 0,
    settingMain: false,
    title: options.kind === 'gift' ? 'Star Gift' : avatarTitle,
    zoom: MIN_ZOOM
  };
}

export function createProfileDetailViewerController(options = {}, dependencies = {}) {
  const managers = dependencies.managers || rootScope.managers;
  const downloadManager = dependencies.downloadManager || appDownloadManager;
  const getPeer = dependencies.getPeer || ((peerId) => apiManagerProxy.getPeer(peerId));
  const pinUrl = dependencies.pinObjectURL || pinObjectURL;
  const myId = dependencies.myId !== undefined ? dependencies.myId : rootScope.myId;
  const listeners = new Set();
  let disposed = false;
  let requestVersion = 0;
  let unpinAvatarVideo;
  let snapshot = initialSnapshot(options, options.kind === 'avatar' ? peerName(options.peerId !== undefined ? getPeer(options.peerId) : undefined) : 'Profile');
  let avatarItems = [];
  let avatarIndex = 0;
  let currentPhoto;
  let currentThumb;
  let zoom = MIN_ZOOM;
  let rotation = 0;

  function currentPeerTitle() {
    return peerName(options.peerId !== undefined ? getPeer(options.peerId) : undefined);
  }

  function releaseAvatarVideoPin() {
    unpinAvatarVideo?.();
    unpinAvatarVideo = undefined;
  }

  function publish(patch) {
    if(disposed) return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  function setTransform(nextZoom, nextRotation) {
    if(disposed || options.kind !== 'avatar') return;
    const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100));
    const normalizedRotation = ((nextRotation % 360) + 360) % 360;
    zoom = clampedZoom;
    rotation = normalizedRotation;
    publish({
      canZoomIn: zoom < MAX_ZOOM,
      canZoomOut: zoom > MIN_ZOOM,
      isZoomed: zoom > MIN_ZOOM,
      mediaTransformStyle: buildMediaTransformStyle(zoom, rotation),
      rotation,
      zoom
    });
  }

  function resetTransformFields() {
    zoom = MIN_ZOOM;
    rotation = 0;
    return {
      canZoomIn: options.kind === 'avatar',
      canZoomOut: false,
      isZoomed: false,
      mediaTransformStyle: undefined,
      rotation: 0,
      zoom: MIN_ZOOM
    };
  }

  async function computeCanDelete() {
    if(options.kind !== 'avatar' || options.peerId === undefined || options.peerId === null) {
      return false;
    }
    if(isSelfPeer(options.peerId, myId)) {
      return true;
    }
    if(!isUserPeerId(options.peerId) && managers?.appChatsManager?.hasRights) {
      try {
        return !!(await managers.appChatsManager.hasRights(toChatId(options.peerId), 'change_info'));
      } catch{
        return false;
      }
    }
    return false;
  }

  async function resolvePhoto(item) {
    if(item?.photo?._ === 'photo') return item.photo;
    if(item?.photoId && managers?.appPhotosManager?.getPhoto) {
      const photo = await managers.appPhotosManager.getPhoto(item.photoId);
      if(photo) return photo;
    }
    return managers?.appProfileManager?.getFullPhoto?.(options.peerId);
  }

  async function loadAvatarItem(version) {
    const peerTitle = currentPeerTitle();
    const item = avatarItems[avatarIndex];
    const photo = await resolvePhoto(item);
    if(disposed || version !== requestVersion) return;
    if(!photo) {
      currentPhoto = undefined;
      currentThumb = undefined;
      releaseAvatarVideoPin();
      publish({
        ...resetTransformFields(),
        avatarDate: '',
        avatarLabel: peerTitle,
        avatarUrl: undefined,
        avatarVideoUrl: undefined,
        canDownload: false,
        canSetAsMain: false,
        error: new Error('Profile photo is unavailable'),
        isPublicPhoto: false,
        loading: false,
        title: peerTitle
      });
      return;
    }
    const thumb = pickAvatarThumb(photo);
    const videoSize = pickAvatarVideoSize(photo);
    const imagePromise = downloadManager.downloadMediaURL(thumb ? {media: photo, thumb} : {media: photo});
    let videoPromise;
    if(videoSize) {
      try {
        videoPromise = Promise.resolve(downloadManager.downloadMediaURL({media: photo, thumb: videoSize})).catch(() => undefined);
      } catch{
        videoPromise = undefined;
      }
    }
    let url;
    try {
      url = await imagePromise;
    } catch(error) {
      if(disposed || version !== requestVersion) return;
      currentPhoto = undefined;
      currentThumb = undefined;
      releaseAvatarVideoPin();
      publish({
        ...resetTransformFields(),
        avatarDate: '',
        avatarLabel: peerTitle,
        avatarUrl: undefined,
        avatarVideoUrl: undefined,
        canDownload: false,
        canSetAsMain: false,
        error,
        isPublicPhoto: false,
        loading: false,
        title: peerTitle
      });
      return;
    }
    if(disposed || version !== requestVersion) return;
    currentPhoto = photo;
    currentThumb = thumb;
    releaseAvatarVideoPin();
    const isPublicPhoto = isPublicPhotoId(photo.id, options.fallbackPhotoId);
    const canSetAsMain = isSelfPeer(options.peerId, myId) &&
      avatarIndex > 0 &&
      !isPublicPhoto &&
      Boolean(photo.id);
    publish({
      ...resetTransformFields(),
      avatarDate: formatPhotoDate(photo.date),
      avatarLabel: peerTitle,
      avatarPosition: computeAvatarPosition(avatarItems, avatarIndex, options.fallbackPhotoId),
      avatarUrl: url,
      avatarVideoUrl: undefined,
      canDownload: true,
      canSetAsMain,
      error: undefined,
      hasNext: avatarIndex < avatarItems.length - 1,
      hasPrevious: avatarIndex > 0,
      isPublicPhoto,
      loading: false,
      title: peerTitle
    });
    if(videoPromise) {
      const videoUrl = await videoPromise;
      if(disposed || version !== requestVersion || !videoUrl) return;
      releaseAvatarVideoPin();
      unpinAvatarVideo = pinUrl(videoUrl);
      publish({avatarVideoUrl: videoUrl});
    }
  }

  async function loadAvatar() {
    const version = ++requestVersion;
    const peerTitle = currentPeerTitle();
    currentPhoto = undefined;
    currentThumb = undefined;
    releaseAvatarVideoPin();
    publish({
      ...resetTransformFields(),
      avatarDate: '',
      avatarLabel: peerTitle,
      avatarVideoUrl: undefined,
      canDownload: false,
      canSetAsMain: false,
      error: undefined,
      isPublicPhoto: false,
      loading: true,
      title: peerTitle
    });
    const canDeletePromise = computeCanDelete();
    const initial = normalizeTarget(options.photo || options.photoId ? {
      photo: options.photo,
      photoId: options.photoId
    } : undefined);
    avatarItems = (options.targets || []).map(normalizeTarget).filter(Boolean);
    if(initial && !avatarItems.some((item) => item.photoId === initial.photoId)) avatarItems.push(initial);
    if(!avatarItems.length) {
      avatarItems = [{photo: options.photo, photoId: options.photoId}];
    }
    avatarIndex = Math.max(0, avatarItems.findIndex((item) => item.photoId === options.photoId));
    if(avatarIndex === -1) avatarIndex = 0;
    if(avatarItems.length === 1 && isUserPeerId(options.peerId) && managers?.appPhotosManager?.getUserPhotos) {
      try {
        const result = await managers.appPhotosManager.getUserPhotos(toUserId(options.peerId), '0', 20);
        if(disposed || version !== requestVersion) return;
        const ids = result?.photos || [];
        const loaded = ids.map((photoId) => normalizeTarget({photoId})).filter(Boolean);
        if(loaded.length) {
          avatarItems = loaded;
          avatarIndex = Math.max(0, avatarItems.findIndex((item) => item.photoId === options.photoId));
          if(avatarIndex === -1) avatarIndex = 0;
        }
      } catch{
        // Keep the primary photo item when user photo history is unavailable.
      }
    } else if(
      avatarItems.length === 1 &&
      options.peerId !== undefined &&
      options.peerId !== null &&
      !isUserPeerId(options.peerId) &&
      managers?.appMessagesManager?.getHistory
    ) {
      try {
        const result = await managers.appMessagesManager.getHistory({
          peerId: options.peerId,
          inputFilter: {_: 'inputMessagesFilterChatPhotos'},
          limit: 20
        });
        if(disposed || version !== requestVersion) return;
        let messages = result?.messages;
        if(!messages?.length && Array.isArray(result?.history) && result.history.length && managers.appMessagesManager.getMessageByPeer) {
          messages = await Promise.all(
            result.history.map((mid) => managers.appMessagesManager.getMessageByPeer(options.peerId, mid))
          );
          if(disposed || version !== requestVersion) return;
        }
        const loaded = extractChatPhotoTargets(messages);
        if(loaded.length) {
          if(initial && !loaded.some((item) => String(item.photoId) === String(initial.photoId))) {
            loaded.unshift(initial);
          }
          avatarItems = loaded;
          avatarIndex = options.photoId !== undefined ?
            Math.max(0, avatarItems.findIndex((item) => String(item.photoId) === String(options.photoId))) :
            0;
          if(avatarIndex === -1) avatarIndex = 0;
        }
      } catch{
        // Keep the primary photo item when chat photo history is unavailable.
      }
    }
    const canDelete = await canDeletePromise;
    if(disposed || version !== requestVersion) return;
    publish({canDelete});
    await loadAvatarItem(version);
  }

  async function loadGift() {
    const version = ++requestVersion;
    const details = giftDetails(options.gift);
    const document = giftDocument(options.gift);
    const isGiftPinned = isGiftPinnedFlag(options.gift);
    publish({
      gift: options.gift,
      giftDetails: details,
      giftDocument: document,
      isGiftPinned,
      loading: true,
      title: details.title
    });
    let url;
    try {
      url = document ? await downloadManager.downloadMediaURL({media: document}) : undefined;
    } catch(error) {
      if(disposed || version !== requestVersion) return;
      publish({error, loading: false});
      return;
    }
    if(disposed || version !== requestVersion) return;
    publish({giftDocument: document, giftUrl: url, isGiftPinned, loading: false, error: undefined});
  }

  function refresh() {
    return options.kind === 'gift' ? loadGift() : loadAvatar();
  }

  function close() {
    if(disposed) return;
    options.onClose?.();
  }

  function move(delta) {
    if(options.kind !== 'avatar') return;
    const nextIndex = avatarIndex + delta;
    if(nextIndex < 0 || nextIndex >= avatarItems.length) return;
    avatarIndex = nextIndex;
    void loadAvatarItem(++requestVersion);
  }

  function zoomIn(step = ZOOM_STEP) {
    setTransform(zoom + step, rotation);
  }

  function zoomOut(step = ZOOM_STEP) {
    setTransform(zoom - step, rotation);
  }

  function resetZoom() {
    setTransform(MIN_ZOOM, rotation);
  }

  function toggleZoom() {
    setTransform(zoom > MIN_ZOOM ? MIN_ZOOM : 2, rotation);
  }

  function rotate(delta = ROTATE_STEP) {
    setTransform(zoom, rotation + delta);
  }

  function handleWheel(event) {
    if(options.kind !== 'avatar' || !event) return;
    event.preventDefault?.();
    if(event.deltaY < 0) {
      zoomIn(WHEEL_ZOOM_STEP);
    } else if(event.deltaY > 0) {
      zoomOut(WHEEL_ZOOM_STEP);
    }
  }

  async function setAsMainPhoto() {
    if(disposed || options.kind !== 'avatar' || !snapshot.canSetAsMain || snapshot.settingMain || !currentPhoto?.id) {
      return false;
    }
    publish({settingMain: true});
    try {
      await managers?.appProfileManager?.updateProfilePhoto?.(currentPhoto.id);
      if(disposed) return true;
      const [moved] = avatarItems.splice(avatarIndex, 1);
      if(moved) {
        avatarItems.unshift(moved);
      }
      avatarIndex = 0;
      publish({
        avatarPosition: computeAvatarPosition(avatarItems, avatarIndex, options.fallbackPhotoId),
        canSetAsMain: false,
        hasNext: avatarItems.length > 1,
        hasPrevious: false,
        settingMain: false
      });
      return true;
    } catch(error) {
      if(!disposed) publish({error, settingMain: false});
      return false;
    }
  }

  async function download() {
    if(disposed || options.kind !== 'avatar') return false;
    if(currentPhoto && typeof downloadManager?.downloadToDisc === 'function') {
      const videoSize = pickAvatarVideoSize(currentPhoto);
      const thumb = videoSize || currentThumb || pickAvatarThumb(currentPhoto);
      await downloadManager.downloadToDisc(thumb ? {media: currentPhoto, thumb} : {media: currentPhoto});
      return true;
    }
    const href = snapshot.avatarVideoUrl || snapshot.avatarUrl;
    if(!href) return false;
    const shell = getPlatformShell();
    if(typeof shell?.saveFile !== 'function') return false;
    const fileName = `${snapshot.avatarLabel || 'avatar'}${snapshot.avatarVideoUrl ? '.mp4' : '.jpg'}`;
    await shell.saveFile({
      url: href,
      fileName,
      mimeType: snapshot.avatarVideoUrl ? 'video/mp4' : 'image/jpeg'
    });
    return true;
  }

  async function confirmDeletePhoto() {
    if(dependencies.confirmDelete) {
      return !!(await dependencies.confirmDelete());
    }
    try {
      const {default: confirmationPopup} = await import('@components/confirmationPopup');
      await confirmationPopup({
        titleLangKey: 'Delete',
        descriptionLangKey: 'AreYouSureDeletePhoto',
        button: {
          langKey: 'Delete',
          isDanger: true
        }
      });
      return true;
    } catch{
      return false;
    }
  }

  async function deleteCurrentPhoto() {
    if(disposed || options.kind !== 'avatar' || !snapshot.canDelete || snapshot.deleting || !currentPhoto) {
      return false;
    }
    const confirmed = await confirmDeletePhoto();
    if(disposed || !confirmed) return false;
    publish({deleting: true});
    try {
      if(isUserPeerId(options.peerId)) {
        await managers?.appProfileManager?.deletePhotos?.([currentPhoto.id]);
      } else {
        await managers?.appChatsManager?.editPhoto?.(toChatId(options.peerId));
      }
      if(disposed) return true;
      avatarItems.splice(avatarIndex, 1);
      if(!avatarItems.length) {
        publish({deleting: false});
        close();
        return true;
      }
      avatarIndex = Math.min(avatarIndex, avatarItems.length - 1);
      publish({deleting: false});
      await loadAvatarItem(++requestVersion);
      return true;
    } catch(error) {
      if(!disposed) publish({deleting: false, error});
      return false;
    }
  }

  function handleKeydown(event) {
    if(event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if(event.key === 'ArrowLeft') {
      event.preventDefault();
      move(-1);
    } else if(event.key === 'ArrowRight') {
      event.preventDefault();
      move(1);
    } else if(options.kind === 'avatar' && (event.key === '+' || event.key === '=')) {
      event.preventDefault();
      zoomIn();
    } else if(options.kind === 'avatar' && (event.key === '-' || event.key === '_')) {
      event.preventDefault();
      zoomOut();
    } else if(options.kind === 'avatar' && event.key === '0') {
      event.preventDefault();
      resetZoom();
    } else if(options.kind === 'avatar' && (event.key === 'r' || event.key === 'R')) {
      event.preventDefault();
      rotate();
    }
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    requestVersion++;
    currentPhoto = undefined;
    currentThumb = undefined;
    releaseAvatarVideoPin();
    listeners.clear();
  }

  return {
    close,
    deleteCurrentPhoto,
    dispose,
    download,
    getSnapshot: () => snapshot,
    handleKeydown,
    handleWheel,
    move,
    refresh,
    resetZoom,
    rotate,
    setAsMainPhoto,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toggleZoom,
    zoomIn,
    zoomOut
  };
}
