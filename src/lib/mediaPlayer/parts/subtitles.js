import ButtonMenuToggle from '@components/buttonMenuToggle';
import {ObjectURLScope} from '@helpers/objectUrl';

const SRT_TIMESTAMP_LINE_RE = /^(\d{1,2}:)?(\d{2}:\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}:)?(\d{2}:\d{2})[,.](\d{3})(.*)$/;
const ASS_OVERRIDE_TAG_RE = /\{\\[^}]+\}/g;
const SUBTITLE_EXTENSION_RE = /\.(?:srt|vtt)$/i;
const VALID_NATIVE_KINDS = new Set(['', 'subtitles', 'captions']);

function stripBomAndNormalizeNewlines(text) {
  return String(text ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

export function isWebVtt(content) {
  const normalized = stripBomAndNormalizeNewlines(content).trimStart();
  return /^WEBVTT(?:[ \t\n]|$)/.test(normalized);
}

export function convertSrtToVtt(srtText) {
  const normalized = stripBomAndNormalizeNewlines(srtText);
  if(!normalized.trim()) {
    return 'WEBVTT\n\n';
  }
  if(isWebVtt(normalized)) {
    return normalized.endsWith('\n') ? normalized : `${normalized}\n`;
  }

  const blocks = normalized.split(/\n{2,}/);
  const cues = [];

  for(const rawBlock of blocks) {
    const lines = rawBlock.split('\n').map((line) => line.trimEnd()).filter((line, idx, arr) => {
      if(line !== '') {
        return true;
      }
      return idx > 0 && idx < arr.length - 1;
    });
    if(!lines.length) {
      continue;
    }

    let startIndex = 0;
    if(/^\d+$/.test(lines[0].trim()) && lines.length > 1 && lines[1].includes('-->')) {
      startIndex = 1;
    }

    const timingLine = lines[startIndex]?.trim();
    const match = timingLine?.match(SRT_TIMESTAMP_LINE_RE);
    if(!match) {
      continue;
    }

    const startHour = match[1] ? match[1].padStart(3, '0') : '00:';
    const endHour = match[4] ? match[4].padStart(3, '0') : '00:';
    const settings = match[7] || '';
    const vttTiming = `${startHour}${match[2]}.${match[3]} --> ${endHour}${match[5]}.${match[6]}${settings}`;
    const payload = lines.slice(startIndex + 1).map((line) => line.replace(ASS_OVERRIDE_TAG_RE, ''));
    cues.push([vttTiming, ...payload].join('\n'));
  }

  if(!cues.length) {
    return 'WEBVTT\n\n';
  }
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

export function normalizeSubtitleToVtt(content) {
  const normalized = stripBomAndNormalizeNewlines(content);
  if(isWebVtt(normalized)) {
    return normalized.endsWith('\n') ? normalized : `${normalized}\n`;
  }
  return convertSrtToVtt(normalized);
}

export function deriveTrackLabel({label, fileName, fallbackIndex = 1} = {}) {
  if(typeof label === 'string' && label.trim()) {
    return label.trim();
  }
  if(typeof fileName === 'string' && fileName.trim()) {
    const stripped = fileName.trim().replace(SUBTITLE_EXTENSION_RE, '');
    if(stripped) {
      return stripped;
    }
  }
  return `Subtitle ${fallbackIndex}`;
}

function readBlobAsText(blob) {
  if(typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read subtitle file'));
    reader.readAsText(blob);
  });
}

function getNativeTextTracks(video, externalTracks) {
  const trackList = video?.textTracks;
  if(!trackList || typeof trackList.length !== 'number') {
    return [];
  }
  const externalTextTracks = new Set(externalTracks.map((entry) => entry.trackEl?.track).filter(Boolean));
  const result = [];
  for(let i = 0; i < trackList.length; ++i) {
    const track = trackList[i];
    if(!track || externalTextTracks.has(track)) {
      continue;
    }
    const kind = track.kind || '';
    if(!VALID_NATIVE_KINDS.has(kind)) {
      continue;
    }
    const label = track.label || (track.language ? track.language.toUpperCase() : `Track ${i + 1}`);
    result.push({
      id: `native-${i}`,
      index: i,
      label,
      srclang: track.language || '',
      kind: kind || 'subtitles',
      external: false,
      nativeTrack: track
    });
  }
  return result;
}

export function createSubtitlesController({video, onChange} = {}) {
  const urlScope = new ObjectURLScope();
  const externalTracks = [];
  let nextTrackId = 1;
  let activeTrackId = null;
  let disposed = false;

  const emitChange = () => {
    onChange?.(getState());
  };

  const syncInitialNativeSelection = () => {
    const nativeTracks = getNativeTextTracks(video, externalTracks);
    const showing = nativeTracks.find((entry) => entry.nativeTrack.mode === 'showing');
    if(showing) {
      activeTrackId = showing.id;
    }
  };

  syncInitialNativeSelection();

  const onTextTracksChanged = () => {
    if(disposed) {
      return;
    }
    const tracks = getTracks();
    if(activeTrackId && !tracks.some((track) => track.id === activeTrackId)) {
      activeTrackId = null;
    }
    emitChange();
  };

  const textTracksTarget = video?.textTracks;
  if(textTracksTarget && typeof textTracksTarget.addEventListener === 'function') {
    textTracksTarget.addEventListener('addtrack', onTextTracksChanged);
    textTracksTarget.addEventListener('removetrack', onTextTracksChanged);
    textTracksTarget.addEventListener('change', onTextTracksChanged);
  }

  function getTracks() {
    const nativeEntries = getNativeTextTracks(video, externalTracks).map((entry) => ({
      id: entry.id,
      label: entry.label,
      srclang: entry.srclang,
      kind: entry.kind,
      external: false,
      active: activeTrackId === entry.id
    }));
    const externalEntries = externalTracks.map((entry) => ({
      id: entry.id,
      label: entry.label,
      srclang: entry.srclang,
      kind: entry.kind,
      external: true,
      url: entry.url,
      trackEl: entry.trackEl,
      active: activeTrackId === entry.id
    }));
    return [...nativeEntries, ...externalEntries];
  }

  function getActiveTrackId() {
    return activeTrackId;
  }

  function getState() {
    const tracks = getTracks();
    return {
      tracks,
      activeTrackId,
      enabled: activeTrackId !== null
    };
  }

  function selectTrack(id) {
    if(disposed) {
      return null;
    }
    const resolvedId = id === 'off' || !id ? null : id;
    const nativeEntries = getNativeTextTracks(video, externalTracks);
    const matchedNative = resolvedId ? nativeEntries.find((entry) => entry.id === resolvedId) : undefined;
    const matchedExternal = resolvedId ? externalTracks.find((entry) => entry.id === resolvedId) : undefined;

    activeTrackId = matchedNative ? matchedNative.id : (matchedExternal ? matchedExternal.id : null);

    for(const entry of nativeEntries) {
      entry.nativeTrack.mode = entry.id === activeTrackId ? 'showing' : 'disabled';
    }

    for(const entry of externalTracks) {
      const isSelected = entry.id === activeTrackId;
      entry.trackEl.default = isSelected;
      entry.trackEl.dataset.active = isSelected ? 'true' : 'false';
      if(entry.trackEl.track) {
        entry.trackEl.track.mode = isSelected ? 'showing' : 'disabled';
      }
    }

    emitChange();
    return activeTrackId;
  }

  function addExternalTrack({label, srclang = '', content = '', fileName = '', activate = true} = {}) {
    if(disposed || !video) {
      return null;
    }
    const id = `ext-${nextTrackId++}`;
    const resolvedLabel = deriveTrackLabel({
      label,
      fileName,
      fallbackIndex: externalTracks.length + 1
    });
    const vtt = normalizeSubtitleToVtt(content);
    const blob = new Blob([vtt], {type: 'text/vtt;charset=utf-8'});
    const url = urlScope.create(blob);
    const doc = video.ownerDocument || document;
    const trackEl = doc.createElement('track');
    trackEl.kind = 'subtitles';
    trackEl.label = resolvedLabel;
    if(srclang) {
      trackEl.srclang = srclang;
    }
    trackEl.src = url;
    trackEl.dataset.ugramSubtitleId = id;
    trackEl.dataset.active = 'false';
    video.append(trackEl);

    const entry = {
      id,
      label: resolvedLabel,
      srclang,
      kind: 'subtitles',
      external: true,
      url,
      trackEl,
      vtt
    };
    externalTracks.push(entry);

    if(activate) {
      selectTrack(id);
    } else {
      if(trackEl.track) {
        trackEl.track.mode = 'disabled';
      }
      emitChange();
    }

    return entry;
  }

  async function loadFromFile(file, options = {}) {
    if(disposed || !file) {
      return null;
    }
    const content = await readBlobAsText(file);
    if(disposed) {
      return null;
    }
    return addExternalTrack({
      label: options.label,
      srclang: options.srclang,
      content,
      fileName: file.name || options.fileName || '',
      activate: options.activate ?? true
    });
  }

  function removeExternalTrack(id) {
    const idx = externalTracks.findIndex((entry) => entry.id === id);
    if(idx === -1) {
      return false;
    }
    const [entry] = externalTracks.splice(idx, 1);
    entry.trackEl.remove();
    urlScope.release(entry.url);
    if(activeTrackId === id) {
      activeTrackId = null;
    }
    emitChange();
    return true;
  }

  function dispose() {
    if(disposed) {
      return;
    }
    disposed = true;
    if(textTracksTarget && typeof textTracksTarget.removeEventListener === 'function') {
      textTracksTarget.removeEventListener('addtrack', onTextTracksChanged);
      textTracksTarget.removeEventListener('removetrack', onTextTracksChanged);
      textTracksTarget.removeEventListener('change', onTextTracksChanged);
    }
    for(const entry of externalTracks) {
      entry.trackEl.remove();
    }
    externalTracks.length = 0;
    urlScope.dispose();
    activeTrackId = null;
  }

  return {
    addExternalTrack,
    loadFromFile,
    removeExternalTrack,
    getTracks,
    getActiveTrackId,
    getState,
    selectTrack,
    dispose
  };
}

export function createSubtitlesButton({player, controller}) {
  const doc = player.video?.ownerDocument || document;
  const fileInput = doc.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.srt,.vtt,text/vtt,application/x-subrip';
  fileInput.style.display = 'none';
  fileInput.setAttribute('data-testid', 'video-subtitles-file-input');

  const onFileChange = () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if(file) {
      void controller.loadFromFile(file);
    }
  };
  fileInput.addEventListener('change', onFileChange);

  const openFilePicker = () => {
    fileInput.click();
  };

  const buttons = [];
  const rebuildMenuButtons = () => {
    const {tracks, activeTrackId} = controller.getState();
    buttons.splice(0, buttons.length, {
      icon: activeTrackId === null ? 'check' : undefined,
      emptyIcon: activeTrackId !== null,
      regularText: 'Off',
      className: 'ckin__subtitles-option-off',
      onClick: () => {
        controller.selectTrack(null);
      }
    }, ...tracks.map((track) => ({
      icon: activeTrackId === track.id ? 'check' : undefined,
      emptyIcon: activeTrackId !== track.id,
      regularText: track.label,
      className: 'ckin__subtitles-option-track',
      onClick: () => {
        controller.selectTrack(track.id);
      }
    })), {
      icon: 'add',
      regularText: 'Load Subtitle (.srt / .vtt)',
      className: 'ckin__subtitles-option-load',
      separator: true,
      onClick: () => {
        openFilePicker();
      }
    });
  };

  rebuildMenuButtons();

  let lockedByMenu = false;
  let lastMenuEl;
  const button = ButtonMenuToggle({
    direction: 'top-left',
    icon: 'captiondown',
    buttons,
    listenerSetter: player.listenerSetter,
    buttonOptions: {
      noRipple: true
    },
    onOpenBefore: () => {
      if(lastMenuEl && !lastMenuEl.classList.contains('active')) {
        lastMenuEl.remove();
        lastMenuEl = undefined;
      }
      rebuildMenuButtons();
    },
    onOpen: (_e, menuEl) => {
      lastMenuEl = menuEl;
      player.onMenuToggle?.(true);
      if(player.controlsLocked !== false) {
        lockedByMenu = true;
        player.lockControls(true);
      }
    },
    onClose: () => {
      player.onMenuToggle?.(false);
      if(lockedByMenu) {
        lockedByMenu = false;
        player.lockControls(undefined);
      }
    }
  });

  button.classList.add(`${player.skin}__button`, 'ckin__subtitles-btn');
  button.setAttribute('data-testid', 'video-subtitles-toggle');
  button.setAttribute('aria-label', 'Subtitles');
  button.setAttribute('title', 'Subtitles');

  const syncButtonState = () => {
    const {enabled} = controller.getState();
    button.classList.toggle('is-active', enabled);
    button.dataset.active = enabled ? 'true' : 'false';
    button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  };
  syncButtonState();

  player.wrapper?.append(fileInput);

  return {
    element: button,
    fileInput,
    controller,
    openFilePicker,
    syncButtonState,
    dispose() {
      fileInput.removeEventListener('change', onFileChange);
      fileInput.remove();
      button.remove();
    }
  };
}
