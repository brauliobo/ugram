import EventListenerBase from '@helpers/eventListenerBase';
import type {Message} from '@layer';
import type {MyDocument} from '@appManagers/appDocsManager';
import {
  type ChatAudioPlayback,
  type ChatAudioPlaybackDetails
} from './audioModel';

type PlaybackEvents = {
  play: (details: ChatAudioPlaybackDetails) => void,
  pause: () => void,
  stop: () => void,
  playbackParams: (params: ReturnType<ChatAudioPlayback['getPlaybackParams']>) => void
};

export type ChatAudioPlaybackFixture = {
  playback: ChatAudioPlayback,
  media: HTMLMediaElement,
  start: () => void,
  setCurrentTime: (value: number) => void
};

export function createChatAudioPlaybackFixture(): ChatAudioPlaybackFixture {
  const events = new EventListenerBase<PlaybackEvents>();
  const media = document.createElement('audio');
  let paused = true;
  let currentTime = 0;
  Object.defineProperty(media, 'paused', {configurable: true, get: () => paused});
  Object.defineProperty(media, 'duration', {configurable: true, get: () => 180});
  Object.defineProperty(media, 'currentTime', {
    configurable: true,
    get: () => currentTime,
    set: (value) => currentTime = value
  });

  const params = {
    volume: 1,
    boost: 0,
    muted: false,
    playbackRate: 1,
    playbackRates: {voice: 1, video: 1, audio: 1},
    loop: false,
    round: false
  };
  const detailsRef: {current?: ChatAudioPlaybackDetails} = {};
  const playback = {
    muted: false,
    playbackRate: 1,
    loop: false,
    round: false,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    getPlayingDetails: () => detailsRef.current,
    getPlaybackParams: () => ({
      ...params,
      muted: playback.muted,
      playbackRate: playback.playbackRate,
      loop: playback.loop,
      round: playback.round
    }),
    previous: () => {},
    next: () => {},
    toggle: () => {
      if(paused) {
        paused = false;
        media.dispatchEvent(new Event('play'));
        events.dispatchEvent('play', detailsRef.current);
      } else {
        paused = true;
        media.dispatchEvent(new Event('pause'));
        events.dispatchEvent('pause');
      }
    },
    stop: (_media?: HTMLMediaElement, force?: boolean) => {
      paused = true;
      media.dispatchEvent(new Event('pause'));
      if(force) {
        events.dispatchEvent('stop');
      }
    },
    getGlobalSliderVolume: () => params.volume,
    setGlobalSliderVolume: (value: number) => params.volume = value
  } as unknown as ChatAudioPlayback;

  detailsRef.current = {
    doc: {
      _: 'document',
      id: 'e2e-audio',
      type: 'audio',
      file_name: 'E2E track',
      duration: 180,
      attributes: [{_: 'documentAttributeAudio', title: 'E2E track', performer: 'E2E artist'}]
    } as unknown as MyDocument,
    message: {
      peerId: 10,
      mid: 20,
      fromId: 10,
      date: 1,
      pFlags: {}
    } as unknown as Message.message,
    media,
    isSavedMusic: false,
    isSlotted: false,
    playbackParams: playback.getPlaybackParams()
  } as ChatAudioPlaybackDetails;

  media.play = () => {
    paused = false;
    media.dispatchEvent(new Event('play'));
    return Promise.resolve();
  };
  media.pause = () => {
    paused = true;
    media.dispatchEvent(new Event('pause'));
  };

  return {
    playback,
    media,
    start() {
      events.dispatchEvent('play', detailsRef.current);
    },
    setCurrentTime(value) {
      currentTime = value;
      media.dispatchEvent(new Event('timeupdate'));
    }
  };
}
