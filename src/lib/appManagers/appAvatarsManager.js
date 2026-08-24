var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { joinDeepPath } from '@helpers/object/setDeepProperty';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import { AppManager } from '@appManagers/manager';
import chooseProfileVideoSize from '@appManagers/utils/photos/chooseProfileVideoSize';
import SharedObjectUrlCache from '@lib/mainWorker/sharedObjectUrlCache';
import { makeObjectUrlOwner } from '@helpers/objectUrlUtils';
const AVATAR_OBJECT_URL_CACHE_LIMIT = 128;
const AVATAR_OBJECT_URL_CACHE_BYTES_LIMIT = 32 * 1024 * 1024;
export class AppAvatarsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.savedAvatarURLs = {};
    }
    after() {
        this.objectURLCache = new SharedObjectUrlCache({
            getOwner: ({ peerId, size }) => this.getAvatarOwner(peerId, size),
            maxBytes: AVATAR_OBJECT_URL_CACHE_BYTES_LIMIT,
            maxURLs: AVATAR_OBJECT_URL_CACHE_LIMIT,
            onEvict: (key, url) => this.evictAvatar(key, url)
        });
        this.rootScope.addEventListener('avatar_update', ({ peerId, threadId }) => {
            if (threadId) {
                return;
            }
            this.removeFromAvatarsCache(peerId);
        });
    }
    getAvatarOwner(peerId, size) {
        return makeObjectUrlOwner('avatar', this.getAccountNumber(), peerId, size);
    }
    deleteSavedAvatar(peerId, size, expected) {
        const saved = this.savedAvatarURLs[peerId];
        if ((saved === null || saved === void 0 ? void 0 : saved[size]) !== expected) {
            return false;
        }
        delete saved[size];
        if (!Object.keys(saved).length) {
            delete this.savedAvatarURLs[peerId];
        }
        return true;
    }
    cacheAvatarBlob(peerId, size, blobPromise) {
        var _a;
        var _b;
        const saved = (_a = (_b = this.savedAvatarURLs)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {});
        const request = blobPromise.then((blob) => {
            var _a;
            if (!blob || ((_a = this.savedAvatarURLs[peerId]) === null || _a === void 0 ? void 0 : _a[size]) !== request) {
                if (!blob) {
                    this.deleteSavedAvatar(peerId, size, request);
                }
                return;
            }
            const { url, previousUrl } = this.objectURLCache.create({ peerId, size }, blob);
            saved[size] = url;
            this.mirrorAvatar(peerId, size, url, previousUrl);
            return url;
        });
        saved[size] = request;
        request.catch(() => {
            this.deleteSavedAvatar(peerId, size, request);
        });
        return request;
    }
    isAvatarCached(peerId, size) {
        const saved = this.savedAvatarURLs[peerId];
        if (size === undefined) {
            return !!saved;
        }
        const cached = saved && saved[size];
        if (cached && !(cached instanceof Promise)) {
            this.objectURLCache.touch({ peerId, size });
            return true;
        }
        return false;
    }
    removeFromAvatarsCache(peerId) {
        const saved = this.savedAvatarURLs[peerId];
        if (!saved) {
            return;
        }
        delete this.savedAvatarURLs[peerId];
        const previousUrls = Object.values(saved).filter((value) => typeof (value) === 'string');
        for (const size of Object.keys(saved)) {
            this.objectURLCache.delete({ peerId, size });
        }
        this.mirrorAvatarKey('' + peerId, undefined, undefined, previousUrls);
    }
    loadAvatar(peerId, photo, size) {
        var _a;
        var _b;
        const saved = (_a = (_b = this.savedAvatarURLs)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {});
        if (saved[size]) {
            if (!(saved[size] instanceof Promise)) {
                this.objectURLCache.touch({ peerId, size });
            }
            return saved[size];
        }
        return this.cacheAvatarBlob(peerId, size, this.downloadAvatar(peerId, photo, size));
    }
    downloadAvatar(peerId, photo, size) {
        if (size === 'photo_video' || size === 'photo_video_full') {
            const quality = size === 'photo_video_full' ? 'full' : 'preview';
            return this.downloadAvatarVideo(peerId, photo, quality);
        }
        // console.warn('will invoke downloadSmallFile:', peerId);
        const peerPhotoFileLocation = {
            _: 'inputPeerPhotoFileLocation',
            pFlags: {},
            peer: this.appPeersManager.getInputPeerById(peerId),
            photo_id: photo.photo_id
        };
        const downloadOptions = { dcId: photo.dc_id, location: peerPhotoFileLocation };
        if (size === 'photo_big') {
            peerPhotoFileLocation.pFlags.big = true;
            downloadOptions.limitPart = 512 * 1024;
        }
        return this.apiFileManager.download(downloadOptions);
    }
    // Resolve the full Photo (with video_sizes) for an avatar — userProfilePhoto
    // only carries photo_id. For self / contacts photos.getUserPhotos eventually
    // populates it; use cache first, fall back to fetching (users only).
    getFullVideoPhoto(peerId, photo) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            if (!((_a = photo.pFlags) === null || _a === void 0 ? void 0 : _a.has_video))
                return undefined;
            let fullPhoto = this.appPhotosManager.getPhoto(photo.photo_id);
            if (!((_b = fullPhoto === null || fullPhoto === void 0 ? void 0 : fullPhoto.video_sizes) === null || _b === void 0 ? void 0 : _b.length)) {
                if (peerId.isUser()) {
                    const { photos: photoIds } = yield this.appPhotosManager.getUserPhotos(peerId, '0', 1);
                    if (photoIds === null || photoIds === void 0 ? void 0 : photoIds.length) {
                        fullPhoto = this.appPhotosManager.getPhoto(photoIds[0]);
                    }
                }
                else {
                    // Chats/channels carry only photo_id on the chatPhoto; the full Photo (with
                    // video_sizes) lives on chatFull.chat_photo, which getProfileByPeerId fetches
                    // and saveFullPeer stores into the photos cache. Without this the topbar /
                    // chat-list video avatar never resolved for chats (it only re-fetched for users).
                    yield this.appProfileManager.getProfileByPeerId(peerId);
                    fullPhoto = this.appPhotosManager.getPhoto(photo.photo_id);
                }
            }
            return ((_c = fullPhoto === null || fullPhoto === void 0 ? void 0 : fullPhoto.video_sizes) === null || _c === void 0 ? void 0 : _c.length) ? fullPhoto : undefined;
        });
    }
    // video_start_ts (seconds) of the animated profile photo — the frame avatar
    // playback should begin at. Cheap once the avatar video has loaded (the full
    // photo is cached by then).
    getAvatarVideoStartTs(peerId, photo, full) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const fullPhoto = yield this.getFullVideoPhoto(peerId, photo);
            return fullPhoto && ((_a = chooseProfileVideoSize(fullPhoto, full ? 'full' : 'preview')) === null || _a === void 0 ? void 0 : _a.video_start_ts);
        });
    }
    downloadAvatarVideo(peerId_1, photo_1) {
        return __awaiter(this, arguments, void 0, function* (peerId, photo, quality = 'preview') {
            const fullPhoto = yield this.getFullVideoPhoto(peerId, photo);
            if (!fullPhoto)
                return undefined;
            const videoSize = chooseProfileVideoSize(fullPhoto, quality);
            if (!videoSize)
                return undefined;
            return this.apiFileManager.downloadMedia({
                media: fullPhoto,
                thumb: videoSize
            });
        });
    }
    mirrorAvatarKey(key, value, previousUrl, previousUrls) {
        MTProtoMessagePort.getInstance().invokeVoid('mirror', Object.assign(Object.assign(Object.assign({ name: 'avatars', key,
            value }, (previousUrl ? { previousUrl } : {})), ((previousUrls === null || previousUrls === void 0 ? void 0 : previousUrls.length) ? { previousUrls } : {})), { accountNumber: this.getAccountNumber() }));
    }
    mirrorAvatar(peerId, size, value, previousUrl) {
        this.mirrorAvatarKey(joinDeepPath(peerId, size), value, previousUrl);
    }
    evictAvatar({ peerId, size }, url) {
        if (!this.deleteSavedAvatar(peerId, size, url)) {
            return;
        }
        this.mirrorAvatar(peerId, size, undefined, url);
    }
}
