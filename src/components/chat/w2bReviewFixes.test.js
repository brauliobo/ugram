import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    });
  }
});

import '@helpers/peerIdPolyfill';
import backend from '@backend';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {showUgramMessageHistoryPopup} from '@components/chat/ugramHistory';
import {buildMessageButtons} from '@components/chat/contextMenu/buttons';
import {topbarActionMethods} from '@components/chat/topbar/actions';
import {ChatType} from '@components/chat/chatType';
import Chat from '@components/chat/chat';
import {actionMethods} from '@components/chat/chat/actions';
import {reconcileDialog} from '@stores/dialogs';
import PopupElement from '@components/popups';

afterEach(() => {
  vi.restoreAllMocks();
  PopupElement.POPUPS.slice().forEach((popup) => popup.forceHide?.());
});

describe('W2b review bug regressions (real callers)', () => {
  it('1. showUgramMessageHistoryPopup passes (peerId, mid) to backend.history.getMessageHistory without shifted managers arg', async() => {
    const getMessageHistory = vi.fn().mockResolvedValue([]);
    mockBackend({history: {getMessageHistory}});

    showUgramMessageHistoryPopup({peerId: -100, mid: 77});
    await Promise.resolve();

    expect(getMessageHistory).toHaveBeenCalledWith(-100, 77);
  });

  it('2. contextMenu Edit button hides on accepted or rejected suggested posts and shows on pending ones', async() => {
    mockBackend({messages: {canEditMessage: vi.fn().mockResolvedValue(false)}});
    const makeCtx = (suggestedPostFlags) => ({
      chat: {
        type: ChatType.Chat,
        input: {messageInput: document.createElement('div')},
        selection: {isSelecting: false},
        bubbles: {canForward: () => false, lazyLoadQueue: {queueId: 0}},
        canSend: () => true,
        peerTranslation: {enabled: () => false},
        isMonoforum: false
      },
      message: {
        _: 'message',
        peerId: -100,
        mid: 10,
        pFlags: {out: true},
        suggested_post: {_: 'suggestedPost', pFlags: suggestedPostFlags}
      },
      peerId: -100,
      messagePeerId: -100,
      mid: 10,
      onFaveStickerClick: vi.fn()
    });

    const findEditBtn = (ctx) => buildMessageButtons(ctx).find((b) => b.text === 'Edit');

    expect(await findEditBtn(makeCtx({})).verify()).toBe(true);
    expect(await findEditBtn(makeCtx({accepted: true})).verify()).toBe(false);
    expect(await findEditBtn(makeCtx({rejected: true})).verify()).toBe(false);
  });

  it('3. Chat.prototype.isOurMessage recognizes fwd_from.pFlags.saved_out on the message', () => {
    const chat = {isMegagroup: false};
    const savedOutMsg = {
      _: 'message',
      fromId: 999,
      pFlags: {},
      fwd_from: {_: 'messageFwdHeader', pFlags: {saved_out: true}}
    };
    const regularMsg = {
      _: 'message',
      fromId: 999,
      pFlags: {},
      fwd_from: {_: 'messageFwdHeader', pFlags: {}}
    };

    expect(Chat.prototype.isOurMessage.call(chat, savedOutMsg)).toBe(true);
    expect(Chat.prototype.isOurMessage.call(chat, regularMsg)).toBe(false);
  });

  it('4. topbar verifyIfCanReportChat returns false for chatForbidden and channelForbidden', () => {
    const makeTopbar = (peer) => ({
      peerId: -100,
      chat: {type: ChatType.Chat, threadId: undefined, isMonoforum: false, peer}
    });

    expect(topbarActionMethods.verifyIfCanReportChat.call(makeTopbar({_: 'chatForbidden', id: 100, pFlags: {}}))).toBe(false);
    expect(topbarActionMethods.verifyIfCanReportChat.call(makeTopbar({_: 'channelForbidden', id: 100, pFlags: {}}))).toBe(false);
    expect(topbarActionMethods.verifyIfCanReportChat.call(makeTopbar({_: 'channel', id: 100, pFlags: {}}))).toBe(true);
    expect(topbarActionMethods.verifyIfCanReportChat.call(makeTopbar({_: 'channel', id: 100, pFlags: {creator: true}}))).toBe(false);
  });

  it('5. chat getAutoDeletePeriod returns plain number directly instead of {cached, result: Promise}', async() => {
    const peerId = (-505).toPeerId(true);
    reconcileDialog(peerId, {_: 'dialog', peer: {_: 'peerChannel', channel_id: 505}, ttl_period: 86400});
    const chat = {peerId, getAutoDeletePeriod: actionMethods.getAutoDeletePeriod};

    const period = await chat.getAutoDeletePeriod();
    expect(period).toBe(86400);
    expect(typeof period).toBe('number');
    expect(backend.model.message.isSavedOutForward({fwd_from: {pFlags: {saved_out: true}}})).toBe(true);
  });
});
