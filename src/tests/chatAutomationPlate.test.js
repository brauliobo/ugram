import {afterEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {createChatAutomationPlateController} from '@components/chat/chatAutomationPlateModel';
import {AppProfileManager} from '@appManagers/appProfileManager';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createController(overrides = {}) {
  const managers = ((__m) => { mockBackend({profile: {...__m.appProfileManager}, business: {...__m.appBusinessManager}}); return __m; })({
    appProfileManager: {
      refreshPeerSettings: vi.fn().mockResolvedValue(undefined),
      refreshPeerSettingsIfNeeded: vi.fn().mockResolvedValue(undefined),
      ...overrides.appProfileManager
    },
    appBusinessManager: {
      toggleConnectedBotPaused: vi.fn().mockResolvedValue(undefined),
      disablePeerConnectedBot: vi.fn().mockResolvedValue(undefined),
      ...overrides.appBusinessManager
    }
  });
  const navigation = {openUrl: vi.fn()};
  const onVisibilityChange = vi.fn();
  return {
    controller: createChatAutomationPlateController({managers, navigation, onVisibilityChange}),
    managers,
    navigation,
    onVisibilityChange
  };
}

afterEach(() => vi.restoreAllMocks());

describe('chat automation plate controller', () => {
  it('forces a refresh for an open user without plate state and reveals refreshed settings', () => {
    const peerId = 30..toPeerId(false);
    const {controller, managers, onVisibilityChange} = createController();
    controller.handleConnectedBotUpdate(10, peerId);
    expect(managers.appProfileManager.refreshPeerSettings).toHaveBeenCalledWith(peerId);
    controller.set(peerId, {
      _: 'peerSettings',
      pFlags: {business_bot_can_reply: true},
      business_bot_id: 10
    })();
    expect(controller.getSnapshot()).toMatchObject({botId: 10, canReply: true, hidden: false});
    expect(onVisibilityChange).toHaveBeenLastCalledWith(true);
  });

  it('does not refresh stale peer settings while removing the bot from the chat', async() => {
    const peerId = 30..toPeerId(false);
    let resolveDisable;
    const disablePromise = new Promise((resolve) => resolveDisable = resolve);
    const {controller, managers} = createController(((__m) => { mockBackend({business: {...__m.appBusinessManager}}); return __m; })({
      appBusinessManager: {disablePeerConnectedBot: vi.fn(() => disablePromise)}
    }));
    controller.set(peerId, {
      _: 'peerSettings',
      pFlags: {business_bot_can_reply: true},
      business_bot_id: 10
    })();
    const removing = controller.remove();
    controller.handleConnectedBotUpdate(10, peerId);
    expect(managers.appProfileManager.refreshPeerSettings).not.toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({hidden: true, busy: true});
    resolveDisable(true);
    await removing;
  });

  it('restores failed toggles and opens manager URLs', async() => {
    const peerId = 30..toPeerId(false);
    const toggleConnectedBotPaused = vi.fn().mockRejectedValue(new Error('offline'));
    const {controller, navigation} = createController(((__m) => { mockBackend({business: {...__m.appBusinessManager}}); return __m; })({appBusinessManager: {toggleConnectedBotPaused}}));
    controller.set(peerId, {
      _: 'peerSettings',
      pFlags: {business_bot_can_reply: true},
      business_bot_id: 10,
      business_bot_manage_url: 'https://t.me/example'
    })();
    const toggling = controller.togglePaused();
    expect(controller.getSnapshot()).toMatchObject({paused: true, busy: true});
    await toggling;
    expect(controller.getSnapshot()).toMatchObject({paused: false, canReply: true, busy: false});
    controller.openManage();
    expect(navigation.openUrl).toHaveBeenCalledWith('https://t.me/example');
  });

  it('does not request user peer settings for an open group', () => {
    const {controller, managers} = createController();
    controller.handleConnectedBotUpdate(10, 30..toPeerId(true));
    expect(managers.appProfileManager.refreshPeerSettings).not.toHaveBeenCalled();
  });
});

describe('chat automation peer settings refresh', () => {
  it('publishes and caches peer settings returned by a forced manager refresh', async() => {
    const peerId = 30..toPeerId(false);
    const settings = {
      _: 'peerSettings',
      pFlags: {business_bot_can_reply: true},
      business_bot_id: 10
    };
    const dispatchEvent = vi.fn();
    let updateListeners;
    const processLocalUpdate = vi.fn((update) => updateListeners.updatePeerSettings(update));
    const invokeApiSingleProcess = vi.fn(async(request) => request.processResult({
      _: 'messages.peerSettings',
      settings,
      chats: [],
      users: []
    }));
    const manager = new AppProfileManager();
    Object.assign(manager, ((__m) => { mockBackend({session: {...__m.apiManager, ...(__m.apiManager?.getBaseDcId ? {getPrimaryEndpointId: __m.apiManager.getBaseDcId} : {}), ...__m.apiUpdatesManager, ...(__m.apiUpdatesManager?.attach ? {attachUpdates: __m.apiUpdatesManager.attach} : {}), ...(__m.apiUpdatesManager?.forceGetDifference ? {syncUpdates: __m.apiUpdatesManager.forceGetDifference} : {}), ...(__m.apiUpdatesManager?.processUpdateMessage ? {processUpdate: __m.apiUpdatesManager.processUpdateMessage} : {}), ...__m.rootScope}, chats: {...__m.appChatsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, settings: {...__m.appStateManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
      apiManager: {invokeApiSingleProcess},
      apiUpdatesManager: {
        addMultipleEventsListeners: (listeners) => updateListeners = listeners,
        processLocalUpdate
      },
      appChatsManager: {saveApiChats: vi.fn()},
      appPeersManager: {
        getInputPeerById: vi.fn(() => ({_: 'inputPeerUser'})),
        getOutputPeer: vi.fn(() => ({_: 'peerUser', user_id: 30})),
        getPeerId: vi.fn(() => peerId),
        isMonoforum: vi.fn(() => false)
      },
      appStateManager: {getState: vi.fn().mockResolvedValue({botCommands: {}})},
      appUsersManager: {saveApiUsers: vi.fn()},
      rootScope: {addEventListener: vi.fn(), dispatchEvent}
    }));
    await manager.after();
    await manager.refreshPeerSettings(peerId);
    expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
      method: 'messages.getPeerSettings',
      options: {overwrite: true}
    }));
    expect(processLocalUpdate).toHaveBeenCalledWith({
      _: 'updatePeerSettings',
      peer: {_: 'peerUser', user_id: 30},
      settings
    });
    expect(manager.peerSettings[peerId]).toBe(settings);
    expect(dispatchEvent).toHaveBeenCalledWith('peer_settings', {peerId, settings});
  });
});
