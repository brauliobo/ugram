import ListLoader from '@helpers/listLoader';
import backend from '@backend';
export default class AvatarListLoader extends ListLoader {
    constructor(options) {
        super(Object.assign(Object.assign({}, options), { loadMore: (anchor, older, loadCount) => {
                if (this.peerId.isAnyChat() || !older)
                    return Promise.resolve({ count: 0, items: [] }); // ! это значит, что открыло аватар чата, но следующих фотографий нет.
                const maxId = anchor === null || anchor === void 0 ? void 0 : anchor.photoId;
                // The public (fallback) photo isn't part of the user's photo sequence and
                // is always the LAST item — never page from it. getUserPhotos(max_id) would
                // re-return earlier photos as duplicates, and nothing follows the fallback.
                if (maxId !== undefined && maxId === this.fallbackPhotoId) {
                    const count = this.previous.length + (this.current ? 1 : 0) + this.next.length;
                    return Promise.resolve({ count, items: [] });
                }
                return backend.profile.getPhotos({peerId: this.peerId, cursor: maxId, limit: loadCount}).then((value) => {
                    const items = value.photos
                        .filter((photoId) => photoId !== this.fallbackPhotoId)
                        .map((photoId) => {
                        return { element: null, photoId };
                    });
                    let count = value.count;
                    if (this.fallbackPhotoId) {
                        // One extra item beyond the real photos.
                        if (count !== undefined)
                            count += 1;
                        // Append the public photo once, after the last real page.
                        if (!this.fallbackAppended && value.photos.length < loadCount) {
                            items.push({ element: null, photoId: this.fallbackPhotoId });
                            this.fallbackAppended = true;
                        }
                    }
                    return { count, items };
                });
            } }));
        this.loadedAllUp = true;
        this.peerId = options.peerId;
        this.fallbackPhotoId = options.fallbackPhotoId;
    }
}
