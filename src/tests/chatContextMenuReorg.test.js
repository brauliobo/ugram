import {beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    });
  }
  return {
    buttonMenuCalls: [],
    shareTelegramMessageTo: vi.fn().mockResolvedValue(undefined),
    copyMessageShot: vi.fn().mockResolvedValue(undefined),
    downloadMessageShot: vi.fn().mockResolvedValue(undefined),
    buildMessageShotFilename: vi.fn((peerId, mid) => `shot-${peerId}-${mid}.png`),
    showUgramMessageHistoryPopup: vi.fn(),
    toastNew: vi.fn(),
    canCopyMediaToClipboard: vi.fn(() => false)
  };
});

vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 1,
    premium: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }
}));

vi.mock('@lib/appDownloadManager', () => ({
  default: {
    downloadToDisc: vi.fn()
  }
}));

vi.mock('@stores/appState', () => ({
  useIsFrozen: () => false
}));

vi.mock('@stores/uiQueries', () => ({
  favedStickersStore: {request: vi.fn()},
  savedGifsStore: {request: vi.fn()},
  getCachedFavedStickers: () => [],
  getCachedSavedGifs: () => []
}));

vi.mock('@components/popups', () => ({
  default: {createPopup: vi.fn()}
}));

vi.mock('@components/popups/reactedList', () => ({default: class {}}));
vi.mock('@components/popups/premium', () => ({default: {show: vi.fn()}}));
vi.mock('@components/popups/starReaction', () => ({default: class {}}));
vi.mock('@components/popups/sponsored', () => ({default: class {}}));
vi.mock('@components/popups/aboutAd', () => ({default: vi.fn()}));
vi.mock('@components/popups/reportAd', () => ({showAdReport: vi.fn(), showMessageReport: vi.fn()}));
vi.mock('@components/popups/stickers', () => ({default: vi.fn()}));
vi.mock('@components/popups/deleteMessages', () => ({default: class {}}));
vi.mock('@components/popups/forward', () => ({default: vi.fn()}));
vi.mock('@components/popups/unpinMessage', () => ({default: class {}}));
vi.mock('@components/popups/sendNow', () => ({default: class {}}));
vi.mock('@components/popups/toggleReadDate', () => ({default: class {}}));
vi.mock('@components/popups/checklist', () => ({default: vi.fn()}));
vi.mock('@components/confirmationPopup', () => ({default: vi.fn()}));
vi.mock('@components/sidebarRight/tabs/statistics', () => ({default: class {}}));
vi.mock('@components/chat/reactionsMenu', () => ({ChatReactionsMenu: class {}, REACTION_CONTAINER_SIZE: 36}));
vi.mock('@components/chat/reactionContextMenu', () => ({default: vi.fn()}));
vi.mock('@components/chat/bubbles', () => ({makeFullMid: (p, m) => `${p}_${m}`}));
vi.mock('@components/wrappers/getPeerTitle', () => ({default: vi.fn()}));
vi.mock('@components/wrappers/mediaSpoiler', () => ({hasSensitiveSpoiler: () => false}));
vi.mock('@components/peerTitle', () => ({default: class {}}));
vi.mock('@components/stackedAvatars', () => ({default: class {}}));
vi.mock('@components/copyMessageMediaWithFeedback', () => ({default: vi.fn()}));
vi.mock('@components/inputField', () => ({default: class {}}));
vi.mock('@components/chat/paidMessagesInterceptor', () => ({PAYMENT_REJECTED: Symbol('PAYMENT_REJECTED')}));
vi.mock('@lib/langPack', () => ({
  default: {
    IntlElement: class {},
    getIsRTL: () => false
  },
  i18n: (key) => {
    const span = document.createElement('span');
    span.dataset.langKey = key;
    span.textContent = key;
    return span;
  }
}));

vi.mock('@components/buttonMenu', () => ({
  default: vi.fn(async(options) => {
    mocks.buttonMenuCalls.push(options);
    const el = document.createElement('div');
    el.className = 'btn-menu';
    el._buttons = options.buttons;
    return el;
  })
}));

