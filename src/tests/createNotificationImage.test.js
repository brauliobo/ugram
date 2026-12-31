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
        const managers = ((__m) => { mockBackend({profile: {...__m.appAvatarsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
            appAvatarsManager: {
                downloadAvatar
            },
            appPeersManager: {
                getPeerPhoto: vi.fn().mockResolvedValue(photo)
            }
        });
        mocks.readBlobAsDataURL.mockResolvedValue('data:image/jpeg;base64,YXZhdGFy');
        yield expect(createNotificationImage(managers, 123, 'Peer'))
            .resolves.toBe('data:image/jpeg;base64,YXZhdGFy');
        expect(downloadAvatar).toHaveBeenCalledWith(123, photo, 'photo_small');
        expect(mocks.readBlobAsDataURL).toHaveBeenCalledWith(blob);
    }));
});
