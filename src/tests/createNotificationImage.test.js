var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const mocks = vi.hoisted(() => ({
    readBlobAsDataURL: vi.fn()
}));
vi.mock('@helpers/blob/readBlobAsDataURL', () => ({
    default: mocks.readBlobAsDataURL
}));
import createNotificationImage from '@helpers/createNotificationImage';
import {mockBackend} from '@/tests/helpers/mockBackend';
beforeEach(() => {
    vi.clearAllMocks();
});
describe('createNotificationImage', () => {
    it('uses independent avatar bytes instead of a shared object URL', () => __awaiter(void 0, void 0, void 0, function* () {
        const photo = { _: 'userProfilePhoto' };
        const blob = new Blob(['avatar'], { type: 'image/jpeg' });
        const downloadAvatar = vi.fn().mockResolvedValue(blob);
        mockBackend({
            profile: {
                downloadAvatar
            },
            peers: {
                getPeerPhoto: vi.fn().mockResolvedValue(photo)
            }
        });
        mocks.readBlobAsDataURL.mockResolvedValue('data:image/jpeg;base64,YXZhdGFy');
        yield expect(createNotificationImage(123, 'Peer'))
            .resolves.toBe('data:image/jpeg;base64,YXZhdGFy');
        expect(downloadAvatar).toHaveBeenCalledWith(123, photo, 'photo_small');
        expect(mocks.readBlobAsDataURL).toHaveBeenCalledWith(blob);
    }));

    it('uses the supplied accountBackend instead of the active account backend', async() => {
        const photo = {_: 'userProfilePhoto'};
        const blob = new Blob(['acct2'], {type: 'image/jpeg'});
        const activeGetPeerPhoto = vi.fn();
        mockBackend({
            peers: {getPeerPhoto: activeGetPeerPhoto}
        });
        const account2Backend = {
            peers: {getPeerPhoto: vi.fn().mockResolvedValue(photo)},
            profile: {downloadAvatar: vi.fn().mockResolvedValue(blob)}
        };
        mocks.readBlobAsDataURL.mockResolvedValue('data:image/jpeg;base64,YWNjdDI=');
        await expect(createNotificationImage(456, 'Account2Peer', account2Backend))
            .resolves.toBe('data:image/jpeg;base64,YWNjdDI=');
        expect(account2Backend.peers.getPeerPhoto).toHaveBeenCalledWith(456);
        expect(account2Backend.profile.downloadAvatar).toHaveBeenCalledWith(456, photo, 'photo_small');
        expect(activeGetPeerPhoto).not.toHaveBeenCalled();
    });
});
