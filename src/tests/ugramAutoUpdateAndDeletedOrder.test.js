import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({matches: false, addEventListener: () => {}, removeEventListener: () => {}});
  }
});

import BubbleGroups from '@components/chat/bubbleGroups';
import {ChatType} from '@components/chat/chatType';
import {createUgramUpdateController, isValidVersionManifest} from '@/ugram/updateManager';

describe('deleted message send order & cross-platform auto-updater', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.ugramDesktop;
    delete window.__ugramAndroidBridge;
  });

  it('keeps older restored deleted message BEFORE newer uploaded media in BubbleGroup DOM order', () => {
    const dateContainerEl = document.createElement('div');
    const stickyDate = document.createElement('div');
    stickyDate.className = 'bubble is-date';
    dateContainerEl.append(stickyDate);

    const fakeChat = {
      type: ChatType.Chat,
      peerId: 1998190488,
      isOutMessage: () => false,
      bubbles: {
        getMiddleware: () => ({create: () => ({clean: () => {}, get: () => () => true})}),
        getDateForDateContainer: () => ({dateTimestamp: 1798686000000}),
        getDateContainerByTimestamp: () => ({container: dateContainerEl, groupsLength: 0}),
        deleteEmptyDateGroups: () => {}
      }
    };

    const groups = new BubbleGroups(fakeChat);

    // 1. Newer uploaded media (mid 190607) mounts first
    const bubbleNew = document.createElement('div');
    bubbleNew.className = 'bubble';
    bubbleNew.dataset.mid = '190607';
    const msgNew = {_: 'message', id: 190607, mid: 190607, peerId: 1998190488, fromId: 1998190488, date: 1798740753, pFlags: {}};
    groups.prepareForGrouping(bubbleNew, msgNew, true);
    groups.mountUnmountGroups(Array.from(groups.groupUngrouped()));

    // 2. Older deleted message (mid 190606) arrives later when restored from deletion history
    const bubbleDeleted = document.createElement('div');
    bubbleDeleted.className = 'bubble is-ugram-deleted';
    bubbleDeleted.dataset.mid = '190606';
    const msgDeleted = {_: 'message', id: 190606, mid: 190606, peerId: 1998190488, fromId: 1998190488, date: 1798740392, pFlags: {}};
    groups.prepareForGrouping(bubbleDeleted, msgDeleted, false);
    const modified = Array.from(groups.groupUngrouped());
    // Simulate already-mounted out-of-order state before mount() self-heals
    const group = modified[0];
    group.container.append(bubbleDeleted);
    groups.getItemByBubble(bubbleDeleted).mounted = true;

    groups.mountUnmountGroups(modified);

    const domMids = Array.from(group.container.children).map((el) => el.dataset.mid);
    expect(domMids).toEqual(['190606', '190607']);
    expect(bubbleDeleted.classList.contains('is-group-first')).toBe(true);
    expect(bubbleNew.classList.contains('is-group-last')).toBe(true);
  });

  it('ignores non-JSON SPA HTML fallback responses and detects real version.json updates on web/Android/Electron', async() => {
    expect(isValidVersionManifest({commit: 'b049a11'})).toBe(true);
    expect(isValidVersionManifest('<!DOCTYPE html>')).toBe(false);
    expect(isValidVersionManifest({commit: 'not-a-hex'})).toBe(false);

    // Web: HTML response must never trigger a false-positive UPDATE button
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: {get: () => 'text/html; charset=utf-8'},
      json: async() => {
        throw new Error('not json');
      }
    });
    const onUpdateWeb = vi.fn();
    const webCtrl = createUgramUpdateController({onUpdateAvailable: onUpdateWeb});
    const htmlCheck = await webCtrl.checkForUpdate();
    expect(htmlCheck.available).toBe(false);
    expect(onUpdateWeb).not.toHaveBeenCalled();
    webCtrl.dispose();

    // Electron: delegates check & apply to window.ugramDesktop.updater
    const applyMock = vi.fn(async() => ({ok: true, action: 'relaunching', method: 'pacman'}));
    window.ugramDesktop = {
      updater: {
        check: vi.fn(async() => ({available: true, currentCommit: 'aaaaaaa', latestCommit: 'bbbbbbb', method: 'pacman'})),
        apply: applyMock
      }
    };
    const onUpdateElectron = vi.fn();
    const elCtrl = createUgramUpdateController({onUpdateAvailable: onUpdateElectron});
    const elCheck = await elCtrl.checkForUpdate();
    expect(elCheck.available).toBe(true);
    expect(onUpdateElectron).toHaveBeenCalledOnce();
    const elApply = await elCtrl.applyUpdate();
    expect(elApply.ok).toBe(true);
    expect(applyMock).toHaveBeenCalledOnce();
    elCtrl.dispose();

    // Android: compares local version.json vs remote version.json and calls bridge.installUpdate
    delete window.ugramDesktop;
    const installUpdate = vi.fn();
    window.__ugramAndroidBridge = {installUpdate};
    fetchSpy.mockImplementation(async(url) => ({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      json: async() => String(url).includes('github.io')
        ? {commit: '2222222', version: '2.2', releaseUrl: 'https://github.com/brauliobo/ugram/releases'}
        : {commit: '1111111', version: '2.2'}
    }));
    const onUpdateAndroid = vi.fn();
    const androidCtrl = createUgramUpdateController({onUpdateAvailable: onUpdateAndroid});
    const androidCheck = await androidCtrl.checkForUpdate();
    expect(androidCheck.available).toBe(true);
    expect(onUpdateAndroid).toHaveBeenCalledOnce();
    await androidCtrl.applyUpdate();
    expect(installUpdate).toHaveBeenCalledWith('https://github.com/brauliobo/ugram/releases');
    androidCtrl.dispose();
  });

  it('focuses chat input synchronously during left-drag reply reset so Android opens the keyboard', async() => {
    const {BubblesReplySwipeMixin} = await import('@components/chat/bubbles/replySwipe');
    const messageInput = document.createElement('div');
    messageInput.contentEditable = 'true';
    const focusSpy = vi.spyOn(messageInput, 'focus');
    document.body.append(messageInput);

    const container = document.createElement('div');
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.dataset.mid = '777';
    bubble.dataset.peerId = '42';
    container.append(bubble);
    document.body.append(container);

    const initReplySpy = vi.fn(async() => {});
    const ctx = {
      ...BubblesReplySwipeMixin,
      peerId: 42,
      chat: {
        peerId: 42,
        getMessage: () => ({_: 'message', id: 777, mid: 777, peerId: 42, pFlags: {}}),
        input: {
          messageInput,
          canSendPlain: () => true
        }
      },
      initReplyToMessage: initReplySpy
    };

    try {
      const controller = ctx.createReplySwipeController(container);
      controller.prepare(bubble);
      controller.move(64);
      controller.reset();

      // Focus and reply initiation MUST happen synchronously inside reset() (touchend gesture)
      expect(focusSpy).toHaveBeenCalledOnce();
      expect(initReplySpy).toHaveBeenCalledOnce();
    } finally {
      messageInput.remove();
      container.remove();
    }
  });
});
