import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
});

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getMessageByPeer: vi.fn(),
    getPeer: vi.fn(),
    getCacheContext: vi.fn(() => ({}))
  }
}));
vi.mock('@components/wrappers/photoTsx', () => ({default: () => null}));
vi.mock('@components/wrappers/videoTsx', () => ({default: () => null}));

import isCollectibleUsername from '@appManagers/utils/peers/isCollectibleUsername';
import readAudioTags from '@helpers/files/readAudioTags';
import smoothstep01 from '@helpers/number/smoothstep01';
import withTimeout from '@helpers/schedulers/withTimeout';
import {splitGraphemes} from '@lib/richTextProcessor/graphemes';
import drawGlyphMask from '@components/messageSpoilerOverlay/glyphMask';
import {getTimeForDist} from '@components/messageSpoilerOverlay/utils';
import {getRevealSource} from '@components/wrappers/mediaSpoiler';
import {
  canEditMediaWithEditor,
  canEditMessageMediaWithEditor,
  getEditMediaLangKey,
  getOpenMediaPayload,
  getSourceSize
} from '@components/chat/editMessageMedia';
import {
  ALBUM_THUMBS_DESKTOP,
  computeAlbumThumbsLayout
} from '@components/mediaViewer/albumThumbs';
import {
  getProfileHeaderStyle,
  getProfilePeerIdDetails,
  isAnonymousPhoneNumber
} from '@components/profile/profilePresentation';
import SearchListLoader from '@helpers/searchListLoader';
import {MAX_EDITABLE_VIDEO_SIZE} from '@components/mediaEditor/support';
import {mockBackend} from '@/tests/helpers/mockBackend';

/**
 * Builds a minimal valid PCM WAV file containing a RIFF LIST/INFO metadata chunk
 * (`INAM` = title, `IART` = artist) so `readAudioTags` can be exercised end-to-end
 * against the installed `mediabunny` package without binary fixture files.
 */
function createTaggedWavBlob({title, artist}) {
  const encoder = new TextEncoder();
  const makeSubchunk = (id, text) => {
    const strBytes = encoder.encode(text + '\0');
    const paddedLen = strBytes.length + (strBytes.length % 2);
    const out = new Uint8Array(8 + paddedLen);
    out.set(encoder.encode(id), 0);
    new DataView(out.buffer).setUint32(4, strBytes.length, true);
    out.set(strBytes, 8);
    return out;
  };

  const infoParts = [];
  if(title) infoParts.push(makeSubchunk('INAM', title));
  if(artist) infoParts.push(makeSubchunk('IART', artist));
  const infoSize = 4 + infoParts.reduce((sum, p) => sum + p.length, 0);
  const listChunk = new Uint8Array(8 + infoSize);
  listChunk.set(encoder.encode('LIST'), 0);
  new DataView(listChunk.buffer).setUint32(4, infoSize, true);
  listChunk.set(encoder.encode('INFO'), 8);
  let pos = 12;
  for(const part of infoParts) {
    listChunk.set(part, pos);
    pos += part.length;
  }

  // fmt chunk (PCM 16-bit mono 8000Hz)
  const fmtChunk = new Uint8Array(24);
  fmtChunk.set(encoder.encode('fmt '), 0);
  const fmtView = new DataView(fmtChunk.buffer);
  fmtView.setUint32(4, 16, true);
  fmtView.setUint16(8, 1, true); // PCM
  fmtView.setUint16(10, 1, true); // mono
  fmtView.setUint32(12, 8000, true); // sampleRate
  fmtView.setUint32(16, 16000, true); // byteRate
  fmtView.setUint16(20, 2, true); // blockAlign
  fmtView.setUint16(22, 16, true); // bitsPerSample

  // data chunk (4 silent samples)
  const dataChunk = new Uint8Array(16);
  dataChunk.set(encoder.encode('data'), 0);
  new DataView(dataChunk.buffer).setUint32(4, 8, true);

  const riffPayloadSize = 4 + fmtChunk.length + dataChunk.length + listChunk.length;
  const wav = new Uint8Array(8 + riffPayloadSize);
  wav.set(encoder.encode('RIFF'), 0);
  new DataView(wav.buffer).setUint32(4, riffPayloadSize, true);
  wav.set(encoder.encode('WAVE'), 8);
  wav.set(fmtChunk, 12);
  wav.set(dataChunk, 12 + fmtChunk.length);
  wav.set(listChunk, 12 + fmtChunk.length + dataChunk.length);
  return new Blob([wav], {type: 'audio/wav'});
}

