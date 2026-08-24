var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import hasRights from '@appManagers/utils/chats/hasRights';
import { isParticipantAdmin } from '@appManagers/utils/chats/isParticipantAdmin';
import appImManager from '@lib/appImManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import appSidebarRight from '@components/sidebarRight';
import confirmationPopup from '@components/confirmationPopup';
import showPickUserPopup from '@components/popups/pickUser';
import { openUserPermissionsTab } from '@components/solidJsTabs/tabs';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import canOpenBotAdminEditor from '@appManagers/utils/bots/canOpenBotAdminEditor';
import getAddBotToChatAction from '@appManagers/utils/bots/getAddBotToChatAction';
import getBotAdminRightsForChat from '@appManagers/utils/bots/getBotAdminRightsForChat';
import getBotExistingAdminRights from '@appManagers/utils/bots/getBotExistingAdminRights';
import hasBotAdminRights from '@appManagers/utils/bots/hasBotAdminRights';
import mergeBotAdminRights from '@appManagers/utils/bots/mergeBotAdminRights';
import tsNow from '@helpers/tsNow';
function makeMissingParticipant(chat, botId) {
    const date = tsNow(true);
    if (chat._ === 'channel') {
        return {
            _: 'channelParticipant',
            user_id: botId,
            date
        };
    }
    return {
        _: 'chatParticipant',
        user_id: botId,
        inviter_id: rootScope.myId.toUserId(),
        date
    };
}
function getParticipantOrMissing(chat, botId) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            return {
                participant: yield rootScope.managers.appProfileManager.getParticipant(chat.id, botId.toPeerId(false)),
                missing: false
            };
        }
        catch (err) {
            if ((err === null || err === void 0 ? void 0 : err.type) !== 'USER_NOT_PARTICIPANT') {
                throw err;
            }
            return {
                participant: makeMissingParticipant(chat, botId),
                missing: true
            };
        }
    });
}
export default function showAddBotToChat(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const scope = (_a = options.scope) !== null && _a !== void 0 ? _a : 'all';
        const [user, userFull] = yield Promise.all([
            rootScope.managers.appUsersManager.getUser(options.botId),
            rootScope.managers.appProfileManager.getProfile(options.botId)
        ]);
        const action = getAddBotToChatAction(user, userFull);
        if (scope === 'all' && !action) {
            return;
        }
        const getRights = (chat) => getBotAdminRightsForChat({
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
                if (peer._ !== 'chat' && peer._ !== 'channel') {
                    return false;
                }
                const isBroadcast = peer._ === 'channel' && !!peer.pFlags.broadcast;
                const canAddAsAdmin = hasBotAdminRights(getRights(peer)) && hasRights(peer, 'add_admins');
                if (scope === 'groupAdmin') {
                    return !isBroadcast && canAddAsAdmin;
                }
                if (scope === 'channelAdmin') {
                    return isBroadcast && canAddAsAdmin;
                }
                if (isBroadcast) {
                    return canAddAsAdmin;
                }
                return canAddAsAdmin || (!user.pFlags.bot_nochats && hasRights(peer, 'invite_users'));
            },
            onSelect: (chosen) => __awaiter(this, void 0, void 0, function* () {
                const peerId = chosen[0].peerId;
                const chatId = peerId.toChatId();
                const chat = apiManagerProxy.getChat(chatId);
                const isBroadcast = chat._ === 'channel' && !!chat.pFlags.broadcast;
                const rights = getRights(chat);
                const canAddAsAdmin = hasBotAdminRights(rights) && hasRights(chat, 'add_admins');
                if (canAddAsAdmin) {
                    const { participant, missing } = yield getParticipantOrMissing(chat, options.botId);
                    if (!canOpenBotAdminEditor(chat, missing)) {
                        toastNew({ langPackKey: 'Error.RequestPeer.NoRights.Group' });
                        return;
                    }
                    const existingAdminRights = getBotExistingAdminRights(chat, participant);
                    const initialAdminRights = mergeBotAdminRights(rights, existingAdminRights);
                    openUserPermissionsTab(appSidebarRight, chatId, participant, true, {
                        initialAdminRights,
                        existingAdminRights,
                        addingBot: {
                            startParam: options.startParam,
                            sendStartAfterAdmin: scope === 'groupAdmin',
                            existingAdmin: isParticipantAdmin(participant)
                        }
                    });
                    appSidebarRight.toggleSidebar(true);
                    return;
                }
                yield confirmationPopup({
                    titleLangKey: 'AddOneMemberAlertTitle',
                    descriptionLangKey: 'AddMembersAlertNamesText',
                    descriptionLangArgs: [
                        yield wrapPeerTitle({ peerId: options.botId.toPeerId(false) }),
                        yield wrapPeerTitle({ peerId })
                    ],
                    button: {
                        langKey: 'Add'
                    }
                });
                yield rootScope.managers.appMessagesManager.addBotToChat(options.botId, chatId, options.startParam);
                appImManager.setInnerPeer({ peerId });
            })
        });
    });
}
