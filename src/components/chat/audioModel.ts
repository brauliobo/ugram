import type {DocumentAttribute} from '@layer';
import type {MyDocument} from '@appManagers/appDocsManager';
import type {AppMediaPlaybackController} from '@components/appMediaPlaybackController';
import PeerTitle from '@components/peerTitle';
import {formatFullSentTime} from '@helpers/date';
import clamp from '@helpers/number/clamp';
import safePlay from '@helpers/dom/safePlay';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import toHHMMSS from '@helpers/string/toHHMMSS';
import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
import {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {normalizePlaybackSpeed, PLAYBACK_SPEED_MAX, PLAYBACK_SPEED_MIN} from '@components/playbackSpeedMenu';

export type ChatAudioPlaybackDetails = NonNullable<ReturnType<AppMediaPlaybackController['getPlayingDetails']>>;
export type ChatAudioPlaybackParams = ReturnType<AppMediaPlaybackController['getPlaybackParams']>;

export type ChatAudioPlayback = Pick<AppMediaPlaybackController,
  'addEventListener' |
  'removeEventListener' |
  'getPlayingDetails' |
  'getPlaybackParams' |
  'previous' |
  'next' |
  'toggle' |
  'stop' |
  'getGlobalSliderVolume' |
  'setGlobalSliderVolume'
> & {
  muted: boolean,
  playbackRate: number,
  loop: boolean,
  round: boolean
};

export type ChatAudioSource = {
  peerId: PeerId,
  mid: number,
  savedMusicDocId?: string
};

export type ChatAudioPlateState = {
  visible: boolean,
  source?: ChatAudioSource,
  titleHtml: string,
  subtitleHtml: string,
  timeText: string,
  progress: number,
  duration: number,
  playIcon: Icon,
  repeatIcon: Icon,
  repeatActive: boolean,
  playbackRate: number,
  playbackRateActive: boolean,
  volume: number,
  volumeMax: number,
  muted: boolean,
  previousDisabled: boolean,
  nextDisabled: boolean,
  nextActive: boolean,
  repeatHidden: boolean
};

export type ChatAudioModel = {
  getState: () => ChatAudioPlateState,
  subscribe: (listener: (state: ChatAudioPlateState) => void) => () => void,
  previous: () => void,
  next: () => void,
  toggle: () => void,
  stop: () => void,
  toggleRepeat: () => void,
  setPlaybackRate: (rate: number) => void,
  toggleMute: () => void,
  setVolume: (volume: number) => void,
  beginSeek: () => void,
  seek: (progress: number) => void,
  endSeek: () => void,
  openSource: () => void,
  dispose: () => void
};

export type ChatAudioModelOptions = {
  playbackController: ChatAudioPlayback,
  openSource: (source: ChatAudioSource) => void,
  toggleActivity: (active: boolean) => void
};

const emptyState: ChatAudioPlateState = {
  visible: false,
  titleHtml: '',
  subtitleHtml: '',
  timeText: toHHMMSS(0, true),
  progress: 0,
  duration: 0,
  playIcon: 'play',
  repeatIcon: 'audio_repeat',
  repeatActive: false,
  playbackRate: 1,
  playbackRateActive: false,
  volume: 1,
  volumeMax: 1,
  muted: false,
  previousDisabled: true,
  nextDisabled: true,
  nextActive: true,
  repeatHidden: true
};

function serializeContent(content: Node | string) {
  if(typeof content === 'string') {
    return content;
  }

  const container = document.createElement('span');
  container.append(content.cloneNode(true));
  return container.innerHTML;
}

function getDocumentAudioAttribute(doc: MyDocument) {
  return doc.attributes.find((attribute) => attribute._ === 'documentAttributeAudio') as
    DocumentAttribute.documentAttributeAudio | undefined;
}

function getDuration(media: HTMLMediaElement, doc: MyDocument) {
  return Number.isFinite(media.duration) && media.duration > 0 ? media.duration : doc.duration || 0;
}

function getSourceKey(source?: ChatAudioSource) {
  return source && `${source.peerId}:${source.mid}:${source.savedMusicDocId || ''}`;
}

export function createChatAudioModel(options: ChatAudioModelOptions): ChatAudioModel {
  const playbackController = options.playbackController;
  let state = {...emptyState};
  let disposed = false;
  let media: HTMLMediaElement | undefined;
  let mediaDuration = 0;
  let seekWasPlaying = false;
  let sourceKey = '';
  const listeners = new Set<(state: ChatAudioPlateState) => void>();

  const update = (patch: Partial<ChatAudioPlateState>) => {
    if(disposed) {
      return;
    }

    state = {...state, ...patch};
    listeners.forEach((listener) => listener(state));
  };

  const updateMediaState = () => {
    if(!media) {
      return;
    }

    const currentTime = Number.isFinite(media.currentTime) ? media.currentTime : 0;
    const duration = mediaDuration || 0;
    update({
      timeText: toHHMMSS(currentTime, true),
      progress: duration ? clamp(currentTime / duration, 0, 1) : 0
    });
  };

  const onMediaPlay = () => {
    if(!media) {
      return;
    }

    update({playIcon: media.paused ? 'play' : 'pause'});
    updateMediaState();
  };

  const onMediaPause = () => {
    update({playIcon: 'play'});
    updateMediaState();
  };

  const onMediaEnded = () => {
    update({playIcon: 'play'});
    updateMediaState();
  };

  const detachMedia = () => {
    if(!media) {
      return;
    }

    media.removeEventListener('timeupdate', updateMediaState);
    media.removeEventListener('durationchange', updateMediaState);
    media.removeEventListener('loadedmetadata', updateMediaState);
    media.removeEventListener('play', onMediaPlay);
    media.removeEventListener('pause', onMediaPause);
    media.removeEventListener('ended', onMediaEnded);
    media = undefined;
  };

  const attachMedia = (nextMedia: HTMLMediaElement, duration: number) => {
    detachMedia();
    media = nextMedia;
    mediaDuration = duration;
    media.addEventListener('timeupdate', updateMediaState);
    media.addEventListener('durationchange', updateMediaState);
    media.addEventListener('loadedmetadata', updateMediaState);
    media.addEventListener('play', onMediaPlay);
    media.addEventListener('pause', onMediaPause);
    media.addEventListener('ended', onMediaEnded);
    updateMediaState();
  };

  const updatePlaybackParams = (params: ChatAudioPlaybackParams) => {
    const playbackRate = params.playbackRate || 1;
    update({
      playbackRate,
      playbackRateActive: playbackRate !== 1,
      repeatIcon: params.loop ? 'audio_repeat_single' : 'audio_repeat',
      repeatActive: !!(params.loop || params.round),
      volume: playbackController.getGlobalSliderVolume(),
      muted: params.muted
    });
  };

  const onPlayingDetails = (details: ChatAudioPlaybackDetails | undefined) => {
    if(!details) {
      return;
    }

    const {doc, message, media: nextMedia, playbackParams, isSavedMusic, isSlotted} = details;
    const isMusic = doc.type !== 'voice' && doc.type !== 'round';
    const source: ChatAudioSource = {
      peerId: message.peerId,
      mid: message.mid,
      savedMusicDocId: isSavedMusic ? '' + doc.id : undefined
    };
    const nextSourceKey = getSourceKey(source);
    sourceKey = nextSourceKey;

    let titleHtml: string;
    let subtitleHtml: string;
    if(!isMusic) {
      const title = new PeerTitle({
        peerId: message.fromId,
        fromName: getFwdFromName(message.fwd_from)
      });
      titleHtml = title.element.outerHTML;
      void title.update().then(() => {
        if(!disposed && sourceKey === nextSourceKey) {
          update({titleHtml: title.element.outerHTML});
        }
      });
      subtitleHtml = serializeContent(formatFullSentTime(message.date));
    } else {
      const audioAttribute = getDocumentAudioAttribute(doc);
      titleHtml = serializeContent(wrapEmojiText(audioAttribute?.title ?? doc.file_name));
      subtitleHtml = serializeContent(audioAttribute?.performer ?
        wrapEmojiText(audioAttribute.performer) :
        i18n('AudioUnknownArtist'));
    }

    mediaDuration = getDuration(nextMedia, doc);
    attachMedia(nextMedia, mediaDuration);
    updatePlaybackParams(playbackParams);
    update({
      visible: true,
      source,
      titleHtml,
      subtitleHtml,
      duration: mediaDuration,
      playIcon: nextMedia.paused ? 'play' : 'pause',
      volumeMax: isMusic ? 1 : 2,
      previousDisabled: !message.peerId,
      nextDisabled: !message.peerId,
      nextActive: !isSlotted,
      repeatHidden: !isMusic || isSlotted
    });
    updateMediaState();
  };

  const onPlay = (details: ChatAudioPlaybackDetails | undefined) => {
    options.toggleActivity(true);
    onPlayingDetails(details);
  };

  const onPause = () => {
    options.toggleActivity(false);
    update({playIcon: 'play'});
  };

  const onStop = () => {
    options.toggleActivity(false);
    update({visible: false});
  };

  playbackController.addEventListener('play', onPlay);
  playbackController.addEventListener('pause', onPause);
  playbackController.addEventListener('stop', onStop);
  playbackController.addEventListener('playbackParams', updatePlaybackParams);

  const playingDetails = playbackController.getPlayingDetails();
  if(playingDetails) {
    onPlayingDetails(playingDetails);
    updatePlaybackParams(playingDetails.playbackParams);
  } else {
    updatePlaybackParams(playbackController.getPlaybackParams());
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    previous() {
      playbackController.previous();
    },
    next() {
      playbackController.next();
    },
    toggle() {
      playbackController.toggle();
    },
    stop() {
      playbackController.stop(undefined, true);
    },
    toggleRepeat() {
      const params = playbackController.getPlaybackParams();
      if(!params.round) {
        playbackController.round = true;
      } else if(params.loop) {
        playbackController.round = false;
        playbackController.loop = false;
      } else {
        playbackController.loop = !playbackController.loop;
      }
      updatePlaybackParams(playbackController.getPlaybackParams());
    },
    setPlaybackRate(rate) {
      const normalized = normalizePlaybackSpeed(rate);
      if(rate < PLAYBACK_SPEED_MIN || rate > PLAYBACK_SPEED_MAX) {
        return;
      }

      playbackController.playbackRate = normalized;
      updatePlaybackParams(playbackController.getPlaybackParams());
    },
    toggleMute() {
      playbackController.muted = !playbackController.muted;
      updatePlaybackParams(playbackController.getPlaybackParams());
    },
    setVolume(volume) {
      playbackController.muted = false;
      playbackController.setGlobalSliderVolume(clamp(volume, 0, state.volumeMax));
      updatePlaybackParams(playbackController.getPlaybackParams());
    },
    beginSeek() {
      if(!media) {
        return;
      }

      seekWasPlaying = !media.paused;
      if(seekWasPlaying) {
        media.pause();
      }
    },
    seek(progress) {
      if(!media || !mediaDuration) {
        return;
      }

      setCurrentTime(media, clamp(progress, 0, 1) * mediaDuration);
      updateMediaState();
    },
    endSeek() {
      if(seekWasPlaying && media) {
        safePlay(media);
      }

      seekWasPlaying = false;
    },
    openSource() {
      if(state.source) {
        options.openSource(state.source);
      }
    },
    dispose() {
      if(disposed) {
        return;
      }

      disposed = true;
      playbackController.removeEventListener('play', onPlay);
      playbackController.removeEventListener('pause', onPause);
      playbackController.removeEventListener('stop', onStop);
      playbackController.removeEventListener('playbackParams', updatePlaybackParams);
      detachMedia();
      listeners.clear();
    }
  };
}
