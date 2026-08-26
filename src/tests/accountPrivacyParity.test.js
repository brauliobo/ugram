import {describe, expect, it, vi} from 'vitest';
import AppAccountManager from '@appManagers/appAccountManager';
import AppThemesManager from '@appManagers/appThemesManager';
import {AppUsersManager} from '@appManagers/appUsersManager';
import {PasswordManager} from '@appManagers/passwordManager';

function createAccountManager(invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'}), invokeApiSingle = vi.fn().mockResolvedValue({}), invokeApiHashable = vi.fn().mockResolvedValue({})) {
    const manager = new AppAccountManager();
    Object.assign(manager, {
        apiManager: {invokeApi, invokeApiSingle, invokeApiHashable},
        appPeersManager: {getInputPeerById: vi.fn().mockReturnValue({_: 'inputPeerUser', user_id: 7, access_hash: 8})},
        rootScope: {dispatchEvent: vi.fn()}
    });
    return {manager, invokeApi, invokeApiSingle, invokeApiHashable};
}

describe('account and privacy parity manager APIs', () => {
    it('caches auto-download settings and sends preset flags', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue({low: {}, medium: {}, high: {}});
        const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
        const {manager} = createAccountManager(invokeApi, invokeApiSingle);

        const first = manager.getAutoDownloadSettings();
        const second = manager.getAutoDownloadSettings();
        expect(await first).toEqual({low: {}, medium: {}, high: {}});
        expect(await second).toEqual({low: {}, medium: {}, high: {}});
        await manager.saveAutoDownloadSettings({_: 'autoDownloadSettings'}, {high: true});

        expect(invokeApiSingle).toHaveBeenCalledWith('account.getAutoDownloadSettings');
        expect(invokeApi).toHaveBeenCalledWith('account.saveAutoDownloadSettings', {
            flags: 2,
            low: undefined,
            high: true,
            settings: {_: 'autoDownloadSettings'}
        });
    });

    it('owns catalog, sponsored, device-lock and report primitives', async() => {
        const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
        const invokeApiHashable = vi.fn().mockResolvedValue({_: 'emojiList', hash: 3, document_id: []});
        const {manager} = createAccountManager(invokeApi, undefined, invokeApiHashable);
        await manager.getDefaultBackgroundEmojis();
        await manager.getCollectibleEmojiStatuses();
        await manager.toggleSponsoredMessages(false);
        await manager.updateDeviceLocked(60);
        await manager.reportPeer(7, {_: 'inputReportReasonSpam'}, 'spam');

        expect(invokeApiHashable).toHaveBeenNthCalledWith(1, {
            method: 'account.getDefaultBackgroundEmojis',
            params: {hash: 0}
        });
        expect(invokeApiHashable).toHaveBeenNthCalledWith(2, {
            method: 'account.getCollectibleEmojiStatuses',
            params: {hash: 0}
        });
        expect(invokeApi).toHaveBeenNthCalledWith(1, 'account.toggleSponsoredMessages', {enabled: false});
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'account.updateDeviceLocked', {period: 60});
        expect(invokeApi).toHaveBeenNthCalledWith(3, 'account.reportPeer', {
            peer: {_: 'inputPeerUser', user_id: 7, access_hash: 8},
            reason: {_: 'inputReportReasonSpam'},
            message: 'spam'
        });
    });

    it('keeps cloud theme and wallpaper conversions inside the theme manager', async() => {
        const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult({
            _: 'theme',
            id: 12,
            access_hash: 13,
            settings: []
        })));
        const invokeApiHashable = vi.fn().mockResolvedValue({_: 'account.themes', themes: []});
        const manager = new AppThemesManager();
        Object.assign(manager, {
            apiManager: {invokeApi, invokeApiSingleProcess, invokeApiHashable},
            appDocsManager: {saveDoc: vi.fn()}
        });

        await manager.getTheme('cloud-theme');
        await manager.getChatThemes();
        await manager.installWallPaper({_: 'wallPaperNoFile', id: 4}, {_: 'wallPaperSettings', flags: 0});
        await manager.saveThemeToAccount({id: 12, access_hash: 13}, true);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'account.getTheme',
            params: {format: 'macos', theme: {_: 'inputThemeSlug', slug: 'cloud-theme'}}
        }));
        expect(invokeApi).toHaveBeenNthCalledWith(1, 'account.installWallPaper', {
            wallpaper: {_: 'inputWallPaperNoFile', id: 4},
            settings: {_: 'wallPaperSettings', flags: 0}
        });
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'account.saveTheme', {
            theme: {_: 'inputTheme', id: 12, access_hash: 13},
            unsave: true
        });
    });

    it('covers contact status, token, accept and bulk blocking operations', async() => {
        const invokeApi = vi.fn()
            .mockResolvedValueOnce({_: 'user', id: 7, pFlags: {contact: true}})
            .mockResolvedValue({_: 'updates'});
        const invokeApiSingle = vi.fn()
            .mockResolvedValueOnce([{user_id: 7, status: {_: 'userStatusOnline', expires: 100}}])
            .mockResolvedValue({_: 'boolTrue'});
        const manager = new AppUsersManager();
        const user = {_: 'user', id: 7, access_hash: 8, pFlags: {}};
        Object.assign(manager, {
            users: {7: user},
            contactsList: new Set(),
            contactsIndex: {indexObject: vi.fn()},
            peersStorage: {requestPeer: vi.fn(), releasePeer: vi.fn()},
            apiManager: {invokeApi, invokeApiSingle},
            apiUpdatesManager: {processUpdateMessage: vi.fn(), processLocalUpdate: vi.fn()},
            appPeersManager: {
                getInputPeerById: vi.fn().mockReturnValue({_: 'inputPeerUser', user_id: 7, access_hash: 8}),
                getOutputPeer: vi.fn().mockReturnValue({_: 'peerUser', user_id: 7})
            },
            rootScope: {myId: 7, dispatchEvent: vi.fn()},
            timeManager: {getServerTimeOffset: vi.fn().mockReturnValue(0)},
            appStateManager: {pushToState: vi.fn()},
            setUserToStateIfNeeded: vi.fn(),
            onContactUpdated: vi.fn(),
            saveApiUser: vi.fn()
        });
        await manager.getStatuses();
        await manager.importContactToken('token');
        await manager.acceptContact(7);
        await manager.setBlocked([7], 100, true);

        expect(invokeApiSingle).toHaveBeenCalledWith('contacts.getStatuses');
        expect(invokeApi).toHaveBeenCalledWith('contacts.importContactToken', {token: 'token'});
        expect(invokeApi).toHaveBeenCalledWith('contacts.acceptContact', {
            id: {_: 'inputUser', user_id: 7, access_hash: 8}
        });
        expect(invokeApi).toHaveBeenCalledWith('contacts.setBlocked', {
            flags: 1,
            my_stories_from: true,
            id: [{_: 'inputPeerUser', user_id: 7, access_hash: 8}],
            limit: 100
        });
    });

    it('routes password settings through the password manager', async() => {
        const invokeApi = vi.fn().mockResolvedValue({_: 'account.passwordSettings'});
        const manager = new PasswordManager();
        manager.apiManager = {invokeApi};
        const password = {_: 'inputCheckPasswordSRP'};
        await manager.getPasswordSettings(password);
        expect(invokeApi).toHaveBeenCalledWith('account.getPasswordSettings', {password});
    });
});