describe('isCollectibleUsername', () => {
  it('distinguishes Fragment collectible usernames from the peer editable username', () => {
    const peer = {
      _: 'user',
      username: 'main_own',
      usernames: [
        {_: 'username', username: 'main_own', pFlags: {editable: true, active: true}},
        {_: 'username', username: 'fragment_nft', pFlags: {active: true}}
      ]
    };

    expect(isCollectibleUsername(peer, 'main_own')).toBe(false);
    expect(isCollectibleUsername(peer, 'fragment_nft')).toBe(true);
    expect(isCollectibleUsername(peer, 'other_user')).toBe(false);
  });

  it('returns false when peer has no usernames list', () => {
    expect(isCollectibleUsername({_: 'user', username: 'plain'}, 'plain')).toBe(false);
    expect(isCollectibleUsername(undefined, 'plain')).toBe(false);
  });
});

describe('readAudioTags', () => {
  it('extracts title and artist from a tagged WAV blob via mediabunny', async() => {
    const blob = createTaggedWavBlob({title: 'Midnight Signal', artist: 'Ugram Synth'});
    const tags = await readAudioTags(blob);
    expect(tags.title).toBe('Midnight Signal');
    expect(tags.performer).toBe('Ugram Synth');
    expect(tags.cover).toBeUndefined();
  });

  it('degrades cleanly to an empty object on unreadable data', async() => {
    const badBlob = new Blob([new Uint8Array([0, 1, 2, 3, 4])], {type: 'audio/mpeg'});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const tags = await readAudioTags(badBlob);
    expect(tags).toEqual({});
    warnSpy.mockRestore();
  });
});

describe('Spoiler Effect 2.0 helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes clamped smoothstep01 curve', () => {
    expect(smoothstep01(-1)).toBe(0);
    expect(smoothstep01(0)).toBe(0);
    expect(smoothstep01(0.25)).toBeCloseTo(0.15625, 5);
    expect(smoothstep01(0.5)).toBe(0.5);
    expect(smoothstep01(1)).toBe(1);
    expect(smoothstep01(2)).toBe(1);
  });

  it('bounds unresolved promises with withTimeout', async() => {
    await expect(withTimeout(Promise.resolve('fast'), 50, 'fallback')).resolves.toBe('fast');
    const never = new Promise(() => {});
    await expect(withTimeout(never, 5, 'timed-out')).resolves.toBe('timed-out');
  });

  it('scales text spoiler unwrap duration for worker dust mode', () => {
    const classic = getTimeForDist(320, false);
    const dust = getTimeForDist(320, true);
    expect(classic).toBeGreaterThanOrEqual(600);
    expect(dust).toBeCloseTo(classic * 1.7, 5);
  });

  it('keeps grapheme clusters intact when splitting', () => {
    expect(splitGraphemes('hello')).toEqual(['h', 'e', 'l', 'l', 'o']);
    expect(splitGraphemes('e\u0301')).toEqual(['e\u0301']);
    expect(splitGraphemes('👨‍👩‍👧')).toEqual(['👨‍👩‍👧']);
  });

  it('returns undefined from drawGlyphMask when OffscreenCanvas is absent or size is empty', () => {
    const el = document.createElement('div');
    const rect = {left: 0, top: 0, width: 100, height: 20};
    expect(drawGlyphMask(el, rect, 0, 20, 1)).toBeUndefined();
    expect(drawGlyphMask(el, rect, 100, 0, 1)).toBeUndefined();
  });

  it('picks the largest loaded reveal source outside the media spoiler container', () => {
    const wrapper = document.createElement('div');
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = 40;
    smallCanvas.height = 40;
    const largeCanvas = document.createElement('canvas');
    largeCanvas.width = 400;
    largeCanvas.height = 300;
    const spoiler = document.createElement('div');
    const innerThumb = document.createElement('canvas');
    innerThumb.width = 1000;
    innerThumb.height = 1000;
    spoiler.append(innerThumb);
    wrapper.append(smallCanvas, largeCanvas, spoiler);

    expect(getRevealSource(spoiler)).toBe(largeCanvas);
  });
});

