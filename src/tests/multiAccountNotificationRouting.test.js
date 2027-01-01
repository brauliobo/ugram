import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const hoisted = vi.hoisted(() => {
  const createAccountView = (tag) => ({
    session: {
      attachUpdates: vi.fn(),
      getMyId: vi.fn(async() => tag === 2 ? 2002 : 1001)
    },
    peers: {
      getPeerString: vi.fn(async(peerId) => `${tag}:${peerId}`),
      get: vi.fn(async(peerId) => ({
        _: 'channel',
        id: Math.abs(peerId),
        title: `Chat-${tag}`,
        pFlags: {megagroup: true, forum: true},
        photo: {_: 'chatPhoto', photo_id: `photo-${tag}`}
      })),
      getPeer: vi.fn(async(peerId) => ({_: 'channel', id: Math.abs(peerId), title: `Chat-${tag}`}))
    },
    chats: {
      getChat: vi.fn(async(chatId) => ({_: 'channel', id: chatId, title: `Forum-${tag}`, pFlags: {megagroup: true, forum: true}}))
    },
    users: {
      getUser: vi.fn(async(userId) => ({_: 'user', id: userId, first_name: `Sender-${tag}`, pFlags: {}})),
      getSelf: vi.fn(async() => ({_: 'user', id: tag === 2 ? 2002 : 1001, first_name: `Self-${tag}`, pFlags: {self: true}}))
    },
    dialogs: {
      getForumTopic: vi.fn(async(_peerId, topicId) => ({_: 'forumTopic', id: topicId, title: `Topic-${tag}`}))
    },
    messages: {
      isMessageUnread: vi.fn(async() => true),
      getGroupedText: vi.fn(async() => ({_: 'message', message: `Grouped preview from acc ${tag}`, totalEntities: []})),
      getMidsByMessage: vi.fn(async() => [10])
    },
    profile: {
      downloadAvatar: vi.fn(async() => new Blob([`avatar-${tag}`], {type: 'image/jpeg'}))
    }
  });

  const activeView = createAccountView(1);
  const account2View = createAccountView(2);
  const apiProxySpies = {
    getChat: vi.fn(),
    getUser: vi.fn(),
    hasTabOpenFor: vi.fn(() => false),
    pushSingleManager: {
      isRegistered: vi.fn(async() => false),
      registerDevice: vi.fn(),
      unregisterDevice: vi.fn(),
      decryptPush: vi.fn()
    },
    serviceMessagePort: {invoke: vi.fn()},
    setInterval: vi.fn(),
    clearInterval: vi.fn()
  };

  return {activeView, account2View, apiProxySpies};
});

vi.mock('@helpers/blob/readBlobAsDataURL', () => ({
  default: vi.fn(async(blob) => `data:image/jpeg;base64,${blob.size}`)
}));
vi.mock('@components/wrappers/messageActionTextNew', () => ({
  default: vi.fn(async() => ''),
  wrapMessageGiveawayResults: vi.fn(() => ({langPackKey: 'Giveaway.Results', args: []}))
}));
vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
  default: vi.fn(async() => ''),
  wrapMessageGiveawayResults: vi.fn(() => ({langPackKey: 'Giveaway.Results', args: []}))
}));
vi.mock('@components/wrappers/peerTitle', () => ({
  default: vi.fn(async() => document.createElement('span'))
}));
vi.mock('@components/translatableMessage', () => ({
  default: vi.fn(() => document.createElement('span'))
}));
vi.mock('@components/appNavigationController', () => ({
  default: {focus: vi.fn()}
}));
vi.mock('@components/passcodeLock/passcodeLockScreenController', () => ({
  default: {getIsLocked: () => false}
}));
vi.mock('@lib/appImManager', () => ({
  default: {setInnerPeer: vi.fn(), openStoriesForPeer: vi.fn()}
}));
vi.mock('@lib/accounts/getCurrentAccount', () => ({
  getCurrentAccount: () => 1
}));
vi.mock('@lib/accounts/accountController', () => ({
  default: {
    get: vi.fn(async(slot) => ({userId: slot === 2 ? 2002 : 1001})),
    getTotalAccounts: vi.fn(async() => 2)
  }
}));
vi.mock('@backend', async() => {
  const {default: telegramModel} = await vi.importActual('@/backends/telegram/model/index.js');
  return {
    default: {
      model: telegramModel,
      settings: {getState: vi.fn(async() => ({}))},
      privacy: {getContentSettings: vi.fn(async() => ({}))},
      session: hoisted.activeView.session,
      peers: hoisted.activeView.peers,
      chats: hoisted.activeView.chats,
      users: hoisted.activeView.users,
      dialogs: hoisted.activeView.dialogs,
      messages: hoisted.activeView.messages,
      profile: hoisted.activeView.profile,
      forAccount: vi.fn((accountNumber) => (accountNumber === 2 ? hoisted.account2View : hoisted.activeView))
    }
  };
});
vi.mock('@lib/apiManagerProxy', () => ({
  default: hoisted.apiProxySpies
}));
vi.mock('@lib/commonStateStorage', () => ({
  default: {get: vi.fn(async() => ({})), set: vi.fn(async() => {})}
}));
vi.mock('@lib/singleInstance', () => ({
  default: {addEventListener: vi.fn()}
}));
vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 1001,
    getPremium: () => false,
    addEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }
}));
vi.mock('@lib/webPushApiManager', () => ({
  default: {
    isAvailable: false,
    addEventListener: vi.fn(),
    setSettings: vi.fn(),
    start: vi.fn(),
    hidePushNotifications: vi.fn(),
    ignorePushByMid: vi.fn(),
    setLocalNotificationsDisabled: vi.fn()
  }
}));
vi.mock('@stores/appSettings', () => ({
  appSettings: {ugram: {filters: {enabled: false, rules: []}}},
  useAppSettings: () => [{notifications: {desktop: true, sound: false, volume: 0, novibrate: true, push: false}}]
}));

