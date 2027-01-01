
import { i18n, join } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import confirmationPopup from '@components/confirmationPopup';
import { showPickUser2Popup } from '@components/popups/pickUser';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';
import { ChatRight, RequestPeerKind } from '@backend/model';
// Shows the peer picker described by a `keyboardButtonRequestPeer`, applies the
// button's peer-type constraints and (for chats/channels) a confirmation step.
// Resolves with the chosen peer ids; rejects if the user cancels the picker or
// declines the confirmation. The `requestPeerTypeCreateBot` variant is handled
// by the caller — this only covers the user/group/channel selection flow.
export default async function selectRequestPeers({ button, requestingPeerId }) {
    
        const {peerType, maxQuantity} = backend.model.keyboard.buttonDetails(button) || {};
        const peerTypeKind = backend.model.keyboard.requestPeerKind(peerType);
        if (peerTypeKind === RequestPeerKind.CREATE_BOT) {
            throw new Error('REQUEST_PEER_CREATE_BOT_UNSUPPORTED');
        }
        const isRequestingUser = peerTypeKind === RequestPeerKind.USER;
        const isRequestingChannel = peerTypeKind === RequestPeerKind.BROADCAST;
        const isRequestingGroup = peerTypeKind === RequestPeerKind.GROUP;
        let filterPeerTypeBy;
        const _peerType = ['dialogs'];
        if (isRequestingUser) {
            filterPeerTypeBy = (peer) => {
                if (!backend.model.peer.isUser(peer)) {
                    return false;
                }
                if (peerType.bot !== undefined && peerType.bot !== backend.model.peer.isBot(peer)) {
                    return false;
                }
                if (peerType.premium !== undefined && peerType.premium !== backend.model.peer.isPremium(peer)) {
                    return false;
                }
                return true;
            };
            _peerType.push('contacts');
        }
        else {
            let commonChatIds;
            if (isRequestingGroup) {
                const messagesChats = await backend.contacts.getCommonChats({peerId: requestingPeerId, limit: 100});
                commonChatIds = messagesChats.chats.map((chat) => chat.id);
            }
            const rules = backend.model.keyboard.requestPeerRules(peerType);
            filterPeerTypeBy = (peer) => {
                if (backend.model.peer.isForbidden(peer) || (!backend.model.peer.isChannel(peer) && (isRequestingChannel ? true : !backend.model.peer.isChat(peer)))) {
                    return false;
                }
                if (backend.model.peer.isBroadcast(peer) !== isRequestingChannel) {
                    return false;
                }
                if (backend.model.keyboard.isRequestPeerCreatorOnly(peerType) && !backend.model.peer.isCreator(peer)) {
                    return false;
                }
                if (rules?.hasUsername !== undefined && !!backend.model.peer.activeUsernames(peer)[0] !== !!rules.hasUsername) {
                    return false;
                }
                if (peerType.forum !== undefined &&
                    peerType.forum !== backend.model.peer.isForum(peer)) {
                    return false;
                }
                if (rules?.userAdminRights) {
                    for (const action of backend.model.peer.adminRightsKeys(rules.userAdminRights)) {
                        if (!backend.model.peer.hasRights(peer, action)) {
                            return false;
                        }
                    }
                }
                if (backend.model.keyboard.isRequestPeerBotParticipant(peerType)) {
                    if (!commonChatIds.includes(peer.id) && !backend.model.peer.hasRights(peer, ChatRight.INVITE_USERS)) {
                        return false;
                    }
                }
                return true;
            };
        }
        const requestedPeerIds = await showPickUser2Popup({
            peerType: _peerType,
            filterPeerTypeBy,
            multiSelect: true,
            limit: maxQuantity,
            limitCallback: () => {
                toastNew({
                    langPackKey: 'RequestPeer.MultipleLimit',
                    langPackArguments: [
                        i18n(isRequestingUser ? 'RequestPeer.MultipleLimit.Users' : (isRequestingChannel ? 'RequestPeer.MultipleLimit.Channels' : 'RequestPeer.MultipleLimit.Groups'), [maxQuantity])
                    ]
                });
            },
            titleLangKey: isRequestingUser ? 'RequestPeer.Title.Users' : (isRequestingChannel ? 'RequestPeer.Title.Channels' : 'RequestPeer.Title.Groups')
        });
        if (!isRequestingUser) {
            const requestedPeerTitles = await Promise.all(requestedPeerIds.map((peerId) => wrapPeerTitle({ peerId })));
            const joinedTitles = join(requestedPeerTitles, false);
            let joinedTitlesElement;
            if (joinedTitles.length === 1) {
                joinedTitlesElement = joinedTitles[0];
            }
            else {
                joinedTitlesElement = document.createElement('span');
                joinedTitlesElement.append(...joinedTitles);
            }
            const descriptionLangArgs = [
                joinedTitlesElement,
                await wrapPeerTitle({ peerId: requestingPeerId })
            ];
            const descriptionLangKey = 'Chat.Service.PeerRequest.Confirm.Plain';
            await confirmationPopup({
                descriptionLangKey,
                descriptionLangArgs,
                button: {
                    langKey: 'Chat.Service.PeerRequest.Confirm.Ok'
                }
            });
        }
        return requestedPeerIds;
    
}
