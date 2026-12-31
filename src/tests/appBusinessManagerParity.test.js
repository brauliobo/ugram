import AppBusinessManager, {toInputBusinessRecipients, toInputBusinessWorkHours} from '@appManagers/appBusinessManager';

function createManager() {
    const manager = new AppBusinessManager();
    const fullUser = {};
    Object.assign(manager, {
        apiManager: {
            invokeApiSingle: vi.fn(),
            invokeApiSingleProcess: vi.fn((request) => Promise.resolve({links: [], chats: [], users: []}).then((result) => request.processResult(result)))
        },
        appPeersManager: {
            getInputPeerById: vi.fn(() => ({_: 'inputPeerUser', user_id: 17, access_hash: 'hash'})),
            saveApiPeers: vi.fn()
        },
        appUsersManager: {
            getUserInput: vi.fn((userId) => ({_: 'inputUser', user_id: userId, access_hash: `hash-${userId}`}))
        },
        appProfileManager: {
            modifyCachedFullUser: vi.fn((_userId, modify) => modify(fullUser))
        },
        rootScope: {
            myId: {isUser: () => true, toUserId: () => 17},
            dispatchEvent: vi.fn()
        }
    });
    return {manager, fullUser};
}

describe('AppBusinessManager business settings contracts', () => {
    it('normalizes recipient flags from decoded and plain settings shapes', () => {
        const getUserInput = (userId) => ({_: 'inputUser', user_id: userId});
        expect(toInputBusinessRecipients({
            pFlags: {contacts: true},
            users: [10]
        }, getUserInput)).toEqual({
            _: 'inputBusinessRecipients',
            pFlags: {contacts: true},
            users: [getUserInput(10)]
        });
        expect(toInputBusinessRecipients({
            existingChats: true,
            excludeSelected: true,
            users: [20]
        }, getUserInput)).toEqual({
            _: 'inputBusinessRecipients',
            pFlags: {existing_chats: true, exclude_selected: true},
            users: [getUserInput(20)]
        });
    });

    it('loads and mutates business chat links through the manager cache', async() => {
        const {manager} = createManager();
        const link = {_: 'businessChatLink', link: 'hello', message: 'Hello'};
        manager.apiManager.invokeApiSingleProcess.mockImplementationOnce((request) => Promise.resolve({links: [link], chats: [], users: []}).then((result) => request.processResult(result)));
        await expect(manager.getBusinessChatLinks()).resolves.toEqual({links: [link], chats: [], users: []});
        expect(manager.appPeersManager.saveApiPeers).toHaveBeenCalledWith({links: [link], chats: [], users: []});
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('business_chat_links_update', [link]);

        const created = {_: 'businessChatLink', link: 'new', message: 'New'};
        manager.apiManager.invokeApiSingle.mockResolvedValueOnce(created);
        await manager.createBusinessChatLink({message: 'New', entities: [{_: 'messageEntityBold', offset: 0, length: 3}], title: 'Title'});
        expect(manager.apiManager.invokeApiSingle).toHaveBeenCalledWith('account.createBusinessChatLink', {
            link: {
                _: 'inputBusinessChatLink',
                pFlags: {entities: true, title: true},
                message: 'New',
                entities: [{_: 'messageEntityBold', offset: 0, length: 3}],
                title: 'Title'
            }
        });
        expect(manager.businessChatLinks).toEqual([link, created]);

        manager.apiManager.invokeApiSingle.mockResolvedValueOnce({_:'boolTrue'});
        await manager.deleteBusinessChatLink('new');
        expect(manager.businessChatLinks).toEqual([link]);
    });

    it('serializes work hours, location and greeting updates and mirrors success locally', async() => {
        const {manager, fullUser} = createManager();
        manager.apiManager.invokeApiSingle.mockResolvedValue({_:'boolTrue'});
        const hours = {
            timezoneId: 'Europe/Lisbon',
            openNow: true,
            weeklyOpen: [{startMinute: 540, endMinute: 1020}]
        };
        await manager.updateBusinessWorkHours(hours);
        expect(manager.apiManager.invokeApiSingle).toHaveBeenNthCalledWith(1, 'account.updateBusinessWorkHours', {
            flags: 1,
            business_work_hours: toInputBusinessWorkHours(hours)
        });

        await manager.updateBusinessLocation({address: 'Rua A', coordinates: {latitude: 1.2, longitude: 3.4}});
        expect(manager.apiManager.invokeApiSingle).toHaveBeenNthCalledWith(2, 'account.updateBusinessLocation', {
            flags: 3,
            address: 'Rua A',
            geo_point: {_: 'inputGeoPoint', lat: 1.2, long: 3.4}
        });

        await manager.updateBusinessGreetingMessage({
            shortcutId: 7,
            recipients: {contacts: true, users: [10]},
            noActivityDays: 4
        });
        expect(manager.apiManager.invokeApiSingle).toHaveBeenNthCalledWith(3, 'account.updateBusinessGreetingMessage', {
            flags: 1,
            message: {
                _: 'inputBusinessGreetingMessage',
                shortcut_id: 7,
                recipients: {
                    _: 'inputBusinessRecipients',
                    pFlags: {contacts: true},
                    users: [{_: 'inputUser', user_id: 10, access_hash: 'hash-10'}]
                },
                no_activity_days: 4
            }
        });
        expect(fullUser).toEqual({
            business_work_hours: toInputBusinessWorkHours(hours),
            business_location: {
                _: 'businessLocation',
                address: 'Rua A',
                geo_point: {_: 'geoPoint', lat: 1.2, long: 3.4, access_hash: '0'}
            },
            business_greeting_message: {
                _: 'businessGreetingMessage',
                shortcut_id: 7,
                recipients: {_: 'businessRecipients', pFlags: {contacts: true}, users: [10]},
                no_activity_days: 4
            }
        });
    });
});
