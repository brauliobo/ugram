var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { i18n, join } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import Button from '@components/button';
import {DelimiterWithText} from '@components/chat/giveawayNative';
import PopupElement from '@components/popups';
import PopupPeer from '@components/popups/peer';
import showPickUserPopup from '@components/popups/pickUser';
import PopupPremium from '@components/popups/premium';
import { AppAddMembersTab } from '@components/solidJsTabs';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
export function handleMissingInvitees(chatId, missingInvitees) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!missingInvitees.length) {
            return;
        }
        const inviteLink = yield rootScope.managers.appProfileManager.getChatInviteLink(chatId);
        const premiumRequireIds = new Set();
        const canInviteAsPremiumIds = new Set();
        const missingInviteeIds = missingInvitees.map((invitee) => {
            const peerId = invitee.user_id.toPeerId(false);
            if (invitee.pFlags.premium_required_for_pm) {
                premiumRequireIds.add(peerId);
            }
            if (invitee.pFlags.premium_would_allow_invite) {
                canInviteAsPremiumIds.add(peerId);
            }
            return peerId;
        });
        const hasPremiumSection = canInviteAsPremiumIds.size > 0;
        const getTitle = (peerId) => wrapPeerTitle({ peerId, onlyFirstName: true });
        const length = missingInviteeIds.length;
        const title = length > 1 ? undefined : yield getTitle(hasPremiumSection ? [...canInviteAsPremiumIds][0] : missingInviteeIds[0]);
        const cantSendMessages = premiumRequireIds.size === missingInviteeIds.length;
        const onPremiumClick = () => {
            PopupPremium.show();
            popup.hide();
        };
        let footerButton;
        const onCountUpdate = (count) => {
            footerButton.replaceChildren(i18n(cantSendMessages ? 'InviteViaLink.Premium.Subscribe' : (count ? 'InviteViaLink.Send' : 'InviteViaLink.Skip')));
        };
        const initial = missingInviteeIds.filter((peerId) => !premiumRequireIds.has(peerId));
        const popup = showPickUserPopup({
            peerType: ['custom'],
            getMoreCustom: () => __awaiter(this, void 0, void 0, function* () { return ({ result: missingInviteeIds, isEnd: true }); }),
            onSelect: (chosen) => __awaiter(this, void 0, void 0, function* () {
                const peerIds = chosen.map((c) => c.peerId);
                if (cantSendMessages) {
                    onPremiumClick();
                    return;
                }
                const length = peerIds.length;
                if (!length) {
                    return;
                }
                peerIds.forEach((peerId) => {
                    rootScope.managers.appMessagesManager.sendText({
                        peerId,
                        text: inviteLink
                    });
                });
                toastNew({
                    langPackKey: 'InviteViaLink.LinkShared',
                    langPackArguments: [length, length > 1 ? undefined : yield getTitle(peerIds[0])]
                });
            }),
            onChange: onCountUpdate,
            multiSelect: true,
            titleLangKey: hasPremiumSection ? 'InviteViaLink.Premium' : 'InviteViaLink.Title',
            initial,
            headerSearch: false,
            noSearch: true,
            footerButtonProps: /* cantSendMessages ? undefined :  */ { ref: (element) => footerButton = element },
            chatRightsActions: ['send_messages'],
            autoHeight: cantSendMessages
        });
        onCountUpdate(initial.length);
        if (hasPremiumSection) {
            const container = document.createElement('div');
            container.classList.add('popup-add-members-premium-container');
            const subtitle = i18n('InviteViaLink.Premium.Subtitle', [length, title || length]);
            subtitle.classList.add('popup-add-members-premium-subtitle');
            container.append(subtitle);
            if (!cantSendMessages) {
                const header = i18n('InviteViaLink.Title');
                header.classList.add('popup-add-members-premium-header');
                const subtitle2 = i18n('InviteViaLink.Premium.Subtitle2');
                subtitle2.classList.add('popup-add-members-premium-subtitle');
                const premiumButton = Button(`btn-primary popup-gift-premium-confirm action-button shimmer`, { text: 'InviteViaLink.Premium.Subscribe' });
                attachClickEvent(premiumButton, onPremiumClick);
                container.append(premiumButton, DelimiterWithText({ langKey: 'PremiumOr' }), header, subtitle2);
            }
            else {
                popup.selector.list.remove();
                footerButton.classList.add('popup-gift-premium-confirm', 'action-button', 'shimmer');
            }
            popup.selector.section.content.prepend(container);
        }
        else {
            const subtitle = i18n('InviteViaLink.Subtitle', [length, title || length]);
            subtitle.classList.add('popup-add-members-subtitle');
            popup.selector.section.content.prepend(subtitle);
        }
    });
}
export default function addChatUsers(_a) {
    return __awaiter(this, arguments, void 0, function* ({ peerId, slider, skippable = false }) {
        const id = peerId.toChatId();
        const isChannel = yield rootScope.managers.appChatsManager.isChannel(id);
        const isBroadcast = yield rootScope.managers.appChatsManager.isBroadcast(id);
        const showConfirmation = (peerIds, callback) => __awaiter(this, void 0, void 0, function* () {
            let titleLangKey, titleLangArgs, descriptionLangKey, descriptionLangArgs, checkboxes;
            if (peerIds.length > 1) {
                const titles = yield Promise.all(peerIds.map((peerId) => __awaiter(this, void 0, void 0, function* () {
                    const b = document.createElement('b');
                    b.append(yield wrapPeerTitle({ peerId }));
                    return b;
                })));
                titleLangKey = 'AddMembersAlertTitle';
                titleLangArgs = [i18n(isBroadcast ? 'Subscribers' : 'Members', [peerIds.length])];
                descriptionLangKey = 'AddMembersAlertCountText';
                descriptionLangArgs = [
                    join(titles)
                ];
                if (!isChannel) {
                    checkboxes = [{
                            text: 'AddMembersForwardMessages',
                            checked: true
                        }];
                }
            }
            else {
                titleLangKey = 'AddOneMemberAlertTitle';
                descriptionLangKey = 'AddMembersAlertNamesText';
                const b = document.createElement('b');
                b.append(yield wrapPeerTitle({ peerId: peerIds[0] }));
                descriptionLangArgs = [b];
                if (!isChannel) {
                    checkboxes = [{
                            text: peerIds.length > 1 ? 'AddMembersForwardMessages' : 'AddOneMemberForwardMessages',
                            textArgs: peerIds.length > 1 ? undefined : [yield wrapPeerTitle({ peerId: peerIds[0] })],
                            checked: true
                        }];
                }
            }
            descriptionLangArgs.push(yield wrapPeerTitle({ peerId }));
            PopupElement.createPopup(PopupPeer, 'popup-add-members', {
                peerId,
                titleLangKey,
                titleLangArgs,
                descriptionLangKey,
                descriptionLangArgs,
                buttons: [{
                        langKey: 'Add',
                        callback
                    }],
                checkboxes
            }).show();
        });
        const onError = (err) => {
            if (err.type === 'USER_PRIVACY_RESTRICTED') {
                toastNew({ langPackKey: 'InviteToGroupError' });
            } /*  else if(err.type === 'USER_NOT_MUTUAL_CONTACT') {
              toastNew({langPackKey: 'InviteToGroupError'});
            }  */
            else {
                throw err;
            }
        };
        const tab = slider.createTab(AppAddMembersTab);
        tab.open({
            type: 'channel',
            skippable,
            takeOut: (peerIds) => {
                showConfirmation(peerIds, (e, checked) => {
                    const promise = isChannel ?
                        rootScope.managers.appChatsManager.inviteToChannel(id, peerIds) :
                        rootScope.managers.appChatsManager.addChatUser(id, peerIds, checked.size ? undefined : 0);
                    promise.then((missingInvitees) => handleMissingInvitees(id, missingInvitees), onError);
                    tab.payload.attachToPromise(promise);
                });
                return false;
            },
            title: isBroadcast ? 'ChannelAddSubscribers' : 'GroupAddMembers',
            placeholder: 'SendMessageTo'
        });
    });
}