describe('Multi-account notification routing (account 2 while account 1 is active)', () => {
  let origNotification;

  beforeEach(() => {
    vi.clearAllMocks();
    origNotification = globalThis.Notification;
    const MockNotification = vi.fn(function(title, opts) {
      this.title = title;
      this.opts = opts;
      this.close = vi.fn();
    });
    MockNotification.permission = 'granted';
    globalThis.Notification = MockNotification;
  });

  afterEach(() => {
    globalThis.Notification = origNotification;
  });

  it('routes title, forum topic, reply preview and avatar exclusively through account 2 backend', async() => {
    const {default: uiNotificationsManager} = await import('@lib/uiNotificationsManager');
    uiNotificationsManager.start();

    const notifySpy = vi.spyOn(uiNotificationsManager, 'notify').mockImplementation(() => {});

    const message = {
      _: 'message',
      id: 10,
      mid: 10,
      peerId: -555,
      fromId: 777,
      grouped_id: 'grp-2',
      message: '',
      media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'p1'}},
      reply_to: {
        _: 'messageReplyHeader',
        reply_to_msg_id: 99,
        pFlags: {forum_topic: true}
      },
      pFlags: {}
    };

    await uiNotificationsManager.buildNotification({
      message,
      fwdCount: 1,
      peerTypeNotifySettings: {show_previews: true},
      accountNumber: 2
    });

    expect(notifySpy).toHaveBeenCalledTimes(1);
    const [notification] = notifySpy.mock.calls[0];
    expect(notification.title).toContain('Topic-2 (Forum-2)');
    expect(notification.title).toContain('Self-2');
    expect(notification.message).toContain('Sender-2');
    expect(notification.message).toContain('Grouped preview from acc 2');
    expect(notification.image).toMatch(/^data:image\/jpeg;base64,/);

    // Account 2 backend handled every call:
    expect(hoisted.account2View.dialogs.getForumTopic).toHaveBeenCalledWith(-555, 99);
    expect(hoisted.account2View.chats.getChat).toHaveBeenCalledWith(555);
    expect(hoisted.account2View.users.getUser).toHaveBeenCalledWith(777);
    expect(hoisted.account2View.messages.getGroupedText).toHaveBeenCalledWith('grp-2');
    expect(hoisted.account2View.peers.get).toHaveBeenCalledWith(-555);
    expect(hoisted.account2View.profile.downloadAvatar).toHaveBeenCalledTimes(1);

    // Active account 1 backend and active-account synchronous mirrors were NEVER called:
    expect(hoisted.activeView.dialogs.getForumTopic).not.toHaveBeenCalled();
    expect(hoisted.activeView.chats.getChat).not.toHaveBeenCalled();
    expect(hoisted.activeView.users.getUser).not.toHaveBeenCalled();
    expect(hoisted.activeView.messages.getGroupedText).not.toHaveBeenCalled();
    expect(hoisted.activeView.peers.get).not.toHaveBeenCalled();
    expect(hoisted.activeView.profile.downloadAvatar).not.toHaveBeenCalled();
    expect(hoisted.apiProxySpies.getChat).not.toHaveBeenCalled();
    expect(hoisted.apiProxySpies.getUser).not.toHaveBeenCalled();
  });
});
