import isObject from '@helpers/object/isObject';
import AppMediaViewer from '@components/mediaViewer';
import AppMediaViewerAvatar from '@components/mediaViewer/avatar';
import backend from '@backend';
import {SearchFilterKind} from '@backend/model';
export default async function openAvatarViewer(target, peerId, middleware, item, prevTargets, nextTargets, cachedPhoto, fallbackPhotoId) {
        let photo = cachedPhoto || (await backend.profile.getFullPhoto(peerId));
        if (!middleware() || !backend.model.media.isPhoto(photo)) {
            return;
        }
        const getTarget = () => {
            const good = Array.from(target.querySelectorAll('img')).find((img) => !img.classList.contains('emoji'));
            return good ? target : null;
        };
        if (peerId.isAnyChat()) {
            const message = isObject(item) && item.action.photo.id === photo.id ? item :
                backend.model.message.buildLocal({
                    service: true,
                    peerId,
                    peerEntity: backend.peers.peek(peerId),
                    avatarPhoto: photo
                });
            const f = (arr) => arr.map((el) => ({
                element: el.element,
                mid: el.item.mid,
                peerId: el.item.peerId
            }));
            new AppMediaViewer()
                .setSearchContext({
                peerId,
                inputFilter: backend.model.input.searchFilter(SearchFilterKind.CHAT_PHOTOS)
            })
                .openMedia({
                message,
                target: getTarget(),
                prevTargets: prevTargets ? f(prevTargets) : undefined,
                nextTargets: nextTargets ? f(nextTargets) : undefined
            });
            return;
        }
        if (photo) {
            if (!isObject(item) && item && photo.id !== item) {
                photo = await backend.files.getPhoto(item);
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
