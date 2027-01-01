import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
import appImManager from '@lib/appImManager';
import { openUserPermissionsTab } from '@components/solidJsTabs/tabs';
import { handleMissingInvitees } from '@components/addChatUsers';
import backend from '@backend';
import {ChatRight, ParticipantRole} from '@backend/model';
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
                        backend.chats.addMembers({peerId: chatId.toPeerId(true), memberIds: [participantPeerId]})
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
                    !backend.model.participant.isAdmin(participant)
            }, {
                icon: 'admin',
                text: 'EditAdminRights',
                onClick: () => openPermissions(true),
                verify: () => !bannedParticipantAdapter &&
                    backend.model.participant.isAdmin(participant) &&
                    backend.model.participant.canEditAdmin(chat, participant, backend.session.peekMyId())
            }, {
                icon: 'restrict',
                text: 'KickFromSupergroup',
                onClick: () => openPermissions(false),
                verify: () => {
                    if (bannedParticipantAdapter || !canChangePermissions) {
                        return false;
                    }
                    const role = backend.model.participant.role(participant);
                    return (role === ParticipantRole.MEMBER && !backend.model.participant.isSelf(participant)) ||
                        (role === ParticipantRole.BANNED && !backend.model.participant.isLeft(participant));
                }
            }, {
                icon: 'delete',
                text: 'Delete',
                onClick: () => {
                    if (isBanned) {
                        if (bannedParticipantAdapter) {
                            return bannedParticipantAdapter.unban(participantPeerId, participant);
                        }
                        backend.chats.editBanned({peerId: chatId.toPeerId(true), memberPeerId: participant, bannedRights: backend.model.input.chatBannedRights()});
                    }
                },
                verify: () => {
                    if (!isBanned || !canChangePermissions || participantPeerId === backend.session.peekMyId()) {
                        return false;
                    }
                    return true;
                }
            }, {
                icon: 'delete',
                text: 'KickFromGroup',
                onClick: () => {
                    backend.chats.removeMember(chatId.toPeerId(true), participantPeerId);
                },
                verify: () => !bannedParticipantAdapter &&
                    canChangePermissions &&
                    participantPeerId !== backend.session.peekMyId() &&
                    !backend.model.participant.isCreator(participant) &&
                    (!backend.model.participant.isAdmin(participant) || backend.model.participant.canEditAdmin(chat, participant, backend.session.peekMyId())) &&
                    (backend.model.participant.role(participant) === ParticipantRole.MEMBER || !isBanned)
            }];
    }
    const buttons = [];
    return createContextMenu({
        listenTo: listenTo,
        appendTo,
        middleware,
        findElement: (e) => target = findUpClassName(e.target, 'chatlist-chat'),
        onOpen: async () => {
            participantPeerId = target.dataset.peerId.toPeerId();
            participant = participants.get(participantPeerId);
            if (bannedParticipantAdapter) {
                isBroadcast = false;
                canChangePermissions = await bannedParticipantAdapter.hasRights();
                canManageAdmins = false;
            }
            else {
                [chat, isBroadcast, canChangePermissions, canManageAdmins] = await Promise.all([
                    backend.chats.getChat(chatId),
                    backend.chats.isBroadcast(chatId),
                    backend.chats.hasRights(chatId, ChatRight.CHANGE_PERMISSIONS),
                    backend.chats.hasRights(chatId, ChatRight.CHANGE_PERMISSIONS)
                ]);
            }
            target.classList.add('menu-open');
            isBanned = canChangePermissions && backend.model.participant.isBanned(participant);
            buttons.splice(0, Infinity, ...getButtons());
            return onOpen === null || onOpen === void 0 ? void 0 : onOpen();
        },
        onClose: () => {
            target.classList.remove('menu-open');
            return onClose === null || onClose === void 0 ? void 0 : onClose();
        },
        buttons
    });
}
