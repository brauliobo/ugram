var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import isObject from '@helpers/object/isObject';
import rootScope from '@lib/rootScope';
import AppMediaViewer from '@components/mediaViewer';
import AppMediaViewerAvatar from '@components/mediaViewer/avatar';
export default function openAvatarViewer(target, peerId, middleware, item, prevTargets, nextTargets, cachedPhoto, fallbackPhotoId) {
    return __awaiter(this, void 0, void 0, function* () {
        let photo = cachedPhoto || (yield rootScope.managers.appProfileManager.getFullPhoto(peerId));
        if (!middleware() || (photo === null || photo === void 0 ? void 0 : photo._) !== 'photo') {
            return;
        }
        const getTarget = () => {
            const good = Array.from(target.querySelectorAll('img')).find((img) => !img.classList.contains('emoji'));
            return good ? target : null;
        };
        if (peerId.isAnyChat()) {
            const inputFilter = 'inputMessagesFilterChatPhotos';
            let message = isObject(item) ? item : undefined;
            if (!message) {
                message = yield rootScope.managers.appMessagesManager.generateFakeAvatarMessage(peerId, photo);
                if (!middleware())
                    return;
            }
            if (message) {
                // ! гений в деле, костылируем (но это гениально)
                const messagePhoto = message.action.photo;
                if (messagePhoto.id !== photo.id) {
                    message = yield rootScope.managers.appMessagesManager.generateFakeAvatarMessage(peerId, photo);
                    if (!middleware())
                        return;
                }
                const f = (arr) => arr.map((el) => ({
                    element: el.element,
                    mid: el.item.mid,
                    peerId: el.item.peerId
                }));
                new AppMediaViewer()
                    .setSearchContext({
                    peerId,
                    inputFilter: { _: inputFilter }
                })
                    .openMedia({
                    message,
                    target: getTarget(),
                    prevTargets: prevTargets ? f(prevTargets) : undefined,
                    nextTargets: nextTargets ? f(nextTargets) : undefined
                });
                return;
            }
        }
        if (photo) {
            if (!isObject(item) && item && photo.id !== item) {
                photo = yield rootScope.managers.appPhotosManager.getPhoto(item);
            }
            const f = (arr) => arr.map((el) => ({
                element: el.element,
                photoId: el.item
            }));
            new AppMediaViewerAvatar(peerId, fallbackPhotoId).openMedia({
                photoId: photo.id,
                photo,
                target: getTarget(),
                prevTargets: prevTargets ? f(prevTargets) : undefined,
                nextTargets: nextTargets ? f(nextTargets) : undefined
            });
        }
    });
}
