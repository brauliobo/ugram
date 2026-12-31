import {beforeEach, describe, expect, it, vi} from 'vitest';
import {canSaveEditChat, createEditChatController} from '@components/vueTabs/editChatModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function makeChat() {
    return {
        _: 'channel',
        id: 77,
        title: 'Group',
        pFlags: {megagroup: true, creator: true}
    };
}

function makeFull() {
    return {
        _: 'channelFull',
        id: 77,
        about: '',
        pFlags: {},
        location: {
            _: 'channelLocation',
            geo_point: {_: 'geoPoint', lat: 1, long: 2},
            address: 'Old address'
        }
    };
}

describe('edit chat location', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('requires valid coordinates before allowing a location save', () => {
        const base = {
            chat: makeChat(),
            chatFull: makeFull(),
            title: 'Group',
            about: '',
            locationChanged: true,
            canChangeLocation: true,
            locationValid: false,
            isSaving: false
        };

        expect(canSaveEditChat(base)).toBe(false);
        expect(canSaveEditChat(Object.assign({}, base, {locationValid: true}))).toBe(true);
    });

    it('loads and saves channel location through the chat manager', async() => {
        const full = makeFull();
        const editLocation = vi.fn().mockResolvedValue(true);
        const controller = createEditChatController({
            payload: {chatId: 77},
            managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
                appChatsManager: {
                    getChat: vi.fn().mockResolvedValue(makeChat()),
                    isBroadcast: vi.fn().mockResolvedValue(false),
                    editLocation
                },
                appProfileManager: {
                    getChatFull: vi.fn().mockResolvedValue(full)
                }
            })
        });

        await controller.load();
        expect(controller.getSnapshot()).toMatchObject({
            locationAddress: 'Old address',
            locationLatitude: '1',
            locationLongitude: '2',
            locationChanged: false,
            locationValid: true
        });

        controller.setLocationLatitude('8.5');
        controller.setLocationLongitude('-12.25');
        controller.setLocationAddress('  New address  ');
        expect(controller.getSnapshot().locationChanged).toBe(true);
        await expect(controller.save()).resolves.toBe(true);

        expect(editLocation).toHaveBeenCalledWith(77, {
            latitude: 8.5,
            longitude: -12.25,
            address: 'New address'
        });
        expect(controller.getSnapshot().locationChanged).toBe(false);
        controller.dispose();
    });
});
