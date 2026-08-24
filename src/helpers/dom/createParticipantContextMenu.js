var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
import rootScope from '@lib/rootScope';
import appImManager from '@lib/appImManager';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import { openUserPermissionsTab } from '@components/solidJsTabs/tabs';
import { handleMissingInvitees } from '@components/addChatUsers';
import { isParticipantAdmin, isParticipantCreator } from '@lib/appManagers/utils/chats/isParticipantAdmin';
export default function createParticipantContextMenu(options) {
    const { listenTo, appendTo, onOpen, onClose, slider, chatId, participants, middleware, bannedParticipantAdapter } = options;
    let target, participant, participantPeerId, chat, isBroadcast, isBanned, canChangePermissions, canManageAdmins;
    const openPermissions = (isAdmin) => {
        openUserPermissionsTab(slider, chatId, participant, isAdmin);
    };
    function getButtons() {
        return [{
                icon: 'message',
                text: 'SendMessage',
                onClick: () => {
                    appImManager.setInnerPeer({ peerId: participantPeerId });
                }
            }, {
                icon: 'adduser',
                text: isBroadcast ? 'AddToChannel' : 'AddToGroup',
                onClick: () => {
                    if (isBanned) {
                        rootScope.managers.appChatsManager.addToChat(chatId, participantPeerId)
                            .then((missingInvitees) => {
                            handleMissingInvitees(chatId, missingInvitees);
                        });
                    }
                },
                verify: () => {
                    if (bannedParticipantAdapter || !isBanned) {
                        return false;
                    }
                    return true;
                }
            }, {
                icon: 'promote',
                text: 'SetAsAdmin',
                onClick: () => openPermissions(true),
                verify: () => !bannedParticipantAdapter &&
                    canManageAdmins &&
                    !isParticipantAdmin(participant)
            }, {
                icon: 'admin',
                text: 'EditAdminRights',
                onClick: () => openPermissions(true),
                verify: () => !bannedParticipantAdapter &&
                    isParticipantAdmin(participant) &&
                    canEditAdmin(chat, participant, rootScope.myId)
            }, {
                icon: 'restrict',
                text: 'KickFromSupergroup',
                onClick: () => openPermissions(false),
                verify: () => !bannedParticipantAdapter &&
                    canChangePermissions && (participant._ === 'channelParticipant' ||
                    participant._ === 'chatParticipant' ||
                    (participant._ === 'channelParticipantBanned' && !participant.pFlags.left))
            }, {
                icon: 'delete',
                text: 'Delete',
                onClick: () => {
                    if (isBanned) {
                        if (bannedParticipantAdapter) {
                            return bannedParticipantAdapter.unban(participantPeerId, participant);
                        }
                        rootScope.managers.appChatsManager.editBanned(chatId, participant, {
                            _: 'chatBannedRights',
                            pFlags: {},
                            until_date: 0
                        });
                    }
                },
                verify: () => {
                    if (!isBanned || !canChangePermissions || participantPeerId === rootScope.myId) {
                        return false;
                    }
                    return true;
                }
            }, {
                icon: 'delete',
                text: 'KickFromGroup',
                onClick: () => {
                    rootScope.managers.appChatsManager.kickFromChat(chatId, participantPeerId);
                },
                verify: () => !bannedParticipantAdapter &&
                    canChangePermissions &&
                    participantPeerId !== rootScope.myId &&
                    !isParticipantCreator(participant) &&
                    (!isParticipantAdmin(participant) || canEditAdmin(chat, participant, rootScope.myId)) &&
                    (participant._ === 'channelParticipant' || !isBanned)
            }];
    }
    const buttons = [];
    return createContextMenu({
        listenTo: listenTo,
        appendTo,
        middleware,
        findElement: (e) => target = findUpClassName(e.target, 'chatlist-chat'),
        onOpen: () => __awaiter(this, void 0, void 0, function* () {
            participantPeerId = target.dataset.peerId.toPeerId();
            participant = participants.get(participantPeerId);
            if (bannedParticipantAdapter) {
                isBroadcast = false;
                canChangePermissions = yield bannedParticipantAdapter.hasRights();
                canManageAdmins = false;
            }
            else {
                [chat, isBroadcast, canChangePermissions, canManageAdmins] = yield Promise.all([
                    rootScope.managers.appChatsManager.getChat(chatId),
                    rootScope.managers.appChatsManager.isBroadcast(chatId),
                    rootScope.managers.appChatsManager.hasRights(chatId, 'change_permissions'),
                    rootScope.managers.appChatsManager.hasRights(chatId, 'change_permissions')
                ]);
            }
            target.classList.add('menu-open');
            isBanned = canChangePermissions && participant._ === 'channelParticipantBanned' && participant.pFlags.left;
            buttons.splice(0, Infinity, ...getButtons());
            return onOpen === null || onOpen === void 0 ? void 0 : onOpen();
        }),
        onClose: () => {
            target.classList.remove('menu-open');
            return onClose === null || onClose === void 0 ? void 0 : onClose();
        },
        buttons
    });
}
