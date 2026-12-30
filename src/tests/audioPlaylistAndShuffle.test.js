import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@environment/webpSupport', () => ({default: false}));
vi.mock('@components/peerTitle', () => ({
  default: class MockPeerTitle {
    constructor() {
      this.element = document.createElement('span');
    }
    update() {
      return Promise.resolve();
    }
  }
}));
vi.mock('@helpers/date', () => ({formatFullSentTime: () => document.createTextNode('sent')}));
vi.mock('@lib/langPack', () => ({
  default: {getIsRTL: () => false},
  i18n: (key) => document.createTextNode(key)
}));
vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({
  default: (text) => {
    const fragment = document.createDocumentFragment();
    fragment.append(text || '');
    return fragment;
  }
}));
vi.mock('@appManagers/utils/messages/getFwdFromName', () => ({default: () => ''}));
vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 1,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }
}));
vi.mock('@lib/appDownloadManager', () => ({
  default: {downloadMediaURL: vi.fn()}
}));
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getCacheContext: () => ({url: ''}),
    getMessageByPeer: () => undefined
  }
}));
vi.mock('@components/animationIntersector', () => ({
  default: {toggleMediaPause: vi.fn()}
}));
vi.mock('@helpers/objectUrl', () => ({
  pinObjectURL: () => () => {}
}));
vi.mock('@helpers/dom/clearMediaElementSource', () => ({
  default: () => {}
}));
vi.mock('@helpers/mediaMetadataObjectURLPins', () => ({
  default: () => () => {}
}));

import ListLoader from '@helpers/listLoader';
import userPreferences from '@lib/userPreferences';
import {AppMediaPlaybackController} from '@components/appMediaPlaybackController';
import {createChatAudioModel} from '@components/chat/audioModel';
import {
  attachAudioPlaylist,
  AUDIO_PLAYLIST_CSS,
  AUDIO_PLAYLIST_STYLE_ID
} from '@components/chat/audioPlaylist';

function makeAudioMessage(peerId, mid, {title, performer, duration = 120, type = 'audio'} = {}) {
  const doc = {
    _: 'document',
    id: `doc-${peerId}-${mid}`,
    type,
    file_name: `${title || `Track ${mid}`}.mp3`,
    duration,
    supportsStreaming: false,
    attributes: [{
      _: 'documentAttributeAudio',
      title: title || `Track ${mid}`,
      performer: performer ?? `Artist ${mid}`,
      duration
    }]
  };
  return {
    _: 'message',
    peerId,
    mid,
    fromId: peerId,
    date: mid,
    pFlags: {},
    media: {
      _: 'messageMediaDocument',
      document: doc
    }
  };
}

function attachFakeAudioPlayback(media, duration) {
  let paused = true;
  let currentTime = 0;
  Object.defineProperty(media, 'paused', {configurable: true, get: () => paused});
  Object.defineProperty(media, 'duration', {configurable: true, get: () => duration});
  Object.defineProperty(media, 'currentTime', {
    configurable: true,
    get: () => currentTime,
    set: (value) => {
      currentTime = value;
    }
  });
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
    setTime: (value) => {
      currentTime = value;
    }
  };
}

