import {describe, expect, it} from 'vitest';
import {ProfileTabKind, WebFileKind} from '@backend/model';
import model from './index.js';

describe('telegram model: W7 additions', () => {
  it('maps profileTab kinds and builds profileTab inputs', () => {
    expect(model.peer.profileTabKind({_: 'profileTabPosts'})).toBe(ProfileTabKind.POSTS);
    expect(model.peer.profileTabKind({_: 'profileTabMedia'})).toBe(ProfileTabKind.MEDIA);
    expect(model.peer.profileTabKind({_: 'profileTabGifs'})).toBe(ProfileTabKind.GIFS);
    expect(model.peer.profileTabKind(undefined)).toBe(ProfileTabKind.UNKNOWN);

    expect(model.input.profileTab(ProfileTabKind.POSTS)).toEqual({_: 'profileTabPosts'});
    expect(model.input.profileTab(ProfileTabKind.LINKS)).toEqual({_: 'profileTabLinks'});
    expect(() => model.input.profileTab('bogus')).toThrow();
  });

  it('reads dialog.isClosed, call.isJoinMuted, call.isParticipantLeft, and media.audioAttribute', () => {
    expect(model.dialog.isClosed({pFlags: {closed: true}})).toBe(true);
    expect(model.dialog.isClosed({pFlags: {}})).toBe(false);
    expect(model.call.isJoinMuted({pFlags: {join_muted: true}})).toBe(true);
    expect(model.call.isJoinMuted({})).toBe(false);
    expect(model.call.isParticipantLeft({pFlags: {left: true}})).toBe(true);
    expect(model.call.isParticipantLeft({})).toBe(false);

    const attr = {_: 'documentAttributeAudio', title: 'Song', performer: 'Artist', waveform: new Uint8Array([1, 2])};
    expect(model.media.audioAttribute({_: 'document', attributes: [attr]})).toBe(attr);
    expect(model.media.audioAttribute({_: 'document', attributes: []})).toBeUndefined();
  });

  it('builds searchCounter, dialogPlaceholder, webPagePreview, and url webFileLocation', () => {
    const filter = {_: 'inputMessagesFilterPhotos'};
    expect(model.input.searchCounter(filter, 5)).toEqual({
      _: 'messages.searchCounter',
      pFlags: {},
      filter,
      count: 5
    });
    expect(model.input.dialogPlaceholder(123)).toEqual({_: 'dialog', peerId: 123});
    expect(model.input.dialogPlaceholder(123, {pFlags: {}})).toEqual({_: 'dialog', peerId: 123, pFlags: {}});
    expect(model.input.webPagePreview({
      url: 'https://example.com',
      displayUrl: 'example.com',
      description: 'desc'
    })).toEqual({
      _: 'webPage',
      pFlags: {},
      url: 'https://example.com',
      display_url: 'example.com',
      id: '',
      hash: 0,
      description: 'desc'
    });
    expect(model.input.webFileLocation({
      kind: WebFileKind.URL,
      url: 'web-app-ext:https://example.com/a.bin',
      accessHash: ''
    })).toEqual({
      _: 'inputWebFileLocation',
      url: 'web-app-ext:https://example.com/a.bin',
      access_hash: ''
    });
  });
});
