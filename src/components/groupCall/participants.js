var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupGroupCall from '.';
import { getOverlayRoot } from '@helpers/appWindow';
import filterAsync from '@helpers/array/filterAsync';
import contextMenuController from '@helpers/contextMenuController';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import { addFullScreenListener, isFullScreen } from '@helpers/dom/fullScreen';
import noop from '@helpers/noop';
import safeAssign from '@helpers/object/safeAssign';
import positionMenu from '@helpers/positionMenu';
import ScrollableLoader from '@helpers/scrollableLoader';
import appImManager from '@lib/appImManager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import rootScope from '@lib/rootScope';
import { ButtonMenuSync } from '@components/buttonMenu';
import confirmationPopup from '@components/confirmationPopup';
import PeerTitle from '@components/peerTitle';
import PopupElement from '@components/popups';
import Scrollable from '@components/scrollable';
import GroupCallParticipantsList from '@components/groupCall/participantsList';
import GroupCallParticipantsVideoElement from '@components/groupCall/participantVideos';
export class GroupCallParticipantContextMenu {
    constructor(options) {
        this.onOpenProfileClick = () => {
            const popup = PopupElement.getPopups(PopupGroupCall)[0];
            if (popup) {
                popup.hide();
            }
            appImManager.setInnerPeer({ peerId: this.targetPeerId });
        };
        this.toggleParticipantMuted = (muted) => {
            this.instance.editParticipant(this.participant, {
                muted
            });
        };
        this.buttons = [{
                icon: 'gc_microphoneoff',
                text: 'VoiceChat.MutePeer',
                verify: () => this.canManageCall && this.participant.pFlags.can_self_unmute,
                onClick: () => this.toggleParticipantMuted(true)
            }, {
                icon: 'gc_microphone',
                text: 'VoiceChat.UnmutePeer',
                verify: () => this.canManageCall && !this.participant.pFlags.can_self_unmute,
                onClick: () => this.toggleParticipantMuted(false)
            }, {
                icon: 'gc_microphoneoff',
                text: 'VoiceChat.MuteForMe',
                verify: () => !this.canManageCall && !this.participant.pFlags.muted_by_you,
                onClick: () => this.toggleParticipantMuted(true)
            }, {
                icon: 'gc_microphone',
                text: 'VoiceChat.UnmuteForMe',
                verify: () => !this.canManageCall && this.participant.pFlags.muted_by_you,
                onClick: () => this.toggleParticipantMuted(false)
            }, {
                icon: 'newprivate',
                text: 'VoiceChat.OpenProfile',
                verify: () => true,
                onClick: this.onOpenProfileClick
            }, {
                icon: 'deleteuser',
                className: 'danger',
                text: 'VoiceChat.RemovePeer',
                verify: () => this.managers.appChatsManager.hasRights(this.chatId, 'ban_users'),
                onClick: () => __awaiter(this, void 0, void 0, function* () {
                    confirmationPopup({
                        peerId: this.targetPeerId,
                        title: new PeerTitle({ peerId: this.targetPeerId }).element,
                        descriptionLangKey: (yield this.managers.appChatsManager.isBroadcast(this.chatId)) ? 'VoiceChat.RemovePeer.Confirm.Channel' : 'VoiceChat.RemovePeer.Confirm',
                        descriptionLangArgs: [new PeerTitle({ peerId: this.targetPeerId }).element],
                        button: {
                            langKey: 'VoiceChat.RemovePeer.Confirm.OK',
                            isDanger: true
                        }
                    }).then(() => {
                        this.managers.appChatsManager.kickFromChat(this.chatId, this.targetPeerId);
                    }, noop);
                })
            }];
        const { listenerSetter } = options;
        this.managers = options.managers;
        this.instance = options.instance;
        this.chatId = this.instance.chatId;
        this.element = ButtonMenuSync({ buttons: this.buttons, listenerSetter });
        this.element.classList.add('group-call-participant-menu', 'night');
        attachContextMenuListener({
            element: options.onContextElement,
            callback: (e) => __awaiter(this, void 0, void 0, function* () {
                const li = findUpClassName(e.target, 'group-call-participant');
                if (!li) {
                    return;
                }
                if (this.element.parentElement !== appendTo) {
                    appendTo.append(this.element);
                }
                cancelEvent(e);
                const peerId = this.targetPeerId = li.dataset.peerId.toPeerId();
                this.participant = yield this.instance.getParticipantByPeerId(peerId);
                if (this.participant.pFlags.self) {
                    return;
                }
                this.canManageCall = yield this.managers.appChatsManager.hasRights(this.chatId, 'manage_call');
                yield filterAsync(this.buttons, (button) => __awaiter(this, void 0, void 0, function* () {
                    const good = yield button.verify(peerId);
                    button.element.classList.toggle('hide', !good);
                    return good;
                }));
                positionMenu(e.touches ? e.touches[0] : e, this.element, 'right');
                contextMenuController.openBtnMenu(this.element);
            }),
            listenerSetter
        });
        listenerSetter.add(rootScope)('group_call_participant', ({ groupCallId, participant }) => {
            if (this.instance.id === groupCallId) {
                const peerId = getPeerId(participant.peer);
                if (this.targetPeerId === peerId) {
                    contextMenuController.close();
                }
            }
        });
        let appendTo = getOverlayRoot();
        addFullScreenListener(document.body, () => {
            const isFull = isFullScreen();
            appendTo = isFull ? PopupElement.getPopups(PopupGroupCall)[0].getContainer() : getOverlayRoot();
            if (!isFull) {
                contextMenuController.close();
            }
        }, listenerSetter);
    }
}
;
export default class GroupCallParticipantsElement {
    constructor(options) {
        safeAssign(this, options);
        const className = 'group-call-participants';
        const scrollable = new Scrollable(undefined);
        scrollable.container.classList.add(className + '-scrollable');
        const container = this.container = document.createElement('div');
        container.classList.add(className);
        // const invite = Button(`btn-primary btn-transparent ${className}-invite`, {icon: 'adduser', text: 'VoiceChat.Invite.InviteMembers'});
        const sortedList = this.sortedList = new GroupCallParticipantsList(this.instance);
        const { instance, listenerSetter } = this;
        this.contextMenu = new GroupCallParticipantContextMenu(Object.assign(Object.assign({}, options), { onContextElement: sortedList.list, listenerSetter,
            instance }));
        this.groupCallParticipantsVideo = new GroupCallParticipantsVideoElement(Object.assign(Object.assign({}, options), { appendTo: scrollable.container, displayPinned: false }));
        scrollable.append(/* invite,  */ sortedList.list);
        container.append(scrollable.container);
        options.appendTo.append(container);
        listenerSetter.add(rootScope)('group_call_participant', ({ groupCallId, participant }) => {
            if (this.instance.id === groupCallId) {
                this.updateParticipant(participant);
            }
        });
        const scrollableLoader = new ScrollableLoader({
            scrollable,
            getPromise: () => {
                return this.managers.appGroupCallsManager.getGroupCallParticipants(this.instance.id).then(({ participants, isEnd }) => {
                    participants.forEach((participant) => {
                        this.updateParticipant(participant);
                    });
                    return isEnd;
                });
            }
        });
        this.setInstance(instance);
    }
    updateParticipant(participant) {
        const peerId = getPeerId(participant.peer);
        const has = this.sortedList.has(peerId);
        if (participant.pFlags.left) {
            if (has) {
                this.sortedList.delete(peerId);
            }
            return;
        }
        if (!has) {
            this.sortedList.add(peerId);
            return;
        }
        this.sortedList.update(peerId);
    }
    setInstance(instance) {
        return __awaiter(this, void 0, void 0, function* () {
            // @ts-ignore
            /* const users = appUsersManager.users;
            for(const userId in users) {
              const participant: GroupCallParticipant = {
                _: 'groupCallParticipant',
                date: 0,
                peer: {_: 'peerUser', user_id: userId.toPeerId()},
                pFlags: {
                  muted: true
                },
                source: 1
              };
        
              instance.participants.set(userId.toPeerId(), participant);
              this.updateParticipant(participant);
            } */
            const participants = yield instance.participants;
            participants.forEach((participant) => {
                this.updateParticipant(participant);
            });
        });
    }
    destroy() {
        this.sortedList.destroy();
        this.groupCallParticipantsVideo.destroy();
    }
}