function createControllerWithTracks(trackSpecs, startIndex = 0) {
  const controller = new AppMediaPlaybackController();
  controller.container = document.createElement('div');
  controller.setPlaybackParams({
    volume: 1,
    boost: 0,
    muted: false,
    playbackRate: 1,
    playbackRates: {voice: 1, video: 1, audio: 1},
    loop: false,
    round: false
  });
  controller.setSearchContext({peerId: 100, isScheduled: false});

  const peerId = 100;
  const messages = trackSpecs.map((spec, idx) => makeAudioMessage(peerId, (idx + 1) * 10, spec));
  const mediaByMid = new Map();
  const timeControlByMid = new Map();

  for(const message of messages) {
    const doc = message.media.document;
    const media = controller.addMedia({message, doc, autoload: false});
    mediaByMid.set(message.mid, media);
    timeControlByMid.set(message.mid, attachFakeAudioPlayback(media, doc.duration));
  }

  let loaderInstance;
  const loaderFactory = (options) => {
    loaderInstance = new ListLoader({
      ...options,
      loadMore: async() => ({count: messages.length, items: []})
    });
    loaderInstance.setLoaded(true, true);
    loaderInstance.setLoaded(false, true);
    loaderInstance.setCurrent = (item) => {
      loaderInstance.current = item;
    };
    loaderInstance.cleanup = () => {};
    return loaderInstance;
  };

  const items = messages.map((msg) => ({peerId: msg.peerId, mid: msg.mid}));
  const current = items[startIndex];
  controller.setTargets(current, undefined, undefined, loaderFactory);
  loaderInstance.previous = items.slice(0, startIndex);
  loaderInstance.current = current;
  loaderInstance.next = items.slice(startIndex + 1);

  const startMedia = mediaByMid.get(current.mid);
  startMedia.play();

  return {
    controller,
    loader: loaderInstance,
    messages,
    items,
    mediaByMid,
    timeControlByMid,
    triggerTrustedEnded(media = controller.getPlayingMedia()) {
      controller.onEnded({target: media, isTrusted: true});
    }
  };
}

function createAudioPlateHost(model) {
  const host = document.createElement('div');
  host.className = 'chat-audio-vue-host';
  const plate = document.createElement('div');
  plate.className = 'pinned-container pinned-audio is-visible';
  plate.dataset.testid = 'chat-audio-plate';

  const wrapper = document.createElement('div');
  wrapper.className = 'pinned-container-wrapper pinned-audio-wrapper';

  const content = document.createElement('div');
  content.className = 'pinned-container-content pinned-audio-content';
  content.dataset.testid = 'chat-audio-source';
  content.addEventListener('click', () => model.openSource());

  const title = document.createElement('div');
  title.className = 'pinned-container-title pinned-audio-title';
  title.dataset.testid = 'chat-audio-title';
  title.textContent = 'Track Title';

  const subtitle = document.createElement('div');
  subtitle.className = 'pinned-container-subtitle pinned-audio-subtitle';
  subtitle.dataset.testid = 'chat-audio-subtitle';
  subtitle.textContent = 'Artist';

  content.append(title, subtitle);

  const utils = document.createElement('div');
  utils.className = 'pinned-container-wrapper-utils pinned-audio-wrapper-utils';

  const repeatBtn = document.createElement('button');
  repeatBtn.type = 'button';
  repeatBtn.dataset.testid = 'chat-audio-repeat';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.dataset.testid = 'chat-audio-close';

  utils.append(repeatBtn, closeBtn);
  wrapper.append(content, utils);
  plate.append(wrapper);
  host.append(plate);
  document.body.append(host);
  return {host, plate, content, title, subtitle, utils};
}

