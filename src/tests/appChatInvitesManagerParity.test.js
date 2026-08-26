import {describe, expect, it, vi} from 'vitest';
import AppChatInvitesManager from '@appManagers/appChatInvitesManager';

describe('AppChatInvitesManager singular invite lookup', () => {
    it('loads one exported invite through the peer-aware manager boundary', async() => {
        const response = {
            _: 'messages.exportedChatInvite',
            invite: {_: 'chatInviteExported', link: 'https://t.me/+one'},
            users: [{_: 'user', id: 7}]
        };
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult(response)));
        const getInputPeer = vi.fn((chatId) => ({_: 'inputPeerChannel', channel_id: chatId, access_hash: 'hash'}));
        const saveApiUsers = vi.fn();
        const manager = new AppChatInvitesManager();
        Object.assign(manager, {
            apiManager: {invokeApiSingleProcess},
            appChatsManager: {getInputPeer},
            appUsersManager: {saveApiUsers}
        });

        const result = await manager.getExportedChatInvite({
            chatId: 17,
            link: 'https://t.me/+one'
        });

        expect(getInputPeer).toHaveBeenCalledWith(17);
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getExportedChatInvite',
            params: {
                peer: {_: 'inputPeerChannel', channel_id: 17, access_hash: 'hash'},
                link: 'https://t.me/+one'
            }
        }));
        expect(saveApiUsers).toHaveBeenCalledWith(response.users);
        expect(result).toBe(response);
    });
});
