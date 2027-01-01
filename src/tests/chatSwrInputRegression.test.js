import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  window.matchMedia = () => ({matches: false});
});

vi.mock('@lib/apiManagerProxy', () => ({
  default: new Proxy({}, {get: () => vi.fn()})
}));

import {createFullPeersStore, getFullPeerAccessor} from '@stores/fullPeers';
import {getGlobalPrivacyAccessor, getPeerSettingsAccessor, getScheduledMessagesAccessor} from '@stores/chatQueries';
import {createSwrStore} from '@stores/swr';
import I18n from '@lib/langPack';
import ChatInput from '@components/chat/input';

describe('Chat SWR and ChatInput regression coverage', () => {
  it('exposes callable request() on SWR accessors and store.request()', async() => {
    const getProfile = vi.fn((peerId, fresh) => Promise.resolve({_: 'userFull', id: peerId, fresh}));
    const store = createFullPeersStore({
      clearInterval,
      clearTimeout,
      getProfile,
      now: Date.now,
      setInterval,
      setTimeout,
      subscribe: () => {},
      ttl: 1_000
    });

    const accessor = store.getAccessor(101);
    expect(typeof accessor.request).toBe('function');
    await expect(accessor.request(false)).resolves.toEqual({_: 'userFull', id: 101, fresh: false});
    expect(store.getCached(101)).toEqual({_: 'userFull', id: 101, fresh: false});
    expect(getProfile).toHaveBeenCalledWith(101, false);

    // Live singleton accessors also expose request()
    expect(typeof getFullPeerAccessor(1).request).toBe('function');
    expect(typeof getGlobalPrivacyAccessor().request).toBe('function');
    expect(typeof getScheduledMessagesAccessor(1).request).toBe('function');
    expect(typeof getPeerSettingsAccessor(1).request).toBe('function');
  });

  it('deduplicates concurrent store.request() and accessor.request() calls', async() => {
    let resolveFetch;
    const get = vi.fn(() => new Promise((done) => {
      resolveFetch = done;
    }));
    const store = createSwrStore({
      get,
      key: (id) => id,
      now: Date.now,
      subscribe: () => {}
    });

    const p1 = store.request(7, undefined);
    const p2 = store.getAccessor(7).request(undefined);
    expect(p1).toBe(p2);
    expect(get).toHaveBeenCalledTimes(1);
    resolveFetch({ok: true});
    await expect(p1).resolves.toEqual({ok: true});
  });

  it('uses store.request() instead of get*Accessor(...).request() across chat and appImManager', () => {
    const files = [
      'src/components/chat/sendAs.js',
      'src/components/chat/requests.js',
      'src/components/chat/removeFee.js',
      'src/components/chat/actions.js',
      'src/components/chat/bubbles.js',
      'src/lib/appImManager.js'
    ];
    for(const file of files) {
      const source = readFileSync(resolve(file), 'utf8');
      expect(source, `${file} should not call get*Accessor(...).request()`).not.toMatch(/get\w*Accessor\([^)]*\)\.request\(/);
    }
  });

  it('guards ChatInput.updateMessageInputPlaceholder against undefined params', () => {
    const placeholder = document.createElement('span');
    const compareAndUpdateBool = vi.fn(() => true);
    I18n.weakMap.set(placeholder, {
      args: [],
      compareAndUpdateBool,
      key: 'Message'
    });
    const set = vi.fn();
    const fakeInput = {
      inputState: {set},
      messageInputField: {placeholder}
    };

    expect(() => ChatInput.prototype.updateMessageInputPlaceholder.call(fakeInput, undefined)).not.toThrow();
    expect(() => ChatInput.prototype.updateMessageInputPlaceholder.call(fakeInput, null)).not.toThrow();
    expect(compareAndUpdateBool).not.toHaveBeenCalled();

    const starsEl = document.createElement('span');
    const prev = ChatInput.prototype.updateMessageInputPlaceholder.call(fakeInput, {
      args: ['x'],
      inputStarsCountEl: starsEl,
      key: 'Comment'
    });
    expect(prev).toEqual({oldArgs: [], oldKey: 'Message'});
    expect(compareAndUpdateBool).toHaveBeenCalledWith({args: ['x'], key: 'Comment'});
    expect(set).toHaveBeenCalledWith({inputStarsCountEl: starsEl});
  });

  it('guards ChatInput.updateBotCommands when fullPeer is not cached yet', () => {
    const botCommandsView = document.createElement('div');
    const botCommandsIcon = document.createElement('div');
    const botCommandsToggle = document.createElement('div');
    const updateBotCommandsToggle = vi.fn();
    const fakeInput = {
      botCommandsIcon,
      botCommandsToggle,
      botCommandsView,
      updateBotCommandsToggle
    };

    expect(() => ChatInput.prototype.updateBotCommands.call(fakeInput, undefined, true)).not.toThrow();
    expect(fakeInput.hasBotCommands).toBe(false);
    expect(fakeInput.botMenuButton).toBeUndefined();
    expect(updateBotCommandsToggle).toHaveBeenCalledWith(true);
  });

  it('imports noop in input.js, Icon in starGiftNative.js, and uses story in bubbles.js story mention', () => {
    const inputSource = readFileSync(resolve('src/components/chat/input.js'), 'utf8');
    expect(inputSource).toContain("import noop from '@helpers/noop';");

    const starGiftSource = readFileSync(resolve('src/components/chat/bubbles/starGiftNative.js'), 'utf8');
    expect(starGiftSource).toContain("import Icon from '@components/icon';");

    const bubblesSource = [
      readFileSync(resolve('src/components/chat/bubbles.js'), 'utf8'),
      readFileSync(resolve('src/components/chat/bubbles/renderService.js'), 'utf8')
    ].join('\n');
    expect(bubblesSource).not.toContain('callbackify(result.result, (storyItem)');
    expect(bubblesSource).toContain('callbackify(story, (storyItem)');
  });
});
