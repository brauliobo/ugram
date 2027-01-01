import {getIconContent} from '@components/icon';
import toHHMMSS from '@helpers/string/toHHMMSS';
import clamp from '@helpers/number/clamp';
import backend from '@backend';
import appNavigationController from '@components/appNavigationController';

export function getPlaylistItemKey(item) {
  return `${item.peerId}:${item.mid}`;
}

export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleItems(items, rand) {
  const result = items.slice();
  for(let i = result.length - 1; i > 0; --i) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

export function getLoaderSideItems(listLoader, isNext, withOtherSide = false) {
  if(!listLoader) {
    return [];
  }
  if(isNext) {
    return typeof listLoader.getNext === 'function' ?
      listLoader.getNext(withOtherSide) :
      (listLoader.next || []);
  }
  return typeof listLoader.getPrevious === 'function' ?
    listLoader.getPrevious(withOtherSide) :
    (listLoader.previous || []);
}

export function collectRawPlaylistItems(activeLoader, fallbackMessage) {
  const raw = [];
  const seen = new Set();
  const push = (item) => {
    if(!item || item.mid === undefined) {
      return;
    }
    const key = getPlaylistItemKey(item);
    if(seen.has(key)) {
      return;
    }
    seen.add(key);
    raw.push(item);
  };
  if(activeLoader) {
    const previous = activeLoader.previous || getLoaderSideItems(activeLoader, false, false);
    const next = activeLoader.next || getLoaderSideItems(activeLoader, true, false);
    previous.forEach(push);
    if(activeLoader.current) {
      push(activeLoader.current);
    }
    next.forEach(push);
  }
  if(!raw.length && fallbackMessage) {
    push({peerId: fallbackMessage.peerId, mid: fallbackMessage.mid});
  }
  return raw;
}

export function syncShuffleCycle(shuffleState, items, currentItem, seed) {
  const keys = items.map(getPlaylistItemKey);
  if(!keys.length) {
    return null;
  }
  const keySet = new Set(keys);
  const currentKey = currentItem && currentItem.mid !== undefined ? getPlaylistItemKey(currentItem) : undefined;
  if(!shuffleState) {
    const rest = keys.filter((key) => key !== currentKey);
    const rand = createSeededRandom(seed);
    const order = currentKey && keySet.has(currentKey) ?
      [currentKey, ...shuffleItems(rest, rand)] :
      shuffleItems(rest, rand);
    return {order, cursor: 0, cycle: 0};
  }
  let nextCursor = shuffleState.cursor;
  const filtered = [];
  shuffleState.order.forEach((key, idx) => {
    if(keySet.has(key)) {
      filtered.push(key);
    } else if(idx <= nextCursor && nextCursor > 0) {
      nextCursor -= 1;
    }
  });
  const existingSet = new Set(filtered);
  const additions = keys.filter((key) => !existingSet.has(key));
  if(additions.length) {
    const rand = createSeededRandom((seed + shuffleState.cycle * 2654435761 + filtered.length) >>> 0);
    for(const key of additions) {
      const minPos = Math.min(nextCursor + 1, filtered.length);
      const pos = minPos + Math.floor(rand() * (filtered.length - minPos + 1));
      filtered.splice(pos, 0, key);
    }
  }
  shuffleState.order = filtered;
  shuffleState.cursor = clamp(nextCursor, 0, Math.max(0, filtered.length - 1));
  return shuffleState;
}

export function pinShuffleCurrent(shuffleState, target) {
  if(!shuffleState || !target) {
    return;
  }
  const key = getPlaylistItemKey(target);
  const existingIdx = shuffleState.order.indexOf(key);
  if(existingIdx === -1 || existingIdx === shuffleState.cursor) {
    return;
  }
  if(existingIdx > shuffleState.cursor) {
    shuffleState.order.splice(existingIdx, 1);
    const insertAt = Math.min(shuffleState.cursor + 1, shuffleState.order.length);
    shuffleState.order.splice(insertAt, 0, key);
    shuffleState.cursor = insertAt;
  } else {
    shuffleState.cursor = existingIdx;
  }
}

export function advanceShuffleCycle(shuffleState, items, direction, seed, allowWrap) {
  if(!shuffleState || !shuffleState.order.length || items.length <= 1) {
    return undefined;
  }
  let nextCursor = shuffleState.cursor + (direction >= 0 ? 1 : -1);
  if(nextCursor >= shuffleState.order.length) {
    if(!allowWrap) {
      return undefined;
    }
    const lastKey = shuffleState.order[shuffleState.cursor];
    shuffleState.cycle += 1;
    const rand = createSeededRandom((seed + shuffleState.cycle * 2654435761) >>> 0);
    const nextOrder = shuffleItems(items.map(getPlaylistItemKey), rand);
    if(nextOrder.length > 1 && nextOrder[0] === lastKey) {
      nextOrder[0] = nextOrder[1];
      nextOrder[1] = lastKey;
    }
    shuffleState.order = nextOrder;
    nextCursor = 0;
  } else if(nextCursor < 0) {
    if(!allowWrap) {
      return undefined;
    }
    nextCursor = shuffleState.order.length - 1;
  }
  shuffleState.cursor = nextCursor;
  const targetKey = shuffleState.order[nextCursor];
  return items.find((item) => getPlaylistItemKey(item) === targetKey);
}

export function resolvePlaylistTracks({
  items,
  activeMessage,
  playingMedia,
  isScheduled,
  getMedia,
  mediaDetails,
  getMessageByPeer,
  getMediaFromMessage
}) {
  return items.map((item, index) => {
    const media = getMedia(item.peerId, item.mid, isScheduled);
    const details = media ? mediaDetails.get(media) : undefined;
    const message = details?.message || getMessageByPeer?.(item.peerId, item.mid);
    const doc = details?.doc || (message ? getMediaFromMessage(message, true) : undefined);
    const audioAttr = backend.model.media.audioAttribute(doc);
    const isVoice = doc?.type === 'voice' || doc?.type === 'round';
    const active = activeMessage !== undefined && item.peerId === activeMessage.peerId && item.mid === activeMessage.mid;
    return {
      index,
      peerId: item.peerId,
      mid: item.mid,
      docId: doc?.id,
      title: audioAttr?.title || backend.model.media.documentName(doc) || (isVoice ? 'Voice message' : `Track ${index + 1}`),
      performer: audioAttr?.performer || '',
      duration: Number.isFinite(media?.duration) && media.duration > 0 ? media.duration : (doc?.duration || audioAttr?.duration || 0),
      isVoice,
      active,
      playing: active && !!playingMedia && !playingMedia.paused
    };
  });
}

export function jumpInActiveLoader(activeLoader, target, onCurrentMatch) {
  const match = (item) => item && item.peerId === target.peerId && item.mid === target.mid;
  if(match(activeLoader.current)) {
    onCurrentMatch(target);
    return activeLoader.current;
  }
  const previous = activeLoader.previous || [];
  const prevIdx = previous.findIndex(match);
  if(prevIdx !== -1) {
    return activeLoader.go(-(previous.length - prevIdx), true);
  }
  const next = activeLoader.next || [];
  const nextIdx = next.findIndex(match);
  if(nextIdx !== -1) {
    return activeLoader.go(nextIdx + 1, true);
  }
  return undefined;
}

export const AUDIO_PLAYLIST_STYLE_ID = 'ugram-audio-playlist-styles';

export const AUDIO_PLAYLIST_CSS = `
.pinned-audio [data-testid="chat-audio-title"] {
  cursor: pointer;
}

.pinned-audio [data-testid="chat-audio-title"]:hover {
  text-decoration: underline;
  text-underline-offset: var(--ds-space-0-5);
}

.ugram-audio-playlist-toggle.is-open {
  color: var(--ds-accent-telegram);
}

.ugram-audio-playlist-popover {
  position: absolute;
  top: calc(100% + var(--ds-space-1-5));
  inset-inline-end: var(--ds-space-2);
  width: min(var(--ds-size-360), calc(100% - var(--ds-space-4)));
  max-width: var(--ds-size-400);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-lg);
  box-shadow: var(--ds-shadow-lg);
  backdrop-filter: blur(var(--ds-blur-lg));
  z-index: var(--ds-z-menu);
  font-family: var(--ds-font-sans);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: opacity var(--ds-duration-fast) var(--ds-ease-standard), transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.ugram-audio-playlist-popover[hidden] {
  display: none;
}

.ugram-audio-playlist__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  padding: var(--ds-space-2) var(--ds-space-3);
  border-bottom: var(--ds-border-subtle-line);
  background: var(--ds-surface-subtle);
}

.ugram-audio-playlist__heading {
  display: flex;
  align-items: baseline;
  gap: var(--ds-space-1-5);
  min-width: var(--ds-space-0);
}

.ugram-audio-playlist__heading-title {
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-snug);
  color: var(--ds-text-primary);
}

.ugram-audio-playlist__count {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  color: var(--ds-text-secondary);
}

.ugram-audio-playlist__controls {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1);
  flex-shrink: 0;
}

.ugram-audio-playlist__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-control-lg);
  height: var(--ds-control-lg);
  padding: var(--ds-space-0);
  border: var(--ds-border-transparent);
  border-radius: var(--ds-radius-md);
  background: transparent;
  color: var(--ds-text-secondary);
  font-size: var(--ds-icon-md);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard), color var(--ds-duration-fast) var(--ds-ease-standard), border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.ugram-audio-playlist__action:hover {
  background: var(--ds-surface-hover);
  color: var(--ds-text-primary);
}

.ugram-audio-playlist__action:focus-visible {
  outline: none;
  box-shadow: var(--ds-ring-accent);
}

.ugram-audio-playlist__action.is-active {
  background: var(--ds-surface-accent-subtle);
  color: var(--ds-accent-telegram);
  border-color: var(--ds-border-accent-subtle);
}

.ugram-audio-playlist__action.is-active:hover {
  background: var(--ds-surface-accent-hover);
}

.ugram-audio-playlist__list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  padding: var(--ds-space-1-5);
  max-height: var(--ds-menu-list-max-height);
  overflow-y: auto;
}

.ugram-audio-playlist__item {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2-5);
  width: 100%;
  padding: var(--ds-space-1-5) var(--ds-space-2);
  border: var(--ds-border-transparent);
  border-radius: var(--ds-radius-md);
  background: transparent;
  color: var(--ds-text-primary);
  text-align: start;
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard), border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.ugram-audio-playlist__item:hover {
  background: var(--ds-surface-hover);
}

.ugram-audio-playlist__item:focus-visible {
  outline: none;
  box-shadow: var(--ds-ring-accent);
}

.ugram-audio-playlist__item.is-active {
  background: var(--ds-surface-accent-subtle);
  border-color: var(--ds-border-accent-subtle);
}

.ugram-audio-playlist__index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-6);
  height: var(--ds-space-6);
  flex-shrink: 0;
  font-size: var(--ds-text-xs);
  font-family: var(--ds-font-mono);
  color: var(--ds-text-secondary);
}

.ugram-audio-playlist__indicator {
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: var(--ds-space-0-5);
  width: var(--ds-space-4);
  height: var(--ds-space-3-5);
  color: var(--ds-accent-telegram);
}

.ugram-audio-playlist__bar {
  width: var(--ds-space-0-75);
  height: var(--ds-space-1-5);
  border-radius: var(--ds-radius-pill);
  background: currentColor;
}

.ugram-audio-playlist__indicator.is-playing .ugram-audio-playlist__bar:nth-child(1) {
  height: var(--ds-space-2-5);
}

.ugram-audio-playlist__indicator.is-playing .ugram-audio-playlist__bar:nth-child(2) {
  height: var(--ds-space-3-5);
}

.ugram-audio-playlist__indicator.is-playing .ugram-audio-playlist__bar:nth-child(3) {
  height: var(--ds-space-2);
}

.ugram-audio-playlist__meta {
  display: flex;
  flex-direction: column;
  min-width: var(--ds-space-0);
  flex: 1 1 auto;
  gap: var(--ds-space-0-5);
}

.ugram-audio-playlist__title {
  font-size: var(--ds-text-base);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-tight);
  color: var(--ds-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ugram-audio-playlist__item.is-active .ugram-audio-playlist__title {
  color: var(--ds-accent-telegram);
  font-weight: var(--ds-weight-semibold);
}

.ugram-audio-playlist__performer {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  color: var(--ds-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ugram-audio-playlist__duration {
  flex-shrink: 0;
  font-size: var(--ds-text-xs);
  font-family: var(--ds-font-mono);
  line-height: var(--ds-leading-tight);
  color: var(--ds-text-secondary);
}

.ugram-audio-playlist__empty {
  padding: var(--ds-space-4) var(--ds-space-3);
  text-align: center;
  font-size: var(--ds-text-sm);
  color: var(--ds-text-secondary);
}
`;

function ensurePlaylistStyles() {
  if(typeof document === 'undefined' || !document.head) {
    return;
  }
  if(document.getElementById(AUDIO_PLAYLIST_STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = AUDIO_PLAYLIST_STYLE_ID;
  style.textContent = AUDIO_PLAYLIST_CSS;
  document.head.append(style);
}

function createIconSpan(iconName, extraClass = '') {
  const span = document.createElement('span');
  span.className = extraClass ? `tgico ${extraClass}` : 'tgico';
  span.textContent = getIconContent(iconName);
  return span;
}

function createActionButton({testId, icon, label, onClick}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ugram-audio-playlist__action';
  button.dataset.testid = testId;
  button.setAttribute('aria-label', label);
  button.title = label;
  const iconEl = createIconSpan(icon);
  button.append(iconEl);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick(event);
  });
  return {button, iconEl};
}

function formatTrackDuration(duration) {
  const seconds = Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0;
  return toHHMMSS(seconds, false);
}

function createActiveIndicator(playing) {
  const indicator = document.createElement('span');
  indicator.className = playing ?
    'ugram-audio-playlist__indicator is-playing' :
    'ugram-audio-playlist__indicator';
  indicator.dataset.testid = 'audio-playlist-active-indicator';
  indicator.setAttribute('aria-label', playing ? 'Playing' : 'Paused');
  for(let i = 0; i < 3; ++i) {
    const bar = document.createElement('span');
    bar.className = 'ugram-audio-playlist__bar';
    indicator.append(bar);
  }
  return indicator;
}

function patchTrackRow(row, track) {
  const isActive = !!track.active;
  const isPlaying = !!track.playing;
  row.classList.toggle('is-active', isActive);
  row.dataset.trackIndex = String(track.index);
  row.setAttribute('aria-selected', isActive ? 'true' : 'false');
  if(isActive) {
    row.setAttribute('aria-current', 'true');
  } else {
    row.removeAttribute('aria-current');
  }

  const indexSlot = row.querySelector('.ugram-audio-playlist__index');
  if(indexSlot) {
    let indicator = indexSlot.querySelector('[data-testid="audio-playlist-active-indicator"]');
    if(isActive) {
      if(!indicator) {
        indicator = createActiveIndicator(isPlaying);
        indexSlot.replaceChildren(indicator);
      } else {
        indicator.classList.toggle('is-playing', isPlaying);
        indicator.setAttribute('aria-label', isPlaying ? 'Playing' : 'Paused');
      }
    } else {
      const nextIndexText = String(track.index + 1);
      if(indicator || indexSlot.textContent !== nextIndexText) {
        indexSlot.textContent = nextIndexText;
      }
    }
  }

  const durationEl = row.querySelector('[data-testid="audio-playlist-track-duration"]');
  if(durationEl) {
    const nextDuration = formatTrackDuration(track.duration);
    if(durationEl.textContent !== nextDuration) {
      durationEl.textContent = nextDuration;
    }
  }
}

function buildTrackRow(track) {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = track.active ? 'ugram-audio-playlist__item is-active' : 'ugram-audio-playlist__item';
  item.dataset.testid = 'audio-playlist-track';
  item.dataset.trackIndex = String(track.index);
  item.setAttribute('role', 'option');
  item.setAttribute('aria-selected', track.active ? 'true' : 'false');
  if(track.active) {
    item.setAttribute('aria-current', 'true');
  }

  const indexSlot = document.createElement('span');
  indexSlot.className = 'ugram-audio-playlist__index';
  if(track.active) {
    indexSlot.append(createActiveIndicator(track.playing));
  } else {
    indexSlot.textContent = String(track.index + 1);
  }

  const meta = document.createElement('span');
  meta.className = 'ugram-audio-playlist__meta';

  const titleEl = document.createElement('span');
  titleEl.className = 'ugram-audio-playlist__title';
  titleEl.dataset.testid = 'audio-playlist-track-title';
  titleEl.textContent = track.title || `Track ${track.index + 1}`;

  const performerEl = document.createElement('span');
  performerEl.className = 'ugram-audio-playlist__performer';
  performerEl.dataset.testid = 'audio-playlist-track-performer';
  performerEl.textContent = track.performer || 'Unknown artist';

  meta.append(titleEl, performerEl);

  const durationEl = document.createElement('span');
  durationEl.className = 'ugram-audio-playlist__duration';
  durationEl.dataset.testid = 'audio-playlist-track-duration';
  durationEl.textContent = formatTrackDuration(track.duration);

  item.append(indexSlot, meta, durationEl);
  return item;
}

export function attachAudioPlaylist({host, model}) {
  ensurePlaylistStyles();

  const plate = host.querySelector('[data-testid="chat-audio-plate"]') || host;
  const utilsContainer = plate.querySelector('.pinned-audio-wrapper-utils');

  const toggleButton = document.createElement('button');
  toggleButton.type = 'button';
  toggleButton.className = 'btn-icon ugram-audio-playlist-toggle';
  toggleButton.dataset.testid = 'chat-audio-playlist-toggle';
  toggleButton.setAttribute('aria-label', 'Toggle playlist');
  toggleButton.setAttribute('aria-haspopup', 'dialog');
  toggleButton.setAttribute('aria-expanded', 'false');
  toggleButton.title = 'Playlist';
  toggleButton.append(createIconSpan('list', 'button-icon'));

  if(utilsContainer) {
    const anchor = utilsContainer.querySelector('[data-testid="chat-audio-repeat"]') ||
      utilsContainer.querySelector('[data-testid="chat-audio-close"]');
    utilsContainer.insertBefore(toggleButton, anchor || null);
  } else {
    plate.append(toggleButton);
  }

  const popover = document.createElement('div');
  popover.className = 'ugram-audio-playlist-popover';
  popover.dataset.testid = 'audio-playlist-popover';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'Audio playlist');
  popover.hidden = true;

  const header = document.createElement('div');
  header.className = 'ugram-audio-playlist__header';

  const heading = document.createElement('div');
  heading.className = 'ugram-audio-playlist__heading';

  const headingTitle = document.createElement('span');
  headingTitle.className = 'ugram-audio-playlist__heading-title';
  headingTitle.textContent = 'Playlist';

  const countEl = document.createElement('span');
  countEl.className = 'ugram-audio-playlist__count';
  countEl.dataset.testid = 'audio-playlist-count';

  heading.append(headingTitle, countEl);

  const controls = document.createElement('div');
  controls.className = 'ugram-audio-playlist__controls';

  const shuffleControl = createActionButton({
    testId: 'audio-playlist-shuffle',
    icon: 'shuffle',
    label: 'Shuffle',
    onClick: () => model.toggleShuffle()
  });

  const reverseControl = createActionButton({
    testId: 'audio-playlist-reverse',
    icon: 'down_up',
    label: 'Reverse order',
    onClick: () => model.toggleReverse()
  });

  const repeatControl = createActionButton({
    testId: 'audio-playlist-repeat',
    icon: 'audio_repeat',
    label: 'Repeat',
    onClick: () => model.toggleRepeat()
  });

  const closeControl = createActionButton({
    testId: 'audio-playlist-close',
    icon: 'close',
    label: 'Close playlist',
    onClick: () => model.closePlaylist()
  });

  controls.append(
    shuffleControl.button,
    reverseControl.button,
    repeatControl.button,
    closeControl.button
  );

  header.append(heading, controls);

  const listEl = document.createElement('div');
  listEl.className = 'ugram-audio-playlist__list';
  listEl.dataset.testid = 'audio-playlist-list';
  listEl.setAttribute('role', 'listbox');
  listEl.setAttribute('aria-label', 'Queued tracks');

  popover.append(header, listEl);
  plate.append(popover);

  let currentOpen = false;
  let disposed = false;
  let unregisterEscape;
  let lastTrackIdentityKey = null;
  let lastTrackFullKey = null;
  let renderedRows = [];

  const onToggleClick = (event) => {
    event.stopPropagation();
    model.togglePlaylist();
  };

  const onPlateCaptureClick = (event) => {
    const target = event.target;
    if(!(target instanceof Element)) {
      return;
    }
    if(target.closest('[data-testid="chat-audio-title"]')) {
      event.stopPropagation();
      model.togglePlaylist();
    }
  };

  const onPopoverClick = (event) => {
    event.stopPropagation();
  };

  const onListClick = (event) => {
    const target = event.target;
    if(!(target instanceof Element)) {
      return;
    }
    const row = target.closest('[data-track-index]');
    if(!row) {
      return;
    }
    const idx = Number(row.dataset.trackIndex);
    if(Number.isInteger(idx)) {
      model.playTrackByIndex(idx);
    }
  };

  const isInsideInteractiveTarget = (target) => {
    if(!(target instanceof Node)) {
      return false;
    }
    if(popover.contains(target) || toggleButton.contains(target)) {
      return true;
    }
    if(target instanceof Element && target.closest('[data-testid="chat-audio-title"]')) {
      return true;
    }
    return false;
  };

  const onDocumentOutside = (event) => {
    if(!currentOpen || disposed) {
      return;
    }
    if(!isInsideInteractiveTarget(event.target)) {
      model.closePlaylist();
    }
  };

  const onDocumentKeydown = (event) => {
    if(!currentOpen || disposed) {
      return;
    }
    if(event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      model.closePlaylist();
      toggleButton.focus();
    }
  };

  const syncPopover = (state) => {
    if(disposed) {
      return;
    }
    const isOpen = Boolean(state.visible && state.playlistOpen);
    currentOpen = isOpen;
    unregisterEscape?.();
    unregisterEscape = undefined;
    if(isOpen && typeof appNavigationController?.registerEscapeHandler === 'function') {
      unregisterEscape = appNavigationController.registerEscapeHandler(() => {
        if(!currentOpen || disposed) {
          return true;
        }
        model.closePlaylist();
        toggleButton.focus();
        return false;
      });
    }

    toggleButton.classList.toggle('is-open', isOpen);
    toggleButton.classList.toggle('active', isOpen);
    toggleButton.classList.toggle('hide', !state.visible);
    toggleButton.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

    popover.hidden = !isOpen;
    popover.classList.toggle('is-open', isOpen);

    if(!isOpen) {
      return;
    }

    shuffleControl.button.classList.toggle('is-active', !!state.shuffleActive);
    shuffleControl.button.setAttribute('aria-pressed', state.shuffleActive ? 'true' : 'false');

    reverseControl.button.classList.toggle('is-active', !!state.reverseActive);
    reverseControl.button.setAttribute('aria-pressed', state.reverseActive ? 'true' : 'false');

    const repeatIconName = state.repeatIcon || 'audio_repeat';
    const repeatLabel = repeatIconName === 'audio_repeat_single' ?
      'Repeat one' :
      state.repeatActive ? 'Repeat all' : 'Repeat off';
    const repeatIconText = getIconContent(repeatIconName);
    if(repeatControl.iconEl.textContent !== repeatIconText) {
      repeatControl.iconEl.textContent = repeatIconText;
    }
    repeatControl.button.classList.toggle('is-active', !!state.repeatActive);
    repeatControl.button.setAttribute('aria-pressed', state.repeatActive ? 'true' : 'false');
    repeatControl.button.setAttribute('aria-label', repeatLabel);
    repeatControl.button.title = repeatLabel;

    const tracks = Array.isArray(state.playlistTracks) ? state.playlistTracks : [];
    const nextCountText = tracks.length === 1 ? '1 track' : `${tracks.length} tracks`;
    if(countEl.textContent !== nextCountText) {
      countEl.textContent = nextCountText;
    }

    const identityKey = tracks.map((track) => `${track.peerId}:${track.mid}:${track.title || ''}:${track.performer || ''}`).join('|');
    const fullKey = tracks.map((track) => `${track.peerId}:${track.mid}:${track.active ? 1 : 0}:${track.playing ? 1 : 0}:${Math.round(track.duration || 0)}:${track.title || ''}:${track.performer || ''}`).join('|');

    if(fullKey === lastTrackFullKey) {
      return;
    }

    if(tracks.length && identityKey === lastTrackIdentityKey && renderedRows.length === tracks.length) {
      for(let i = 0; i < tracks.length; ++i) {
        patchTrackRow(renderedRows[i], tracks[i]);
      }
      lastTrackFullKey = fullKey;
      return;
    }

    lastTrackIdentityKey = identityKey;
    lastTrackFullKey = fullKey;
    listEl.textContent = '';
    if(!tracks.length) {
      renderedRows = [];
      const emptyEl = document.createElement('div');
      emptyEl.className = 'ugram-audio-playlist__empty';
      emptyEl.dataset.testid = 'audio-playlist-empty';
      emptyEl.textContent = 'No queued tracks';
      listEl.append(emptyEl);
      return;
    }

    const nextRows = [];
    const fragment = document.createDocumentFragment();
    for(const track of tracks) {
      const row = buildTrackRow(track);
      nextRows.push(row);
      fragment.append(row);
    }
    renderedRows = nextRows;
    listEl.append(fragment);
  };

  toggleButton.addEventListener('click', onToggleClick);
  plate.addEventListener('click', onPlateCaptureClick, true);
  popover.addEventListener('click', onPopoverClick);
  listEl.addEventListener('click', onListClick);
  document.addEventListener('pointerdown', onDocumentOutside, true);
  document.addEventListener('click', onDocumentOutside, true);
  document.addEventListener('keydown', onDocumentKeydown, true);

  const unsubscribe = model.subscribe(syncPopover);

  return {
    toggleButton,
    popover,
    destroy() {
      if(disposed) {
        return;
      }
      disposed = true;
      currentOpen = false;
      unregisterEscape?.();
      unregisterEscape = undefined;
      unsubscribe?.();
      toggleButton.removeEventListener('click', onToggleClick);
      plate.removeEventListener('click', onPlateCaptureClick, true);
      popover.removeEventListener('click', onPopoverClick);
      listEl.removeEventListener('click', onListClick);
      document.removeEventListener('pointerdown', onDocumentOutside, true);
      document.removeEventListener('click', onDocumentOutside, true);
      document.removeEventListener('keydown', onDocumentKeydown, true);
      toggleButton.remove();
      popover.remove();
    }
  };
}
