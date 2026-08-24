var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
import { createEditBotController, isEditBotDirty, loadEditBotData } from '@components/vueTabs/editBotModel';
function makeData() {
    return {
        botId: 10,
        peerId: 10..toPeerId(false),
        bioMaxLength: 128,
        user: {
            _: 'user',
            id: 10,
            first_name: 'Test Bot',
            pFlags: { bot: true },
            username: 'testbot'
        },
        botInfo: {
            _: 'bots.botInfo',
            name: 'Test Bot',
            about: 'About',
            description: 'Description'
        },
        joinedCommunities: []
    };
}
function makeManagers(overrides = {}) {
    return {
        appUsersManager: Object.assign({ getUser: vi.fn(), updateUsername: vi.fn().mockResolvedValue(undefined) }, overrides.appUsersManager),
        appProfileManager: Object.assign({ getBotInfo: vi.fn(), setBotInfo: vi.fn().mockResolvedValue(undefined), uploadProfilePhoto: vi.fn().mockResolvedValue(undefined) }, overrides.appProfileManager),
        appCommunitiesManager: Object.assign({ getJoinedCommunities: vi.fn().mockResolvedValue([]) }, overrides.appCommunitiesManager)
    };
}
describe('editBotModel', () => {
    it('loads the bot through the domain managers and keeps the bio limit in the model data', () => __awaiter(void 0, void 0, void 0, function* () {
        const user = makeData().user;
        const botInfo = makeData().botInfo;
        const communities = [{ _: 'community', id: 21, title: 'Community', pFlags: {} }];
        const managers = makeManagers({
            appUsersManager: {
                getUser: vi.fn().mockResolvedValue(user)
            },
            appProfileManager: {
                getBotInfo: vi.fn().mockResolvedValue(botInfo)
            },
            appCommunitiesManager: {
                getJoinedCommunities: vi.fn().mockResolvedValue(communities)
            }
        });
        const data = yield loadEditBotData({
            peerId: makeData().peerId,
            bioMaxLength: Promise.resolve(255)
        }, managers);
        expect(data).toMatchObject({
            botId: 10,
            bioMaxLength: 255,
            user,
            botInfo,
            joinedCommunities: communities
        });
        expect(managers.appUsersManager.getUser).toHaveBeenCalledWith(10);
        expect(managers.appProfileManager.getBotInfo).toHaveBeenCalledWith(10);
        expect(managers.appCommunitiesManager.getJoinedCommunities).toHaveBeenCalledOnce();
    }));
    it('marks profile, username, and avatar changes as saveable independently', () => {
        const data = makeData();
        const original = { firstName: 'Test Bot', about: 'About' };
        expect(isEditBotDirty(original, data, false, false)).toBe(false);
        expect(isEditBotDirty(Object.assign(Object.assign({}, original), { firstName: 'Renamed Bot' }), data, false, false)).toBe(true);
        expect(isEditBotDirty(original, data, true, false)).toBe(true);
        expect(isEditBotDirty(original, data, false, true)).toBe(true);
    });
    it('saves bot profile, avatar, and username through managers before closing', () => __awaiter(void 0, void 0, void 0, function* () {
        const data = makeData();
        const managers = makeManagers();
        const close = vi.fn();
        const file = { _: 'inputFile', id: 1, parts: 1, name: 'avatar.jpg', md5_checksum: '' };
        const uploadAvatar = {
            file: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return file; })),
            video: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; })),
            videoStartTs: 1
        };
        const controller = createEditBotController({ data, managers, close });
        yield expect(controller.save({
            draft: { firstName: 'Renamed Bot', about: 'New about' },
            username: 'renamedbot',
            usernameChanged: true,
            uploadAvatar
        })).resolves.toBe(true);
        expect(managers.appProfileManager.setBotInfo).toHaveBeenCalledWith(10, 'Renamed Bot', 'New about');
        expect(managers.appProfileManager.uploadProfilePhoto).toHaveBeenCalledWith({
            file,
            video: undefined,
            videoStartTs: 1,
            botId: 10
        });
        expect(managers.appUsersManager.updateUsername).toHaveBeenCalledWith('renamedbot');
        expect(close).toHaveBeenCalledOnce();
        expect(controller.isSaving()).toBe(false);
    }));
    it('does not start a save after cleanup', () => __awaiter(void 0, void 0, void 0, function* () {
        const data = makeData();
        const managers = makeManagers();
        const controller = createEditBotController({ data, managers, close: vi.fn() });
        controller.dispose();
        yield expect(controller.save({
            draft: { firstName: 'Renamed Bot', about: 'About' },
            username: 'testbot',
            usernameChanged: false
        })).resolves.toBe(false);
        expect(managers.appProfileManager.setBotInfo).not.toHaveBeenCalled();
    }));
});
