var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
const mocks = vi.hoisted(() => ({
    createObjectURL: vi.fn(),
    invokeVoid: vi.fn(),
    registry: undefined,
    revokeObjectURL: vi.fn()
}));
vi.mock('@lib/mainWorker/mainMessagePort', () => ({
    default: {
        getInstance: () => ({
            invokeVoid: mocks.invokeVoid
        })
    }
}));
vi.mock('@lib/mainWorker/objectUrlRegistry', (importOriginal) => __awaiter(void 0, void 0, void 0, function* () {
    const actual = yield importOriginal();
    mocks.registry = new actual.ObjectUrlRegistry({
        createObjectURL: mocks.createObjectURL,
        revokeObjectURL: mocks.revokeObjectURL
    }, 0);
    return Object.assign(Object.assign({}, actual), { default: mocks.registry });
}));
import { releaseSharedObjectURLsWhere, resetSharedObjectURLCaches } from '@lib/mainWorker/sharedObjectUrlCache';
import { AppAvatarsManager } from '@appManagers/appAvatarsManager';
const peerId = 123;
const photo = {
    _: 'userProfilePhoto', dc_id: 2, pFlags: {}, photo_id: 'photo-1'
};
function makeManager() {
    const manager = new AppAvatarsManager();
    const download = vi.fn();
    Object.assign(manager, {
        accountNumber: 2,
        apiFileManager: { download },
        appPeersManager: { getInputPeerById: vi.fn(() => ({ _: 'inputPeerSelf' })) },
        rootScope: { addEventListener: vi.fn() }
    });
    manager.after();
    return { download, manager };
}
beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    let nextUrl = 0;
    mocks.createObjectURL.mockImplementation(() => `blob:avatar/${++nextUrl}`);
});
afterEach(() => {
    resetSharedObjectURLCaches();
    mocks.registry.dispose();
    vi.useRealTimers();
});
describe('AppAvatarsManager object URL lifecycle', () => {
    it('downloads avatar bytes without creating an object URL', () => __awaiter(void 0, void 0, void 0, function* () {
        const { download, manager } = makeManager();
        const blob = new Blob(['notification-avatar']);
        download.mockResolvedValue(blob);
        yield expect(manager.downloadAvatar(peerId, photo, 'photo_small')).resolves.toBe(blob);
        expect(mocks.createObjectURL).not.toHaveBeenCalled();
        expect(manager.isAvatarCached(peerId)).toBe(false);
    }));
    it('deduplicates loads and drops the peer with one mirror message', () => __awaiter(void 0, void 0, void 0, function* () {
        const { download, manager } = makeManager();
        const pending = deferredPromise();
        const blob = new Blob(['avatar']);
        download.mockReturnValue(pending);
        const first = manager.loadAvatar(peerId, photo, 'photo_small');
        expect(manager.loadAvatar(peerId, photo, 'photo_small')).toBe(first);
        expect(download).toHaveBeenCalledOnce();
        pending.resolve(blob);
        yield expect(first).resolves.toBe('blob:avatar/1');
        expect(mocks.createObjectURL).toHaveBeenCalledExactlyOnceWith(blob);
        expect(mocks.invokeVoid).toHaveBeenCalledExactlyOnceWith('mirror', {
            name: 'avatars',
            key: '123\x01photo_small',
            value: 'blob:avatar/1',
            accountNumber: 2
        });
        expect(manager.loadAvatar(peerId, photo, 'photo_small')).toBe('blob:avatar/1');
        expect(manager.isAvatarCached(peerId, 'photo_small')).toBe(true);
        mocks.invokeVoid.mockClear();
        manager.removeFromAvatarsCache(peerId);
        expect(mocks.invokeVoid).toHaveBeenCalledExactlyOnceWith('mirror', {
            name: 'avatars',
            key: '123',
            value: undefined,
            previousUrls: ['blob:avatar/1'],
            accountNumber: 2
        });
        expect(manager.isAvatarCached(peerId)).toBe(false);
        expect(mocks.revokeObjectURL).not.toHaveBeenCalled();
        vi.runOnlyPendingTimers();
        expect(mocks.revokeObjectURL).toHaveBeenCalledWith('blob:avatar/1');
    }));
    it('mirrors an eviction per size with the evicted previous URL', () => __awaiter(void 0, void 0, void 0, function* () {
        const { download, manager } = makeManager();
        download.mockResolvedValue(new Blob(['avatar']));
        yield expect(manager.loadAvatar(peerId, photo, 'photo_small')).resolves.toBe('blob:avatar/1');
        mocks.invokeVoid.mockClear();
        releaseSharedObjectURLsWhere((owner) => owner.startsWith('avatar:'));
        expect(mocks.invokeVoid).toHaveBeenCalledExactlyOnceWith('mirror', {
            name: 'avatars',
            key: '123\x01photo_small',
            value: undefined,
            previousUrl: 'blob:avatar/1',
            accountNumber: 2
        });
        expect(manager.isAvatarCached(peerId, 'photo_small')).toBe(false);
    }));
    it('does not let a stale request overwrite a newer cache generation', () => __awaiter(void 0, void 0, void 0, function* () {
        const { download, manager } = makeManager();
        const stale = deferredPromise();
        const fresh = deferredPromise();
        download.mockReturnValueOnce(stale).mockReturnValueOnce(fresh);
        const staleRequest = manager.loadAvatar(peerId, photo, 'photo_big');
        manager.removeFromAvatarsCache(peerId);
        const freshRequest = manager.loadAvatar(peerId, photo, 'photo_big');
        stale.resolve(new Blob(['stale']));
        yield expect(staleRequest).resolves.toBeUndefined();
        expect(mocks.createObjectURL).not.toHaveBeenCalled();
        const freshBlob = new Blob(['fresh']);
        fresh.resolve(freshBlob);
        yield expect(freshRequest).resolves.toBe('blob:avatar/1');
        expect(mocks.createObjectURL).toHaveBeenCalledExactlyOnceWith(freshBlob);
    }));
});
