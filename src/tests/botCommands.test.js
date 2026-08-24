var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import '@helpers/peerIdPolyfill';
import { AppProfileManager } from '@appManagers/appProfileManager';
import { AppMessagesManager } from '@appManagers/appMessagesManager';
import processPeerFullForCommands from '@components/chat/processPeerFullForCommands';
function makeBotInfo(userId, commands) {
    return {
        _: 'botInfo',
        pFlags: {},
        user_id: userId,
        commands: commands.map(([command, description]) => ({
            _: 'botCommand',
            pFlags: {},
            command,
            description
        }))
    };
}
function makeUserFull(userId, botInfo) {
    return {
        _: 'userFull',
        pFlags: {},
        id: userId,
        bot_info: botInfo
    };
}
function makeProfileManager(peerId_1) {
    return __awaiter(this, arguments, void 0, function* (peerId, botCommands = {}) {
        const manager = new AppProfileManager();
        const dispatchEvent = vi.fn();
        const pushToState = vi.fn();
        let updateListeners;
        Object.assign(manager, {
            apiUpdatesManager: {
                addMultipleEventsListeners: (listeners) => updateListeners = listeners
            },
            appPeersManager: {
                getPeerId: () => peerId
            },
            appStateManager: {
                getState: () => Promise.resolve({ botCommands }),
                pushToState
            },
            rootScope: {
                addEventListener: vi.fn(),
                dispatchEvent
            }
        });
        yield manager.after();
        return { dispatchEvent, manager, pushToState, updateListeners };
    });
}
describe('bot commands', () => {
    it('keeps the complete command list and its server order', () => {
        const botId = 100;
        const peerId = botId.toPeerId(false);
        const full = makeUserFull(botId, makeBotInfo(botId, [
            ['start', 'First'],
            ['settings', 'Settings'],
            ['start', 'Second']
        ]));
        expect(processPeerFullForCommands(peerId, full).map(({ name, description }) => [name, description])).toEqual([
            ['/start', 'First'],
            ['/settings', 'Settings'],
            ['/start', 'Second']
        ]);
    });
    it('filters commands without reordering commands from multiple bots', () => {
        const firstBotId = 100;
        const secondBotId = 200;
        const peerId = 300..toPeerId(true);
        const full = {
            _: 'chatFull',
            bot_info: [
                makeBotInfo(firstBotId, [['start', 'First'], ['status', 'Status']]),
                makeBotInfo(secondBotId, [['settings', 'Settings'], ['stop', 'Stop']])
            ]
        };
        expect(processPeerFullForCommands(peerId, full, '/s').map(({ peerId, name }) => [peerId, name])).toEqual([
            [firstBotId.toPeerId(false), '/start'],
            [firstBotId.toPeerId(false), '/status'],
            [secondBotId.toPeerId(false), '/settings'],
            [secondBotId.toPeerId(false), '/stop']
        ]);
    });
    it('exposes the ephemeral flag to command autocomplete', () => {
        const botId = 100;
        const peerId = 300..toPeerId(true);
        const botInfo = makeBotInfo(botId, [
            ['public', 'Public'],
            ['private', 'Private']
        ]);
        botInfo.commands[1].pFlags.ephemeral = true;
        expect(processPeerFullForCommands(peerId, {
            _: 'chatFull',
            bot_info: [botInfo]
        }).map(({ name, ephemeral }) => [name, ephemeral])).toEqual([
            ['/public', false],
            ['/private', true]
        ]);
    });
    it('applies updateBotCommands received before the full peer is loaded', () => __awaiter(void 0, void 0, void 0, function* () {
        const botId = 100;
        const peerId = botId.toPeerId(false);
        const { manager, pushToState, updateListeners } = yield makeProfileManager(peerId);
        const commands = [{ _: 'botCommand', pFlags: {}, command: 'new', description: 'New' }];
        updateListeners.updateBotCommands({
            _: 'updateBotCommands',
            peer: { _: 'peerUser', user_id: botId },
            bot_id: botId,
            commands
        });
        const full = makeUserFull(botId, makeBotInfo(botId, [['start', 'Start']]));
        expect(manager.applyCachedBotCommands(peerId, full)).toBe(true);
        expect(full.bot_info.commands).toBe(commands);
        expect(pushToState).toHaveBeenCalledWith('botCommands', {
            [peerId]: { [botId]: commands }
        });
    }));
    it('clears cached commands and notifies the open peer', () => __awaiter(void 0, void 0, void 0, function* () {
        const botId = 100;
        const peerId = botId.toPeerId(false);
        const { dispatchEvent, manager, updateListeners } = yield makeProfileManager(peerId);
        const full = makeUserFull(botId, makeBotInfo(botId, [['start', 'Start']]));
        const commands = [];
        manager.usersFull[botId] = full;
        updateListeners.updateBotCommands({
            _: 'updateBotCommands',
            peer: { _: 'peerUser', user_id: botId },
            bot_id: botId,
            commands
        });
        expect(full.bot_info.commands).toBe(commands);
        expect(dispatchEvent).toHaveBeenCalledWith('user_full_update', botId);
    }));
    it('restores cached commands after the manager is restarted', () => __awaiter(void 0, void 0, void 0, function* () {
        const botId = 100;
        const peerId = botId.toPeerId(false);
        const commands = [{ _: 'botCommand', pFlags: {}, command: 'new', description: 'New' }];
        const botCommands = {};
        const { updateListeners } = yield makeProfileManager(peerId, botCommands);
        updateListeners.updateBotCommands({
            _: 'updateBotCommands',
            peer: { _: 'peerUser', user_id: botId },
            bot_id: botId,
            commands
        });
        const { manager: restartedManager } = yield makeProfileManager(peerId, botCommands);
        const full = makeUserFull(botId, makeBotInfo(botId, [['start', 'Start']]));
        expect(restartedManager.applyCachedBotCommands(peerId, full)).toBe(true);
        expect(full.bot_info.commands).toBe(commands);
    }));
    it('clears persisted commands together with dialogs but not on initialization', () => __awaiter(void 0, void 0, void 0, function* () {
        const botId = 100;
        const peerId = botId.toPeerId(false);
        const commands = [{ _: 'botCommand', pFlags: {}, command: 'new', description: 'New' }];
        const { manager: profileManager, pushToState } = yield makeProfileManager(peerId, {
            [peerId]: { [botId]: commands }
        });
        const messagesManager = new AppMessagesManager();
        const clearDialogs = vi.fn();
        Object.assign(messagesManager, {
            appProfileManager: profileManager,
            dialogsStorage: { clear: clearDialogs },
            filtersStorage: { clear: vi.fn() }
        });
        messagesManager.clear(true);
        expect(pushToState).not.toHaveBeenCalled();
        messagesManager.clear();
        expect(clearDialogs).toHaveBeenLastCalledWith(undefined);
        expect(pushToState).toHaveBeenCalledWith('botCommands', {});
        const full = makeUserFull(botId, makeBotInfo(botId, [['start', 'Start']]));
        expect(profileManager.applyCachedBotCommands(peerId, full)).toBe(false);
    }));
});