describe('AppMediaPlaybackController shuffle, reverse order, and playlist introspection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    userPreferences.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    userPreferences.clear();
    document.body.innerHTML = '';
    document.getElementById(AUDIO_PLAYLIST_STYLE_ID)?.remove();
  });

  it('persists shuffle and reverse playback params via userPreferences and restores them', () => {
    const {controller} = createControllerWithTracks([
      {title: 'Alpha', performer: 'Band A', duration: 100},
      {title: 'Beta', performer: 'Band B', duration: 200}
    ]);

    const paramsEvents = [];
    controller.addEventListener('playbackParams', (params) => paramsEvents.push(params));

    expect(controller.getPlaybackParams()).toMatchObject({shuffle: false, reverse: false});

    controller.shuffle = true;
    controller.reverse = true;

    expect(controller.getPlaybackParams()).toMatchObject({shuffle: true, reverse: true});
    expect(paramsEvents.at(-1)).toMatchObject({shuffle: true, reverse: true});

    const fresh = new AppMediaPlaybackController();
    expect(fresh.shuffle).toBe(true);
    expect(fresh.reverse).toBe(true);

    fresh.setPlaybackParams({
      volume: 0.8,
      boost: 0,
      muted: false,
      playbackRate: 1,
      playbackRates: {voice: 1, video: 1, audio: 1},
      loop: false,
      round: false
    });
    expect(fresh.getPlaybackParams()).toMatchObject({shuffle: true, reverse: true});

    fresh.setPlaybackParams({shuffle: false, reverse: false});
    expect(fresh.getPlaybackParams()).toMatchObject({shuffle: false, reverse: false});
  });

  it('introspects queued tracks via getPlaylistTracks() and jumps via playTrackByIndex(idx)', () => {
    const {controller} = createControllerWithTracks([
      {title: 'First', performer: 'Artist 1', duration: 95},
      {title: 'Second', performer: 'Artist 2', duration: 185},
      {title: 'Third', performer: 'Artist 3', duration: 245}
    ], 0);
    vi.runAllTimers();

    const initialTracks = controller.getPlaylistTracks();
    expect(initialTracks).toHaveLength(3);
    expect(initialTracks.map((t) => ({
      index: t.index,
      title: t.title,
      performer: t.performer,
      duration: t.duration,
      active: t.active,
      playing: t.playing
    }))).toEqual([
      {index: 0, title: 'First', performer: 'Artist 1', duration: 95, active: true, playing: true},
      {index: 1, title: 'Second', performer: 'Artist 2', duration: 185, active: false, playing: false},
      {index: 2, title: 'Third', performer: 'Artist 3', duration: 245, active: false, playing: false}
    ]);

    controller.playTrackByIndex(2);
    vi.runAllTimers();

    expect(controller.getPlayingDetails().message.mid).toBe(30);
    const afterJump = controller.getPlaylistTracks();
    expect(afterJump[2]).toMatchObject({title: 'Third', active: true, playing: true});
    expect(afterJump[0].active).toBe(false);

    expect(controller.playTrackByIndex(-1)).toBeUndefined();
    expect(controller.playTrackByIndex(99)).toBeUndefined();
    expect(controller.playTrackByIndex(1.5)).toBeUndefined();
  });

  it('traverses all tracks in seeded shuffle mode without repeats until cycle ends', () => {
    const {controller, triggerTrustedEnded} = createControllerWithTracks([
      {title: 'T1', duration: 100},
      {title: 'T2', duration: 110},
      {title: 'T3', duration: 120},
      {title: 'T4', duration: 130},
      {title: 'T5', duration: 140}
    ], 0);
    vi.runAllTimers();

    controller.setShuffleSeed(42);
    controller.shuffle = true;
    controller.round = false;

    const visited = [controller.getPlayingDetails().message.mid];
    let stopped = false;
    controller.addEventListener('stop', () => {
      stopped = true;
    });

    for(let step = 0; step < 4; ++step) {
      triggerTrustedEnded();
      vi.runAllTimers();
      visited.push(controller.getPlayingDetails().message.mid);
    }

    expect(visited).toHaveLength(5);
    expect(new Set(visited).size).toBe(5);
    expect(stopped).toBe(false);

    // Cycle is complete and round=false -> ending the 5th track stops cleanly.
    triggerTrustedEnded();
    vi.runAllTimers();
    expect(stopped).toBe(true);
  });

  it('starts a fresh non-repeating shuffle cycle when round=true and supports shuffle previous()', () => {
    const {controller, triggerTrustedEnded, timeControlByMid} = createControllerWithTracks([
      {title: 'T1', duration: 100},
      {title: 'T2', duration: 110},
      {title: 'T3', duration: 120},
      {title: 'T4', duration: 130}
    ], 0);
    vi.runAllTimers();

    controller.setShuffleSeed(1337);
    controller.shuffle = true;
    controller.round = true;

    const cycle1 = [controller.getPlayingDetails().message.mid];
    for(let i = 0; i < 3; ++i) {
      triggerTrustedEnded();
      vi.runAllTimers();
      cycle1.push(controller.getPlayingDetails().message.mid);
    }
    expect(new Set(cycle1).size).toBe(4);

    // Previous walks back through shuffle history when currentTime <= 5
    const lastMid = cycle1[3];
    timeControlByMid.get(lastMid).setTime(2);
    controller.previous();
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(cycle1[2]);

    // Step forward again to end of cycle 1, then wrap into cycle 2
    controller.next();
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(lastMid);

    triggerTrustedEnded();
    vi.runAllTimers();
    const firstOfCycle2 = controller.getPlayingDetails().message.mid;
    expect(firstOfCycle2).not.toBe(lastMid);

    const cycle2 = [firstOfCycle2];
    for(let i = 0; i < 3; ++i) {
      triggerTrustedEnded();
      vi.runAllTimers();
      cycle2.push(controller.getPlayingDetails().message.mid);
    }
    expect(new Set(cycle2).size).toBe(4);
  });

  it('reverses playlist order and next/previous/onEnded traversal when reverse=true', () => {
    const {controller, triggerTrustedEnded} = createControllerWithTracks([
      {title: 'Track A', duration: 100},
      {title: 'Track B', duration: 110},
      {title: 'Track C', duration: 120}
    ], 2);
    vi.runAllTimers();

    controller.reverse = true;
    controller.round = false;

    const tracks = controller.getPlaylistTracks();
    expect(tracks.map((t) => t.title)).toEqual(['Track C', 'Track B', 'Track A']);
    expect(tracks[0]).toMatchObject({title: 'Track C', active: true});

    // next() in reverse mode moves C -> B -> A
    triggerTrustedEnded();
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(20);

    triggerTrustedEnded();
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(10);

    // previous() in reverse mode moves A -> B
    controller.previous();
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(20);

    // Enable round=true: ending at A wraps back to C
    controller.playTrackByIndex(2); // Track A (index 2 in reversed list)
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(10);

    controller.round = true;
    triggerTrustedEnded();
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(30);
  });
});

