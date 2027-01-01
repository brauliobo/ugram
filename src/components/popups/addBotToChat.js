
import appImManager from '@lib/appImManager';
import appSidebarRight from '@components/sidebarRight';
import confirmationPopup from '@components/confirmationPopup';
import showPickUserPopup from '@components/popups/pickUser';
import { openUserPermissionsTab } from '@components/solidJsTabs/tabs';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import tsNow from '@helpers/tsNow';
import backend from '@backend';
import {BackendErrorKind, ChatRight} from '@backend/model';
function makeMissingParticipant(chat, botId) {
    return backend.model.participant.createMissing(chat, botId, backend.session.peekMyId().toUserId(), tsNow(true));
}
async function getParticipantOrMissing(chat, botId) {
    
        try {
            return {
                participant: await backend.chats.getParticipant(chat.id.toPeerId(true), botId.toPeerId(false)),
                missing: false
            };
        }
        catch (err) {
            if (backend.model.error.kind(err) !== BackendErrorKind.NOT_MEMBER) {
                throw err;
            }
            return {
                participant: makeMissingParticipant(chat, botId),
                missing: true
            };
        }
    
}
export default async function showAddBotToChat(options) {
    
        var _a;
        const scope = (_a = options.scope) !== null && _a !== void 0 ? _a : 'all';
        const [user, userFull] = await Promise.all([
            backend.peers.get(options.botId.toPeerId(false)),
            backend.profile.getFull({peerId: options.botId.toPeerId(false)})
        ]);
        const action = backend.model.peer.addBotToChatAction(user, userFull);
        if (scope === 'all' && !action) {
            return;
        }
        const getRights = (chat) => backend.model.peer.botAdminRightsForChat({
            chat,
            userFull,
            scope,
            requestedRights: options.requestedRights
        });
        return showPickUserPopup({
            titleLangKey: scope === 'groupAdmin' ? 'BotChooseGroup' : (action === null || action === void 0 ? void 0 : action.pickerTitle) || 'SelectChat',
            placeholder: 'SelectChat',
            peerType: ['dialogs'],
            filterPeerTypeBy: (peer) => {
                if (backend.model.peer.isForbidden(peer) || (!backend.model.peer.isChat(peer) && !backend.model.peer.isChannel(peer))) {
                    return false;
                }
                const isBroadcast = backend.model.peer.isChannel(peer) && backend.model.peer.isBroadcast(peer);
                const canAddAsAdmin = backend.model.peer.hasBotAdminRights(getRights(peer)) && backend.model.peer.hasRights(peer, ChatRight.ADD_ADMINS);
                if (scope === 'groupAdmin') {
                    return !isBroadcast && canAddAsAdmin;
                }
                if (scope === 'channelAdmin') {
                    return isBroadcast && canAddAsAdmin;
                }
                if (isBroadcast) {
                    return canAddAsAdmin;
                }
                return canAddAsAdmin || (!backend.model.peer.isBotNoChats(user) && backend.model.peer.hasRights(peer, ChatRight.INVITE_USERS));
            },
            onSelect: async (chosen) => {
                const peerId = chosen[0].peerId;
                const chatId = peerId.toChatId();
                const chat = backend.peers.peek(chatId.toPeerId(true));
                const rights = getRights(chat);
                const canAddAsAdmin = backend.model.peer.hasBotAdminRights(rights) && backend.model.peer.hasRights(chat, ChatRight.ADD_ADMINS);
                if (canAddAsAdmin) {
                    const { participant, missing } = await getParticipantOrMissing(chat, options.botId);
                    if (!backend.model.peer.canOpenBotAdminEditor(chat, missing)) {
                        toastNew({ langPackKey: 'Error.RequestPeer.NoRights.Group' });
                        return;
                    }
                    const existingAdminRights = backend.model.peer.botExistingAdminRights(chat, participant);
                    const initialAdminRights = backend.model.peer.mergeBotAdminRights(rights, existingAdminRights);
                    openUserPermissionsTab(appSidebarRight, chatId, participant, true, {
                        initialAdminRights,
                        existingAdminRights,
                        addingBot: {
                            startParam: options.startParam,
                            sendStartAfterAdmin: scope === 'groupAdmin',
                            existingAdmin: backend.model.participant.isAdmin(participant)
                        }
                    });
                    appSidebarRight.toggleSidebar(true);
                    return;
                }
                await confirmationPopup({
                    titleLangKey: 'AddOneMemberAlertTitle',
                    descriptionLangKey: 'AddMembersAlertNamesText',
                    descriptionLangArgs: [
                        await wrapPeerTitle({ peerId: options.botId.toPeerId(false) }),
                        await wrapPeerTitle({ peerId })
                    ],
                    button: {
                        langKey: 'Add'
                    }
                });
                await backend.bots.addToChat({botPeerId: options.botId, chatPeerId: chatId.toPeerId(true), startParam: options.startParam});
                appImManager.setInnerPeer({ peerId });
            }
        });
    
}
