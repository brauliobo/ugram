import isObject from '@helpers/object/isObject';
import rootScope from '@lib/rootScope';
import AppMediaViewer from '@components/mediaViewer';
import AppMediaViewerAvatar from '@components/mediaViewer/avatar';
export default async function openAvatarViewer(target, peerId, middleware, item, prevTargets, nextTargets, cachedPhoto, fallbackPhotoId) {
        let photo = cachedPhoto || (await rootScope.managers.appProfileManager.getFullPhoto(peerId));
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
                message = await rootScope.managers.appMessagesManager.generateFakeAvatarMessage(peerId, photo);
                if (!middleware())
                    return;
            }
            if (message) {
                // ! гений в деле, костылируем (но это гениально)
                const messagePhoto = message.action.photo;
                if (messagePhoto.id !== photo.id) {
                    message = await rootScope.managers.appMessagesManager.generateFakeAvatarMessage(peerId, photo);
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
                photo = await rootScope.managers.appPhotosManager.getPhoto(item);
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
    }
