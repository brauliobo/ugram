import {describe, expect, it, vi} from 'vitest';

vi.mock('@components/wrappers/photo', () => ({default: vi.fn()}));
vi.mock('@components/wrappers/mediaSpoiler', () => ({default: vi.fn()}));
vi.mock('@lib/apiManagerProxy', () => ({default: {getCacheContext: vi.fn(() => ({url: ''}))}}));
vi.mock('@components/icon', () => ({
  default: (name, cls) => {
    const el = document.createElement('span');
    el.className = cls || '';
    el.dataset.icon = name;
    return el;
  }
}));

import {buildDialogSubtitleMedia, classifyDialogSubtitleMediaKind} from '@lib/appDialogsManager/dialogSubtitleMedia';

describe('dialogSubtitleMedia', () => {
  const iconImpl = (name, cls) => {
    const el = document.createElement('span');
    el.className = cls || '';
    el.dataset.icon = name;
    return el;
  };

  it('classifies photo, video, gif, round, audio, voice, sticker, and document media', () => {
    expect(classifyDialogSubtitleMediaKind({}, {_: 'photo'})).toBe('photo');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', type: 'video'})).toBe('video');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', mime_type: 'video/mp4'})).toBe('video');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', type: 'round'})).toBe('round');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', type: 'gif'})).toBe('gif');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', type: 'audio'})).toBe('audio');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', type: 'voice'})).toBe('voice');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', type: 'sticker'})).toBe('sticker');
    expect(classifyDialogSubtitleMediaKind({}, {_: 'document', mime_type: 'application/pdf'})).toBe('document');
  });

  it('renders a real thumbnail + play icon and suppresses media label text for videos with thumbs or video_cover', async() => {
    const wrapPhotoImpl = vi.fn(({container}) => {
      const img = document.createElement('img');
      img.className = 'media-photo';
      container.append(img);
      return Promise.resolve();
    });
    const lastMessage = {
      _: 'message',
      message: 'Os 4 melhores suplementos',
      media: {
        _: 'messageMediaDocument',
        video_cover: {
          _: 'photo',
          sizes: [{_: 'photoSize', type: 'm', w: 320, h: 180}]
        },
        document: {
          _: 'document',
          type: 'video',
          mime_type: 'video/mp4'
        }
      }
    };
    const res = buildDialogSubtitleMedia({lastMessage, wrapPhotoImpl, iconImpl});
    expect(res.withoutMediaType).toBe(true);
    expect(res.mediaParts).toHaveLength(1);
    const el = await res.mediaParts[0];
    expect(el.classList.contains('dialog-subtitle-media')).toBe(true);
    expect(el.classList.contains('is-fallback')).toBe(false);
    expect(el.querySelector('[data-icon="play"]')).toBeTruthy();
    expect(wrapPhotoImpl).toHaveBeenCalledOnce();
  });

  it('renders a fallback thumbnail icon badge and suppresses Video/Audio/Photo text when no server thumb exists', () => {
    const videoMsg = {
      _: 'message',
      message: 'Caption text',
      media: {
        _: 'messageMediaDocument',
        document: {_: 'document', type: 'video', mime_type: 'video/mp4'}
      }
    };
    const videoRes = buildDialogSubtitleMedia({lastMessage: videoMsg, iconImpl});
    expect(videoRes.withoutMediaType).toBe(true);
    expect(videoRes.mediaContainer.classList.contains('is-fallback')).toBe(true);
    expect(videoRes.mediaContainer.querySelector('[data-icon="play"]')).toBeTruthy();

    const audioMsg = {
      _: 'message',
      message: '',
      media: {
        _: 'messageMediaDocument',
        document: {_: 'document', type: 'audio', mime_type: 'audio/mpeg'}
      }
    };
    const audioRes = buildDialogSubtitleMedia({lastMessage: audioMsg, iconImpl});
    expect(audioRes.withoutMediaType).toBe(true);
    expect(audioRes.mediaContainer.querySelector('[data-icon="music"]')).toBeTruthy();

    const voiceMsg = {
      _: 'message',
      message: '',
      media: {
        _: 'messageMediaDocument',
        document: {_: 'document', type: 'voice'}
      }
    };
    const voiceRes = buildDialogSubtitleMedia({lastMessage: voiceMsg, iconImpl});
    expect(voiceRes.withoutMediaType).toBe(true);
    expect(voiceRes.mediaContainer.querySelector('[data-icon="microphone"]')).toBeTruthy();
  });

  it('uses photoStrippedSize fallback thumbnails instead of dropping them', () => {
    const wrapPhotoImpl = vi.fn(() => Promise.resolve());
    const photoMsg = {
      _: 'message',
      message: '',
      media: {
        _: 'messageMediaPhoto',
        photo: {
          _: 'photo',
          sizes: [{_: 'photoStrippedSize', type: 'i', bytes: new Uint8Array([1, 2, 3])}]
        }
      }
    };
    const res = buildDialogSubtitleMedia({lastMessage: photoMsg, wrapPhotoImpl, iconImpl});
    expect(res.withoutMediaType).toBe(true);
    expect(wrapPhotoImpl).toHaveBeenCalledOnce();
    expect(res.mediaContainer.classList.contains('is-fallback')).toBe(false);
  });

  it('upgrades a thumbless video badge to a real video frame thumbnail when frame extraction resolves', async() => {
    const videoMsg = {
      _: 'message',
      message: 'Os 4 melhores suplementos',
      media: {
        _: 'messageMediaDocument',
        document: {_: 'document', id: '5017213471851284987', type: 'video', mime_type: 'video/mp4'}
      }
    };
    const res = buildDialogSubtitleMedia({
      lastMessage: videoMsg,
      iconImpl,
      middleware: () => true,
      extractVideoFrameImpl: async() => 'data:image/jpeg;base64,abc123'
    });
    expect(res.mediaContainer.classList.contains('is-fallback')).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(res.mediaContainer.classList.contains('is-fallback')).toBe(false);
    expect(res.mediaContainer.querySelector('img.media-photo')?.src).toContain('data:image/jpeg;base64,abc123');
    expect(res.mediaContainer.querySelector('[data-icon="play"]')).toBeTruthy();
  });
});