describe('Audio playlist popover UI and chat audio model wiring', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    userPreferences.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    userPreferences.clear();
    document.body.innerHTML = '';
    document.getElementById(AUDIO_PLAYLIST_STYLE_ID)?.remove();
  });

  it('toggles popover from playlist button and track title, jumps on click, toggles modes, and dismisses cleanly', () => {
    const {controller} = createControllerWithTracks([
      {title: 'Opening Theme', performer: 'Composer A', duration: 125},
      {title: 'Night Drive', performer: 'Synth B', duration: 242},
      {title: 'Finale', performer: '', duration: 64}
    ], 0);
    vi.runAllTimers();

    const openSource = vi.fn();
    const toggleActivity = vi.fn();
    const model = createChatAudioModel({
      playbackController: controller,
      openSource,
      toggleActivity
    });

    const {host, title, subtitle} = createAudioPlateHost(model);
    const playlist = attachAudioPlaylist({host, model});

    const toggleBtn = host.querySelector('[data-testid="chat-audio-playlist-toggle"]');
    const popover = host.querySelector('[data-testid="audio-playlist-popover"]');
    expect(toggleBtn).toBeTruthy();
    expect(popover).toBeTruthy();
    expect(popover.hidden).toBe(true);

    // Clicking subtitle triggers openSource
    subtitle.click();
    expect(openSource).toHaveBeenCalledTimes(1);

    // Clicking the track title toggles the popover without triggering openSource
    title.click();
    expect(popover.hidden).toBe(false);
    expect(openSource).toHaveBeenCalledTimes(1);

    // Popover renders queued tracks with title, performer, duration, and active indicator
    const rows = popover.querySelectorAll('[data-testid="audio-playlist-track"]');
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector('[data-testid="audio-playlist-track-title"]').textContent).toBe('Opening Theme');
    expect(rows[0].querySelector('[data-testid="audio-playlist-track-performer"]').textContent).toBe('Composer A');
    expect(rows[0].querySelector('[data-testid="audio-playlist-track-duration"]').textContent).toBe('2:05');
    expect(rows[0].querySelector('[data-testid="audio-playlist-active-indicator"]')).toBeTruthy();
    expect(rows[1].querySelector('[data-testid="audio-playlist-track-duration"]').textContent).toBe('4:02');
    expect(rows[2].querySelector('[data-testid="audio-playlist-track-performer"]').textContent).toBe('Unknown artist');

    // Timeupdate must NOT destroy or replace track button nodes while open
    const initialRow0 = rows[0];
    const initialRow1 = rows[1];
    controller.getPlayingDetails().media.currentTime = 12;
    controller.getPlayingDetails().media.dispatchEvent(new Event('timeupdate'));
    expect(popover.querySelectorAll('[data-testid="audio-playlist-track"]')[0]).toBe(initialRow0);

    // 1-click jump to track #2 ("Night Drive") patches active/playing state in place without destroying rows
    rows[1].click();
    vi.runAllTimers();
    expect(controller.getPlayingDetails().message.mid).toBe(20);
    const updatedRows = popover.querySelectorAll('[data-testid="audio-playlist-track"]');
    expect(updatedRows[1]).toBe(initialRow1);
    expect(updatedRows[1].classList.contains('is-active')).toBe(true);
    expect(updatedRows[1].querySelector('[data-testid="audio-playlist-active-indicator"]')).toBeTruthy();

    // Shuffle, Reverse Order, and Repeat toggle buttons inside popover
    const shuffleBtn = popover.querySelector('[data-testid="audio-playlist-shuffle"]');
    const reverseBtn = popover.querySelector('[data-testid="audio-playlist-reverse"]');
    const repeatBtn = popover.querySelector('[data-testid="audio-playlist-repeat"]');

    shuffleBtn.click();
    expect(controller.shuffle).toBe(true);
    expect(shuffleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(shuffleBtn.classList.contains('is-active')).toBe(true);

    reverseBtn.click();
    expect(controller.reverse).toBe(true);
    expect(reverseBtn.getAttribute('aria-pressed')).toBe('true');
    const reversedTitles = [...popover.querySelectorAll('[data-testid="audio-playlist-track-title"]')].map((el) => el.textContent);
    expect(reversedTitles).toEqual(['Finale', 'Night Drive', 'Opening Theme']);

    repeatBtn.click();
    expect(controller.round).toBe(true);
    expect(repeatBtn.getAttribute('aria-pressed')).toBe('true');
    repeatBtn.click();
    expect(controller.loop).toBe(true);
    repeatBtn.click();
    expect(controller.round).toBe(false);
    expect(controller.loop).toBe(false);
    expect(repeatBtn.getAttribute('aria-pressed')).toBe('false');

    // Escape closes the popover
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    expect(popover.hidden).toBe(true);

    // Re-open via playlist toggle button, then close via outside click
    toggleBtn.click();
    expect(popover.hidden).toBe(false);

    const outside = document.createElement('div');
    document.body.append(outside);
    outside.dispatchEvent(new Event('pointerdown', {bubbles: true}));
    expect(popover.hidden).toBe(true);

    // Proper cleanup on unmount
    toggleBtn.click();
    expect(popover.hidden).toBe(false);
    playlist.destroy();
    expect(host.querySelector('[data-testid="audio-playlist-popover"]')).toBeNull();
    expect(host.querySelector('[data-testid="chat-audio-playlist-toggle"]')).toBeNull();

    // Events after destroy do not throw or mutate state
    const closeSpy = vi.spyOn(model, 'closePlaylist');
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    outside.dispatchEvent(new Event('pointerdown', {bubbles: true}));
    expect(closeSpy).not.toHaveBeenCalled();

    model.dispose();
  });

  it('uses 100% --ds-* design tokens in playlist popover styles with no raw colors', () => {
    expect(AUDIO_PLAYLIST_CSS).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(AUDIO_PLAYLIST_CSS).not.toMatch(/\brgba?\s*\(/);
    const varRefs = [...AUDIO_PLAYLIST_CSS.matchAll(/var\((--[^,)]+)/g)].map((match) => match[1]);
    expect(varRefs.length).toBeGreaterThan(20);
    for(const token of varRefs) {
      expect(token.startsWith('--ds-')).toBe(true);
    }
  });
});
