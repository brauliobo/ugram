import {joinDeepPath} from '@helpers/object/setDeepProperty';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {AppManager} from '@appManagers/manager';
import chooseProfileVideoSize from '@appManagers/utils/photos/chooseProfileVideoSize';
import SharedObjectUrlCache, {SHARED_OBJECT_URL_CACHE_LIMITS} from '@lib/mainWorker/sharedObjectUrlCache';
import {makeObjectUrlOwner} from '@helpers/objectUrlUtils';
import {getFileNameByLocation} from '@helpers/fileName';
export class AppAvatarsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.savedAvatarURLs = {};
        this.savedAvatarPhotoIds = {};
    }
    after() {
        this.objectURLCache = new SharedObjectUrlCache({
            getOwner: ({peerId, size}) => this.getAvatarOwner(peerId, size),
            maxBytes: SHARED_OBJECT_URL_CACHE_LIMITS.avatars.maxBytes,
            maxURLs: SHARED_OBJECT_URL_CACHE_LIMITS.avatars.maxURLs,
            onEvict: (key, url) => this.evictAvatar(key, url)
        });
        this.rootScope.addEventListener('avatar_update', ({peerId, threadId}) => {
            if(threadId) {
                return;
            }
            this.removeFromAvatarsCache(peerId);
        });
    }
    getAvatarOwner(peerId, size) {
        return makeObjectUrlOwner('avatar', this.getAccountNumber(), peerId, size);
    }
    deleteSavedAvatarPhotoId(peerId, size) {
        const photoIds = this.savedAvatarPhotoIds[peerId];
        if(!photoIds) {
            return;
        }
        delete photoIds[size];
        if(!Object.keys(photoIds).length) {
            delete this.savedAvatarPhotoIds[peerId];
        }
    }
    deleteSavedAvatar(peerId, size, expected) {
        const saved = this.savedAvatarURLs[peerId];
        if((saved === null || saved === void 0 ? void 0 : saved[size]) !== expected) {
            return false;
        }
        delete saved[size];
        this.deleteSavedAvatarPhotoId(peerId, size);
        if(!Object.keys(saved).length) {
            delete this.savedAvatarURLs[peerId];
        }
        return true;
    }
    cacheAvatarBlob(peerId, size, blobPromise, photoId) {
        var _a;
        var _b;
        const saved = (_a = (_b = this.savedAvatarURLs)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {});
        if(photoId !== undefined) {
            const photoIds = this.savedAvatarPhotoIds[peerId] || (this.savedAvatarPhotoIds[peerId] = {});
            photoIds[size] = photoId;
        }
        const request = blobPromise.then((blob) => {
            var _a;
            const hasValidBlob = !!(blob && blob.size > 0);
            if(!hasValidBlob || ((_a = this.savedAvatarURLs[peerId]) === null || _a === void 0 ? void 0 : _a[size]) !== request) {
                if(!hasValidBlob) {
                    this.deleteSavedAvatar(peerId, size, request);
                }
                return;
            }
            const {url, previousUrl} = this.objectURLCache.create({peerId, size}, blob);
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
        if(size === undefined) {
            return !!saved;
        }
        const cached = saved && saved[size];
        if(cached && !(cached instanceof Promise)) {
            this.objectURLCache.touch({peerId, size});
            return true;
        }
        return false;
    }
    removeFromAvatarsCache(peerId) {
        const saved = this.savedAvatarURLs[peerId];
        if(!saved) {
            return;
        }
        delete this.savedAvatarURLs[peerId];
        delete this.savedAvatarPhotoIds[peerId];
        const previousUrls = Object.values(saved).filter((value) => typeof(value) === 'string');
        for(const size of Object.keys(saved)) {
            this.objectURLCache.delete({peerId, size});
        }
        this.mirrorAvatarKey('' + peerId, undefined, undefined, previousUrls);
    }
    async invalidateAvatar(peerId, size, expectedUrl, options = {}) {
        const saved = this.savedAvatarURLs[peerId];
        const current = saved?.[size];
        let invalidatedUrl;
        if(current !== undefined) {
            const matchesExpected = expectedUrl === undefined || current === expectedUrl;
            if(matchesExpected) {
                if(typeof current === 'string') {
                    invalidatedUrl = current;
                }
                if(!this.objectURLCache.delete({peerId, size}, typeof current === 'string' ? current : undefined)) {
                    if(this.deleteSavedAvatar(peerId, size, current)) {
                        this.mirrorAvatar(peerId, size, undefined, invalidatedUrl || expectedUrl);
                    }
                }
            }
        }
        else if(expectedUrl) {
            this.mirrorAvatar(peerId, size, undefined, expectedUrl);
        }
        if(options.dropDiskCache && options.photo?.photo_id && size !== 'photo_video' && size !== 'photo_video_full') {
            const fileName = getFileNameByLocation({
                _: 'inputPeerPhotoFileLocation',
                pFlags: size === 'photo_big' ? {big: true} : {},
                photo_id: options.photo.photo_id
            });
            if(fileName && typeof this.apiFileManager?.delete === 'function') {
                await Promise.resolve(this.apiFileManager.delete(fileName)).catch(() => {});
            }
        }
    }
    mirrorAll(port) {
        const snapshot = {};
        for(const peerId in this.savedAvatarURLs) {
            const saved = this.savedAvatarURLs[peerId];
            let peerSnapshot;
            for(const size in saved) {
                const value = saved[size];
                if(typeof value === 'string') {
                    peerSnapshot || (peerSnapshot = {});
                    peerSnapshot[size] = value;
                }
            }
            if(peerSnapshot) {
                snapshot[peerId] = peerSnapshot;
            }
        }
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'avatars',
            value: snapshot,
            accountNumber: this.getAccountNumber()
        }, port);
    }
    loadAvatar(peerId, photo, size) {
        var _a;
        var _b;
        const photoId = photo?.photo_id;
        const saved = (_a = (_b = this.savedAvatarURLs)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {});
        const savedPhotoId = this.savedAvatarPhotoIds[peerId]?.[size];
        if(saved[size]) {
            if(photoId !== undefined && savedPhotoId !== undefined && savedPhotoId !== photoId) {
                const stale = saved[size];
                if(!this.objectURLCache.delete({peerId, size}, typeof stale === 'string' ? stale : undefined)) {
                    this.deleteSavedAvatar(peerId, size, stale);
                    if(typeof stale === 'string') {
                        this.mirrorAvatar(peerId, size, undefined, stale);
                    }
                }
            }
            else {
                if(!(saved[size] instanceof Promise)) {
                    this.objectURLCache.touch({peerId, size});
                }
                return saved[size];
            }
        }
        return this.cacheAvatarBlob(peerId, size, this.downloadAvatar(peerId, photo, size), photoId);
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
    async getFullVideoPhoto(peerId, photo) {
        var _a, _b, _c;
        if (!((_a = photo.pFlags) === null || _a === void 0 ? void 0 : _a.has_video))
            return undefined;
        let fullPhoto = this.appPhotosManager.getPhoto(photo.photo_id);
        if (!((_b = fullPhoto === null || fullPhoto === void 0 ? void 0 : fullPhoto.video_sizes) === null || _b === void 0 ? void 0 : _b.length)) {
            if (peerId.isUser()) {
                const { photos: photoIds } = await this.appPhotosManager.getUserPhotos(peerId, '0', 1);
                if (photoIds === null || photoIds === void 0 ? void 0 : photoIds.length) {
                    fullPhoto = this.appPhotosManager.getPhoto(photoIds[0]);
                }
            }
            else {
                // Chats/channels carry only photo_id on the chatPhoto; the full Photo (with
                // video_sizes) lives on chatFull.chat_photo, which getProfileByPeerId fetches
                // and saveFullPeer stores into the photos cache. Without this the topbar /
                // chat-list video avatar never resolved for chats (it only re-fetched for users).
                await this.appProfileManager.getProfileByPeerId(peerId);
                fullPhoto = this.appPhotosManager.getPhoto(photo.photo_id);
            }
        }
        return ((_c = fullPhoto === null || fullPhoto === void 0 ? void 0 : fullPhoto.video_sizes) === null || _c === void 0 ? void 0 : _c.length) ? fullPhoto : undefined;
    }
    // video_start_ts (seconds) of the animated profile photo — the frame avatar
    // playback should begin at. Cheap once the avatar video has loaded (the full
    // photo is cached by then).
    async getAvatarVideoStartTs(peerId, photo, full) {
        var _a;
        const fullPhoto = await this.getFullVideoPhoto(peerId, photo);
        return fullPhoto && ((_a = chooseProfileVideoSize(fullPhoto, full ? 'full' : 'preview')) === null || _a === void 0 ? void 0 : _a.video_start_ts);
    }
    async downloadAvatarVideo(peerId, photo, quality = 'preview') {
        const fullPhoto = await this.getFullVideoPhoto(peerId, photo);
        if (!fullPhoto)
            return undefined;
        const videoSize = chooseProfileVideoSize(fullPhoto, quality);
        if (!videoSize)
            return undefined;
        return this.apiFileManager.downloadMedia({
            media: fullPhoto,
            thumb: videoSize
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