describe('editMessageMedia', () => {
  const photoMessage = {
    _: 'message',
    media: {
      _: 'messageMediaPhoto',
      photo: {
        _: 'photo',
        id: '101',
        access_hash: '202',
        dc_id: 2,
        file_reference: new Uint8Array([1]),
        sizes: [
          {_: 'photoSize', type: 'm', w: 320, h: 240, size: 10000},
          {_: 'photoSize', type: 'x', w: 1280, h: 960, size: 95000}
        ]
      }
    }
  };

  const videoMessage = {
    _: 'message',
    media: {
      _: 'messageMediaDocument',
      document: {
        _: 'document',
        id: '303',
        type: 'video',
        file_name: 'clip.mp4',
        mime_type: 'video/mp4',
        size: 1024 * 1024,
        attributes: [{_: 'documentAttributeVideo', w: 640, h: 360, duration: 5, pFlags: {}}]
      }
    }
  };

  it('accepts editable photos and videos and rejects files / oversized videos', () => {
    expect(canEditMessageMediaWithEditor(photoMessage)).toBe(true);
    expect(getEditMediaLangKey(photoMessage)).toBe('EditThisPhoto');
    const photoPayload = getOpenMediaPayload(photoMessage.media);
    expect(photoPayload.mediaType).toBe('image');
    expect(photoPayload.downloadOptions.thumb.type).toBe('x');

    expect(canEditMessageMediaWithEditor(videoMessage)).toBe(true);
    expect(getEditMediaLangKey(videoMessage)).toBe('EditThisVideo');
    const videoPayload = getOpenMediaPayload(videoMessage.media);
    expect(videoPayload.mediaType).toBe('video');
    expect(videoPayload.fileName).toBe('clip.mp4');

    const oversizedVideo = {
      ...videoMessage,
      media: {
        _: 'messageMediaDocument',
        document: {...videoMessage.media.document, size: MAX_EDITABLE_VIDEO_SIZE + 1}
      }
    };
    expect(canEditMessageMediaWithEditor(oversizedVideo)).toBe(false);

    const fileMessage = {
      _: 'message',
      media: {
        _: 'messageMediaDocument',
        document: {_: 'document', id: '404', type: 'pdf', size: 1024, attributes: []}
      }
    };
    expect(canEditMessageMediaWithEditor(fileMessage)).toBe(false);
    expect(canEditMediaWithEditor(undefined)).toBe(false);
  });

  it('reads natural dimensions from image sources', () => {
    const img = document.createElement('img');
    Object.defineProperty(img, 'naturalWidth', {value: 800});
    Object.defineProperty(img, 'naturalHeight', {value: 600});
    expect(getSourceSize(img)).toEqual([800, 600]);
  });
});

