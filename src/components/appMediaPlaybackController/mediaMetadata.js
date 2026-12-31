import {IS_APPLE, IS_SAFARI} from '@environment/userAgent';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import I18n from '@lib/langPack';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import appDownloadManager from '@lib/appDownloadManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import backend from '@backend';

export const SHOULD_USE_SAFARI_FIX = (() => {
  try {
    return IS_SAFARI && +navigator.userAgent.match(/ Version\/(\d+)/)[1] < 14;
  } catch(err) {
    return false;
  }
})();

export function handleSafariStreamable(media) {
  media.addEventListener('play', () => {
    const currentTime = media.currentTime;
    media.addEventListener('progress', () => {
      setCurrentTime(media, media.duration - 1);
      media.addEventListener('progress', () => {
        setCurrentTime(media, currentTime);
        if(!media.paused) {
          media.play();
        }
      }, {once: true});
    }, {once: true});
  });
}

export async function resolveMediaMetadataFields(controller, message, playingMedia) {
  const doc = getMediaFromMessage(message, true);
  if(!doc) {
    return undefined;
  }
  const artwork = [];
  const isVoice = doc.type === 'voice' || doc.type === 'round';
  let title = '';
  let artist = '';

  if(doc.thumbs?.length) {
    const size = doc.thumbs[doc.thumbs.length - 1];
    if(!size.bytes) {
      const cacheContext = apiManagerProxy.getCacheContext(doc, size.type);
      if(cacheContext.url) {
        artwork.push({
          src: cacheContext.url,
          sizes: `${size.w}x${size.h}`,
          type: 'image/jpeg'
        });
      } else {
        const download = appDownloadManager.downloadMediaURL({media: doc, thumb: size});
        download.then(() => {
          if(controller.playingMedia !== playingMedia || !cacheContext.url) {
            return;
          }
          controller.setNewMediadata(message);
        });
      }
    }
  } else if(isVoice) {
    const peerId = message.fromId || message.peerId;
    await backend.peers.getPeerPhoto(peerId);
    title = await getPeerTitle({peerId, plainText: true, onlyFirstName: false});
    artist = I18n.format(doc.type === 'voice' ? 'AttachAudio' : 'AttachRound', true);
  }

  if(!isVoice) {
    const attribute = doc.attributes.find((attr) => attr._ === 'documentAttributeAudio');
    title = attribute?.title ?? doc.file_name;
    artist = attribute?.performer;
  }

  if(!artwork.length) {
    if(IS_APPLE) {
      artwork.push({
        src: IS_TOUCH_SUPPORTED ?
          'assets/img/apple-touch-icon-precomposed.png' :
          'assets/img/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png'
      });
    } else {
      [72, 96, 144, 192, 256, 384, 512].forEach((size) => {
        const sizes = `${size}x${size}`;
        artwork.push({
          src: `assets/img/android-chrome-${sizes}.png`,
          sizes,
          type: 'image/png'
        });
      });
    }
  }

  return {title, artist, artwork};
}
