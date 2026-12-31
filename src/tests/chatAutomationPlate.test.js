import {afterEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {createChatAutomationPlateController} from '@components/chat/chatAutomationPlateModel';
import {AppProfileManager} from '@appManagers/appProfileManager';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createController(overrides = {}) {
  const profile = {
    refreshPeerSettings: vi.fn().mockResolvedValue(undefined),
    refreshPeerSettingsIfNeeded: vi.fn().mockResolvedValue(undefined),
    ...overrides.profile
  };
  const business = {
    toggleConnectedBotPaused: vi.fn().mockResolvedValue(undefined),
    disablePeerConnectedBot: vi.fn().mockResolvedValue(undefined),
    ...overrides.business
  };
  mockBackend({profile, business});
  const navigation = {openUrl: vi.fn()};
  const onVisibilityChange = vi.fn();
  return {
    controller: createChatAutomationPlateController({navigation, onVisibilityChange}),
    profile,
    business,
    navigation,
    onVisibilityChange
  };
}

afterEach(() => vi.restoreAllMocks());

describe('chat automation plate controller', () => {
  it('forces a refresh for an open user without plate state and reveals refreshed settings', () => {
    const peerId = 30..toPeerId(false);
    const {controller, profile, onVisibilityChange} = createController();
    controller.handleConnectedBotUpdate(10, peerId);
    expect(profile.refreshPeerSettings).toHaveBeenCalledWith(peerId);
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
    const {controller, profile} = createController({
      business: {disablePeerConnectedBot: vi.fn(() => disablePromise)}
    });
    controller.set(peerId, {
      _: 'peerSettings',
      pFlags: {business_bot_can_reply: true},
      business_bot_id: 10
    })();
    const removing = controller.remove();
    controller.handleConnectedBotUpdate(10, peerId);
    expect(profile.refreshPeerSettings).not.toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({hidden: true, busy: true});
    resolveDisable(true);
    await removing;
  });

  it('restores failed toggles and opens manager URLs', async() => {
    const peerId = 30..toPeerId(false);
    const toggleConnectedBotPaused = vi.fn().mockRejectedValue(new Error('offline'));
    const {controller, navigation} = createController({business: {toggleConnectedBotPaused}});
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
    const {controller, profile} = createController();
    controller.handleConnectedBotUpdate(10, 30..toPeerId(true));
    expect(profile.refreshPeerSettings).not.toHaveBeenCalled();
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
    Object.assign(manager, {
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
    });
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