describe('Album thumbs layout, header position counter, profile glow & peer IDs', () => {
  it('centers the active album thumb and widens it within bounds', () => {
    const {widths, lefts} = computeAlbumThumbsLayout([64, 120, 20], 1, ALBUM_THUMBS_DESKTOP);
    expect(widths).toEqual([34, 96, 34]);
    expect(lefts[1]).toBe(-48);
    expect(lefts[0]).toBe(-48 - ALBUM_THUMBS_DESKTOP.gapCurrent - 34);
    expect(lefts[2]).toBe(-48 + 96 + ALBUM_THUMBS_DESKTOP.gapCurrent);
  });

  it('computes 1-based media viewer search positions in both directions', async() => {
    const historyMids = [50, 40, 30, 20, 10];
    const mockManagers = ((__m) => { mockBackend({messages: {...__m.appMessagesIdsManager, ...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      appMessagesIdsManager: {
        incrementMessageId: vi.fn(async(mid, delta) => mid + delta)
      },
      appMessagesManager: {
        getHistory: vi.fn(async(params) => {
          if(params.needRealOffsetIdOffset) {
            const idx = historyMids.indexOf(params.offsetId);
            return {
              history: idx === -1 ? [] : [params.offsetId],
              count: historyMids.length,
              offsetIdOffset: idx + 1
            };
          }
          return {history: historyMids, count: historyMids.length};
        })
      }
    });

    const loader = new SearchListLoader({
      processItem: (msg) => msg,
      isInner: true
    });
    loader.managers = mockManagers;
    loader.setSearchContext({
      peerId: 123,
      inputFilter: {_: 'inputMessagesFilterPhotoVideo'}
    });
    loader.setTargets([{mid: 20, peerId: 123}], [{mid: 40, peerId: 123}], true);

    const anchorPos = await loader.loadPosition({mid: 30, peerId: 123});
    expect(anchorPos).toEqual({position: 3, count: 5});
    expect(loader.getPosition({mid: 40, peerId: 123})).toEqual({position: 4, count: 5});
    expect(loader.getPosition({mid: 20, peerId: 123})).toEqual({position: 2, count: 5});
    expect(loader.getPosition({mid: 999, peerId: 123})).toBeUndefined();

    loader.cleanup();
  });

  it('builds a radial glow gradient for collectible emoji statuses', () => {
    const collectiblePeer = {
      _: 'user',
      emoji_status: {
        _: 'emojiStatusCollectible',
        center_color: 0xffaa00,
        edge_color: 0x112233
      }
    };
    const style = getProfileHeaderStyle(collectiblePeer);
    expect(style?.background).toContain('radial-gradient(farthest-side at 50% var(--profile-avatar-center-y, 92px)');
    expect(style?.background).toContain('#ffaa00');
    expect(style?.background).toContain('#112233');

    expect(getProfileHeaderStyle({_: 'user', emoji_status: {_: 'emojiStatusEmpty'}})).toBeUndefined();
  });

  it('formats peer ID and DC ID only when showPeerIds is enabled and not a topic', () => {
    const peer = {_: 'user', id: 4242, photo: {_: 'userProfilePhoto', dc_id: 2, pFlags: {}}};
    expect(getProfilePeerIdDetails(4242, peer, undefined, {showPeerIds: false})).toBeUndefined();
    expect(getProfilePeerIdDetails(4242, peer, undefined, {showPeerIds: true, isTopic: true})).toBeUndefined();
    expect(getProfilePeerIdDetails(-100987654, peer, undefined, {showPeerIds: true})).toEqual({
      id: '100987654',
      dcId: 2
    });

    const personalPhotoPeer = {_: 'user', id: 7, photo: {_: 'userProfilePhoto', dc_id: 2, pFlags: {personal: true}}};
    const fullPeer = {profile_photo: {_: 'photo', dc_id: 4}};
    expect(getProfilePeerIdDetails(7, personalPhotoPeer, fullPeer, {showPeerIds: true})).toEqual({
      id: '7',
      dcId: 4
    });

    expect(isAnonymousPhoneNumber('88812345678')).toBe(true);
    expect(isAnonymousPhoneNumber('+888 0123 4567')).toBe(true);
    expect(isAnonymousPhoneNumber('+15551234567')).toBe(false);
  });
});
