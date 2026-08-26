import AppAccountManager from '@appManagers/appAccountManager';

describe('AppAccountManager group and channel appearance features', () => {
    it('loads channel emoji status lists through hashable manager requests', async() => {
        const invokeApiHashable = vi.fn().mockResolvedValue({_: 'account.emojiStatusesNotModified'});
        const manager = new AppAccountManager();
        Object.assign(manager, {apiManager: {invokeApiHashable}});

        await manager.getChannelDefaultEmojiStatuses();
        await manager.getChannelRestrictedStatusEmojis();

        expect(invokeApiHashable).toHaveBeenNthCalledWith(1, {
            method: 'account.getChannelDefaultEmojiStatuses',
            params: {hash: 0}
        });
        expect(invokeApiHashable).toHaveBeenNthCalledWith(2, {
            method: 'account.getChannelRestrictedStatusEmojis',
            params: {hash: 0}
        });
    });

    it('updates the account color with the peer-color flags and patches the cached user', async() => {
        const invokeApi = vi.fn().mockResolvedValue(true);
        const saveApiUser = vi.fn();
        const user = {_: 'user', id: 1, pFlags: {}};
        const manager = new AppAccountManager();
        Object.assign(manager, {
            apiManager: {invokeApi},
            appUsersManager: {
                getSelf: () => user,
                saveApiUser
            }
        });

        await manager.updateColor({forProfile: true, color: 4, backgroundEmojiId: 55});

        expect(invokeApi).toHaveBeenCalledWith('account.updateColor', {
            flags: 6,
            for_profile: true,
            color: {
                _: 'peerColor',
                flags: 3,
                color: 4,
                background_emoji_id: 55
            }
        });
        expect(saveApiUser).toHaveBeenCalledWith(Object.assign({}, user, {
            profile_color: {
                _: 'peerColor',
                flags: 3,
                color: 4,
                background_emoji_id: 55
            }
        }));
    });
});
