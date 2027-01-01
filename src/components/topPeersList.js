import {TopPeerCategory} from '@backend/model';
import appDialogsManager from '@lib/appDialogsManager';
import { createSearchGroup } from '@components/searchGroup';
import createContextMenu from '@helpers/dom/createContextMenu';
import {toastNew} from '@components/toast';
import backend from '@backend';
export default function createTopPeersList({ middleware, onFound, group, modifyPeers, className }) {
    const autonomous = !group;
    group !== null && group !== void 0 ? group : (group = createSearchGroup({
        type: 'contacts',
        className: 'search-group-people' + (className ? ' ' + className : ''),
        autonomous,
        onFound,
        noIcons: true,
        middleware,
        scrollableX: true,
        clickable: !!onFound
    }));
    const promise = backend.contacts.getTopPeers(TopPeerCategory.PEOPLE).then((peers) => {
        if (!middleware())
            return;
        if (modifyPeers) {
            peers = modifyPeers(peers.slice());
        }
        peers.forEach((peer) => {
            const { dom } = appDialogsManager.addDialogNew({
                peerId: peer.id,
                container: group.list,
                onlyFirstName: true,
                avatarSize: 'bigger',
                autonomous,
                noIcons: group.noIcons,
                wrapOptions: {
                    middleware
                },
                withStories: true
            });
            dom.subtitleEl.remove();
            createContextMenu({
                listenTo: dom.containerEl,
                middleware,
                buttons: [{
                    icon: 'delete',
                    text: 'SuggestContactsRemove',
                    onClick: async() => {
                        try {
                            await backend.contacts.removeSuggestion(peer.id);
                            dom.containerEl.remove();
                            group.toggle();
                        } catch {
                            toastNew({langPackKey: 'Error.AnError'});
                        }
                    }
                }]
            });
        });
        group.toggle();
    });
    return { group, promise };
}
