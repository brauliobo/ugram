import {describe, expect, it} from 'vitest';
import {getTargetActionPrefs, saveTargetActionPrefs} from '@helpers/perTargetActionPrefs';
import {createForwardFooterController} from '@components/popups/forwardShareSelection';

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value))
  };
}

describe('perTargetActionPrefs & Forward footer memory', () => {
  it('remembers and restores Hide sender / Hide caption per target peer and composite target sets', () => {
    const storage = createMemoryStorage();
    saveTargetActionPrefs('forward', -1001, {dropAuthor: true, dropCaptions: false}, {storage});

    expect(getTargetActionPrefs('forward', -1001, {storage})).toEqual({
      dropAuthor: true,
      dropCaptions: false
    });
    expect(getTargetActionPrefs('forward', -2002, {storage})).toBeNull();

    // Composite target key stores both composite and individual peer prefs
    saveTargetActionPrefs('forward', [-3003, -2002], {dropAuthor: true, dropCaptions: true}, {storage});
    expect(getTargetActionPrefs('forward', [-2002, -3003], {storage})).toEqual({
      dropAuthor: true,
      dropCaptions: true
    });
    expect(getTargetActionPrefs('forward', -2002, {storage})).toEqual({
      dropAuthor: true,
      dropCaptions: true
    });
  });

  it('auto-restores remembered Hide sender when selecting a previously forwarded channel in Forward popup', () => {
    const storage = createMemoryStorage();

    // First forward session: select channel -1001 and toggle Hide sender ON
    const first = createForwardFooterController({
      canCopyLink: false,
      copyLink: () => {},
      getStarsAmountByPeer: () => null,
      maxMessageLength: 4096,
      messageCount: 1,
      send: () => {},
      setSendButton: () => {},
      storage
    });
    first.setSelectedPeerIds([-1001]);
    expect(first.getSnapshot().dropAuthor).toBe(false);
    first.setDropAuthor(true);
    expect(first.getForwardParams()).toEqual({dropAuthor: true});

    // Second forward session: selecting -1001 automatically restores Hide sender = true;
    // selecting an unseen channel -9999 falls back to default (false).
    const second = createForwardFooterController({
      canCopyLink: false,
      copyLink: () => {},
      getStarsAmountByPeer: () => null,
      maxMessageLength: 4096,
      messageCount: 1,
      send: () => {},
      setSendButton: () => {},
      storage
    });
    second.setSelectedPeerIds([-1001]);
    expect(second.getSnapshot().dropAuthor).toBe(true);
    expect(second.getForwardParams()).toEqual({dropAuthor: true});

    second.setSelectedPeerIds([-9999]);
    expect(second.getSnapshot().dropAuthor).toBe(false);
  });
});