vi.mock('@components/toast', () => ({
  toastNew: mocks.toastNew
}));

vi.mock('@/ugram/multimodal/telegramBridge', () => ({
  shareTelegramMessageTo: mocks.shareTelegramMessageTo
}));

vi.mock('@/ugram/features/messageShot', () => ({
  buildMessageShotFilename: mocks.buildMessageShotFilename,
  copyMessageShot: mocks.copyMessageShot,
  downloadMessageShot: mocks.downloadMessageShot
}));

vi.mock('@components/chat/ugramHistory', () => ({
  showUgramMessageHistoryPopup: mocks.showUgramMessageHistoryPopup
}));

vi.mock('@helpers/copyMediaToClipboard', () => ({
  canCopyMediaToClipboard: mocks.canCopyMediaToClipboard
}));

vi.mock('@components/chat/contextMenuDeleteOptionText', () => ({
  ContextMenuDeleteOptionText: class {
    feedProps() {}
  }
}));

vi.mock('@components/chat/contextMenu/contextMenu.scss', () => ({}));

import ChatContextMenu from '@components/chat/contextMenu';
import {ChatType} from '@components/chat/chatType';
import {
  createShareToSubmenu,
  createUgramSubmenu
} from '@components/chat/contextMenu/ugramActions';
import {isTranscribableAudioMessage} from '@components/chat/contextMenu/helpers';

function createContextMenuHarness(overrides = {}) {
  const peerId = (-100123456).toPeerId(true);
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  const target = document.createElement('div');
  bubble.append(target);

  const message = overrides.message ?? {
    _: 'message',
    id: 42,
    mid: 42,
    peerId,
    fromId: (777).toPeerId(false),
    date: 1700000000,
    message: 'Check out this PDF report',
    pFlags: {},
    media: {
      _: 'messageMediaDocument',
      document: {
        _: 'document',
        id: '999',
        type: 'pdf',
        mime_type: 'application/pdf',
        attributes: []
      }
    },
    reactions: {
      recent_reactions: [{peer_id: {_: 'peerUser', user_id: 777}}],
      results: [{count: 1, reaction: {_: 'reactionEmoji', emoticon: '👍'}}]
    }
  };

  const managers = {
    appMessagesManager: {
      canEditMessage: vi.fn().mockResolvedValue(false),
      canUpdateFactCheck: vi.fn().mockResolvedValue(false),
      canViewMessageReadParticipants: vi.fn().mockResolvedValue(false),
      canDeleteMessage: vi.fn().mockResolvedValue(true),
      getTranscriptionState: vi.fn().mockResolvedValue(overrides.transcriptionState),
      rateTranscribedAudio: vi.fn().mockResolvedValue(true),
      getMessageFromStorage: vi.fn().mockResolvedValue(message)
    },
    appPeersManager: {
      isChannel: vi.fn().mockResolvedValue(true),
      canPinMessage: vi.fn().mockResolvedValue(false),
      isBroadcast: vi.fn().mockResolvedValue(false)
    },
    appProfileManager: {
      canViewStatistics: vi.fn().mockResolvedValue(false)
    },
    appUgramManager: {
      hasMessageHistory: vi.fn().mockResolvedValue(overrides.hasHistory ?? true)
    }
  };

  const chat = {
    type: ChatType.Chat,
    peerId,
    container: document.createElement('div'),
    isMonoforum: false,
    canManageDirectMessages: false,
    appConfig: {},
    input: {
      messageInput: document.createElement('div')
    },
    selection: {
      isSelecting: false
    },
    bubbles: {
      canForward: vi.fn(() => true)
    },
    canSend: vi.fn().mockResolvedValue(true),
    peerTranslation: {
      enabled: vi.fn(() => false),
      canTranslate: vi.fn(() => true)
    }
  };

  const menu = new ChatContextMenu(chat, managers);
  menu.peerId = peerId;
  menu.messagePeerId = peerId;
  menu.mid = message.mid;
  menu.message = message;
  menu.mainMessage = message;
  menu.bubble = bubble;
  menu.target = target;
  menu.isOverBubble = true;
  menu.isSponsored = false;
  menu.isLegacy = false;
  menu.isSelected = false;
  menu.isSelectable = true;
  menu.isTextSelected = false;
  menu.isAnchorTarget = false;
  menu.isEmailTarget = false;
  menu.isUsernameTarget = false;
  menu.isTag = false;
  menu.isTargetAGroupedItem = false;
  menu.noForwards = overrides.noForwards ?? false;
  menu.messageLanguage = overrides.messageLanguage ?? 'en';
  menu.linkToMessage = {url: 'https://t.me/test/42', isPrivate: false};

  return {menu, managers, message, bubble, peerId};
}

