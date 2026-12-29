import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import Icon from '@components/icon';
import wrapMediaSpoiler from '@components/wrappers/mediaSpoiler';
import wrapPhoto from '@components/wrappers/photo';

const VIDEO_TYPES = new Set(['video', 'gif', 'round']);

const FALLBACK_ICON_BY_KIND = {
  photo: 'image',
  video: 'play',
  gif: 'play',
  round: 'play',
  audio: 'music',
  voice: 'microphone',
  sticker: 'smile',
  document: 'document'
};

export function classifyDialogSubtitleMediaKind(message, media) {
  if(!media || typeof media !== 'object') {
    return null;
  }
  if(media._ === 'photo') {
    return 'photo';
  }
  if(media._ !== 'document') {
    return null;
  }
  const type = media.type;
  if(type === 'round' || message?.media?.pFlags?.round) {
    return 'round';
  }
  if(type === 'gif') {
    return 'gif';
  }
  if(type === 'video' || message?.media?.pFlags?.video || media.mime_type?.startsWith('video/')) {
    return 'video';
  }
  if(type === 'voice' || message?.media?.pFlags?.voice) {
    return 'voice';
  }
  if(type === 'audio' || media.mime_type?.startsWith('audio/')) {
    return 'audio';
  }
  if(type === 'sticker') {
    return 'sticker';
  }
  return 'document';
}

export function buildDialogSubtitleMedia({
  lastMessage,
  isSensitive = false,
  middleware,
  wrapPhotoImpl = wrapPhoto,
  wrapMediaSpoilerImpl = wrapMediaSpoiler,
  iconImpl = Icon
}) {
  if(!lastMessage || lastMessage.media?.ttl_seconds) {
    return {mediaContainer: null, mediaParts: [], withoutMediaType: false};
  }

  const media = getMediaFromMessage(lastMessage, true);
  const kind = classifyDialogSubtitleMediaKind(lastMessage, media);
  if(!kind) {
    return {mediaContainer: null, mediaParts: [], withoutMediaType: false};
  }

  const videoCover = lastMessage.media?.video_cover;
  const thumbSource = videoCover?._ === 'photo' ? videoCover : media;
  const size = thumbSource ? choosePhotoSize(thumbSource, 20, 20, true) : {_: 'photoSizeEmpty'};
  const mediaContainer = document.createElement('div');
  mediaContainer.classList.add('dialog-subtitle-media');
  if(kind === 'round') {
    mediaContainer.classList.add('is-round');
  }

  const mediaParts = [];
  if(size && size._ !== 'photoSizeEmpty') {
    const spoiler = Boolean(lastMessage.media?.pFlags?.spoiler);
    mediaParts.push(wrapPhotoImpl({
      photo: thumbSource,
      message: lastMessage,
      container: mediaContainer,
      withoutPreloader: true,
      size
    }).then(() => {
      if(spoiler || isSensitive) {
        return wrapMediaSpoilerImpl({
          media: thumbSource,
          width: 20,
          height: 20,
          multiply: 0.1,
          middleware,
          animationGroup: 'none'
        }).then((el) => {
          mediaContainer.append(el);
          return mediaContainer;
        });
      }
      return mediaContainer;
    }));
    if(VIDEO_TYPES.has(kind)) {
      mediaContainer.append(iconImpl('play', 'dialog-subtitle-media-play'));
    }
  } else {
    mediaContainer.classList.add('is-fallback', `is-${kind}`);
    const fallbackIcon = FALLBACK_ICON_BY_KIND[kind] || 'document';
    mediaContainer.append(iconImpl(fallbackIcon, 'dialog-subtitle-media-icon'));
    mediaParts.push(mediaContainer);
  }

  return {
    mediaContainer,
    mediaParts,
    withoutMediaType: true
  };
}
