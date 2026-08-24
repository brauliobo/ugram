var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import '@helpers/peerIdPolyfill';
import createChatAutomationPlate from '@components/chat/chatAutomation';
import { AppProfileManager } from '@appManagers/appProfileManager';
const mocks = vi.hoisted(() => ({
    setHidden: vi.fn(),
    renderPlate: undefined,
    menuButtons: []
}));
vi.mock('@components/avatarNew', () => ({
    AvatarNewTsx: vi.fn()
}));
vi.mock('@components/buttonMenuToggleTsx', () => ({
    ButtonMenuToggleTsx: (props) => {
        mocks.menuButtons = props.buttons;
        return null;
    }
}));
vi.mock('@components/chat/chat', () => ({
    default: class Chat {
    }
}));
vi.mock('@components/chat/topbar', () => ({
    default: class ChatTopbar {
    }
}));
vi.mock('@components/chat/topbarPlate', () => ({
    default: {
        Body: (props) => props.children,
        ActionButton: (props) => props.children
    },
    createTopbarPlate: (options) => {
        mocks.renderPlate = options.render;
        return {
            container: document.createElement('div'),
            destroy: vi.fn(),
            isHidden: vi.fn(),
            setHidden: mocks.setHidden
        };
    }
}));
vi.mock('@components/peerTitleTsx', () => ({
    PeerTitleTsx: vi.fn()
}));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key)
}));
afterEach(() => {
    vi.clearAllMocks();
    mocks.renderPlate = undefined;
    mocks.menuButtons = [];
});
describe('chat automation peer settings refresh', () => {
    it('forces a refresh for an open user without plate state and reveals refreshed settings', () => __awaiter(void 0, void 0, void 0, function* () {
        const peerId = 30..toPeerId(false);
        const refreshPeerSettings = vi.fn().mockResolvedValue(undefined);
        const plate = createChatAutomationPlate({ setFloating: vi.fn() }, { peerId }, {
            appProfileManager: {
                refreshPeerSettings,
                refreshPeerSettingsIfNeeded: vi.fn()
            },
            appBusinessManager: {}
        });
        plate.handleConnectedBotUpdate(10);
        expect(refreshPeerSettings).toHaveBeenCalledWith(peerId);
        plate.set(peerId, {
            _: 'peerSettings',
            pFlags: { business_bot_can_reply: true },
            business_bot_id: 10
        })();
        expect(mocks.setHidden).toHaveBeenLastCalledWith(false);
    }));
    it('does not refresh stale peer settings while removing the bot from the chat', () => __awaiter(void 0, void 0, void 0, function* () {
        const peerId = 30..toPeerId(false);
        const refreshPeerSettings = vi.fn().mockResolvedValue(undefined);
        let resolveDisable;
        const disablePromise = new Promise((resolve) => resolveDisable = resolve);
        const plate = createChatAutomationPlate({ setFloating: vi.fn() }, { peerId }, {
            appProfileManager: {
                refreshPeerSettings,
                refreshPeerSettingsIfNeeded: vi.fn()
            },
            appBusinessManager: {
                disablePeerConnectedBot: vi.fn(() => disablePromise)
            }
        });
        const container = document.createElement('div');
        const dispose = render(() => mocks.renderPlate(), container);
        try {
            plate.set(peerId, {
                _: 'peerSettings',
                pFlags: { business_bot_can_reply: true },
                business_bot_id: 10
            })();
            const removeButton = mocks.menuButtons.find((button) => button.text === 'ChatAutomation.RemoveFromChat');
            const removing = removeButton.onClick();
            plate.handleConnectedBotUpdate(10);
            expect(refreshPeerSettings).not.toHaveBeenCalled();
            expect(mocks.setHidden).toHaveBeenLastCalledWith(true);
            resolveDisable(true);
            yield removing;
        }
        finally {
            dispose();
        }
    }));
    it('does not request user peer settings for an open group', () => {
        const refreshPeerSettings = vi.fn().mockResolvedValue(undefined);
        const plate = createChatAutomationPlate({ setFloating: vi.fn() }, { peerId: 30..toPeerId(true) }, {
            appProfileManager: {
                refreshPeerSettings,
                refreshPeerSettingsIfNeeded: vi.fn()
            },
            appBusinessManager: {}
        });
        plate.handleConnectedBotUpdate(10);
        expect(refreshPeerSettings).not.toHaveBeenCalled();
    });
    it('publishes and caches peer settings returned by a forced manager refresh', () => __awaiter(void 0, void 0, void 0, function* () {
        const peerId = 30..toPeerId(false);
        const settings = {
            _: 'peerSettings',
            pFlags: { business_bot_can_reply: true },
            business_bot_id: 10
        };
        const dispatchEvent = vi.fn();
        let updateListeners;
        const processLocalUpdate = vi.fn((update) => {
            updateListeners.updatePeerSettings(update);
        });
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            return request.processResult({
                _: 'messages.peerSettings',
                settings,
                chats: [],
                users: []
            });
        }));
        const manager = new AppProfileManager();
        Object.assign(manager, {
            apiManager: { invokeApiSingleProcess },
            apiUpdatesManager: {
                addMultipleEventsListeners: (listeners) => updateListeners = listeners,
                processLocalUpdate
            },
            appChatsManager: { saveApiChats: vi.fn() },
            appPeersManager: {
                getInputPeerById: vi.fn(() => ({ _: 'inputPeerUser' })),
                getOutputPeer: vi.fn(() => ({ _: 'peerUser', user_id: 30 })),
                getPeerId: vi.fn(() => peerId),
                isMonoforum: vi.fn(() => false)
            },
            appStateManager: {
                getState: vi.fn().mockResolvedValue({ botCommands: {} })
            },
            appUsersManager: { saveApiUsers: vi.fn() },
            rootScope: {
                addEventListener: vi.fn(),
                dispatchEvent
            }
        });
        yield manager.after();
        yield manager.refreshPeerSettings(peerId);
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getPeerSettings',
            options: { overwrite: true }
        }));
        expect(processLocalUpdate).toHaveBeenCalledWith({
            _: 'updatePeerSettings',
            peer: { _: 'peerUser', user_id: 30 },
            settings
        });
        expect(manager.peerSettings[peerId]).toBe(settings);
        expect(dispatchEvent).toHaveBeenCalledWith('peer_settings', { peerId, settings });
    }));
});