describe('ChatContextMenu reorganization', () => {
  beforeEach(() => {
    mocks.buttonMenuCalls.length = 0;
    mocks.shareTelegramMessageTo.mockClear();
    mocks.copyMessageShot.mockClear();
    mocks.downloadMessageShot.mockClear();
    mocks.buildMessageShotFilename.mockClear();
    mocks.showUgramMessageHistoryPopup.mockClear();
    mocks.toastNew.mockClear();
  });

  it('groups cross-platform shares and Ugram actions into compact submenus with clean top-level ordering', async() => {
    const {menu} = createContextMenuHarness({hasHistory: true});
    menu.setButtons();
    const filtered = await menu.filterButtons(menu.buttons);

    const identifiers = filtered.map((b) => b.localName || b.text || b.icon);

    // Individual share targets and Ugram power actions must NOT be top-level rows
    expect(identifiers).not.toContain('Ugram.Bridge.ShareToX');
    expect(identifiers).not.toContain('Ugram.Bridge.ShareToWhatsApp');
    expect(identifiers).not.toContain('Ugram.Bridge.ShareToReddit');
    expect(identifiers).not.toContain('Ugram.MessageShot.Copy');
    expect(identifiers).not.toContain('Ugram.MessageShot.Save');
    expect(identifiers).not.toContain('Ugram.History.Show');
    // Rate transcription must NOT appear on a PDF document
    expect(identifiers).not.toContain('rateTranscription');

    // Grouped triggers appear once each in clean tdesktop order
    expect(identifiers).toEqual([
      'Reply',
      'Copy',
      'Forward',
      'TranslateMessage',
      'MessageContext.CopyMessageLink1',
      'MediaViewer.Context.Download',
      'shareTo',
      'ugramMore',
      'Message.Context.Select',
      'ReportChat',
      'views',
      'delete'
    ]);
  });

  it('never shows Rate transcription on plain text, PDFs, un-transcribed, or already-rated audio messages', async() => {
    const pdfHarness = createContextMenuHarness({transcriptionState: undefined});
    pdfHarness.menu.setButtons();
    const pdfFiltered = await pdfHarness.menu.filterButtons(pdfHarness.menu.buttons);
    expect(pdfFiltered.some((b) => b.localName === 'rateTranscription')).toBe(false);
    // Should not even invoke getTranscriptionState for a PDF document
    expect(pdfHarness.managers.appMessagesManager.getTranscriptionState).not.toHaveBeenCalled();

    const voiceMsg = {
      _: 'message',
      id: 50,
      mid: 50,
      peerId: (-100123456).toPeerId(true),
      fromId: (777).toPeerId(false),
      date: 1700000000,
      message: '',
      pFlags: {},
      media: {
        _: 'messageMediaDocument',
        document: {_: 'document', id: '501', type: 'voice', attributes: []}
      }
    };

    const unTranscribed = createContextMenuHarness({message: voiceMsg, transcriptionState: undefined});
    unTranscribed.menu.setButtons();
    expect((await unTranscribed.menu.filterButtons(unTranscribed.menu.buttons)).some((b) => b.localName === 'rateTranscription')).toBe(false);

    const alreadyRated = createContextMenuHarness({
      message: voiceMsg,
      transcriptionState: {transcriptionId: '9001', rated: true}
    });
    alreadyRated.menu.setButtons();
    expect((await alreadyRated.menu.filterButtons(alreadyRated.menu.buttons)).some((b) => b.localName === 'rateTranscription')).toBe(false);

    const unratedVoice = createContextMenuHarness({
      message: voiceMsg,
      transcriptionState: {transcriptionId: '9001', rated: false}
    });
    unratedVoice.menu.setButtons();
    expect((await unratedVoice.menu.filterButtons(unratedVoice.menu.buttons)).some((b) => b.localName === 'rateTranscription')).toBe(true);

    const roundMsg = {
      ...voiceMsg,
      media: {
        _: 'messageMediaDocument',
        document: {
          _: 'document',
          id: '502',
          attributes: [{_: 'documentAttributeVideo', pFlags: {round_message: true}}]
        }
      }
    };
    expect(isTranscribableAudioMessage(roundMsg)).toBe(true);
    expect(isTranscribableAudioMessage({_: 'message', message: 'hi'})).toBe(false);
  });

  it('invokes shareTelegramMessageTo handlers from the Share to submenu', async() => {
    const {menu, message, peerId} = createContextMenuHarness();
    const submenuEl = await createShareToSubmenu(menu, {middleware: () => true});

    expect(submenuEl.classList.contains('chat-contextmenu-submenu')).toBe(true);
    const buttons = submenuEl._buttons;
    expect(buttons.map((b) => b.text)).toEqual([
      'Ugram.Bridge.ShareToX',
      'Ugram.Bridge.ShareToWhatsApp',
      'Ugram.Bridge.ShareToReddit'
    ]);

    await buttons[0].onClick();
    await buttons[1].onClick();
    await buttons[2].onClick();

    expect(mocks.shareTelegramMessageTo).toHaveBeenNthCalledWith(1, 'x', expect.objectContaining({message, peerId}));
    expect(mocks.shareTelegramMessageTo).toHaveBeenNthCalledWith(2, 'whatsapp', expect.objectContaining({message, peerId}));
    expect(mocks.shareTelegramMessageTo).toHaveBeenNthCalledWith(3, 'reddit', expect.objectContaining({message, peerId}));
  });

  it('invokes message shot and Ugram history handlers from the Ugram submenu', async() => {
    const {menu, managers, bubble, peerId, message} = createContextMenuHarness({hasHistory: true});
    const submenuEl = await createUgramSubmenu(menu, {middleware: () => true});

    expect(submenuEl.classList.contains('chat-contextmenu-submenu')).toBe(true);
    const buttons = submenuEl._buttons;
    expect(buttons.map((b) => b.text)).toEqual([
      'Ugram.MessageShot.Copy',
      'Ugram.MessageShot.Save',
      'Ugram.History.Show'
    ]);

    await buttons[0].onClick();
    expect(mocks.copyMessageShot).toHaveBeenCalledWith(bubble);
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'Ugram.MessageShot.Copied'});

    await buttons[1].onClick();
    expect(mocks.buildMessageShotFilename).toHaveBeenCalledWith(peerId, message.mid);
    expect(mocks.downloadMessageShot).toHaveBeenCalledWith(bubble, `shot-${peerId}-${message.mid}.png`);

    buttons[2].onClick();
    expect(mocks.showUgramMessageHistoryPopup).toHaveBeenCalledWith({
      managers,
      peerId,
      mid: message.mid
    });
  });

  it('omits Ugram history from the Ugram submenu when message has no history and hides trigger when no Ugram actions apply', async() => {
    const {menu} = createContextMenuHarness({hasHistory: false});
    const submenuEl = await createUgramSubmenu(menu, {middleware: () => true});
    expect(submenuEl._buttons.map((b) => b.text)).toEqual([
      'Ugram.MessageShot.Copy',
      'Ugram.MessageShot.Save'
    ]);

    const restricted = createContextMenuHarness({hasHistory: false, noForwards: true});
    restricted.menu.setButtons();
    const filtered = await restricted.menu.filterButtons(restricted.menu.buttons);
    expect(filtered.some((b) => b.localName === 'shareTo')).toBe(false);
    expect(filtered.some((b) => b.localName === 'ugramMore')).toBe(false);
  });
});
