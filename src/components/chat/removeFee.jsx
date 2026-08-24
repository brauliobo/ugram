var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import callbackify from '@helpers/callbackify';
import namedPromises from '@helpers/namedPromises';
import { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import { i18n } from '@lib/langPack';
import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { createSignal, Show } from 'solid-js';
import TopbarPlate, { createTopbarPlate } from '@components/chat/topbarPlate';
const className = 'remove-fee';
function RemoveFeePlateBody(props) {
    return (<Show when={props.args()}>
      {(a) => {
            const peerTitle = new PeerTitle();
            peerTitle.update({
                peerId: a().monoforumThreadId || a().peerId,
                onlyFirstName: true,
                limitSymbols: 20
            });
            const inlineStars = (<span>
            {Icon('star', 'inline-icon', 'inline-icon-left')}
            {numberThousandSplitterForStars(+a().starsCharged)}
          </span>);
            const text = i18n('PaidMessages.UserPaysForMessagesNotice', [peerTitle.element, inlineStars]);
            text.classList.add('pinned-' + className + '-text', 'text-overflow-no-wrap');
            return (<div class={'pinned-' + className + '-content'}>
            {text}
            <TopbarPlate.PrimaryButton onClick={() => __awaiter(this, void 0, void 0, function* () {
                    yield openRemoveFeePopup({
                        parentPeerId: a().monoforumThreadId ? a().peerId : undefined,
                        peerId: a().monoforumThreadId || a().peerId,
                        managers: props.chat.managers
                    });
                    props.hide();
                })}>
              {i18n('PaidMessages.RemoveFee')}
            </TopbarPlate.PrimaryButton>
          </div>);
        }}
    </Show>);
}
export default function createChatRemoveFeePlate(topbar, chat, managers) {
    const [args, setArgs] = createSignal();
    const plate = createTopbarPlate({
        modifier: className,
        height: 74,
        onVisibilityChange: () => topbar.setFloating(),
        render: () => <RemoveFeePlateBody args={args} chat={chat} hide={() => hide()}/>
    });
    const show = (next) => {
        setArgs(next);
        plate.setHidden(false);
    };
    const hide = () => {
        plate.setHidden(true);
        setArgs(undefined);
    };
    const setPeerId = (peerId) => __awaiter(this, void 0, void 0, function* () {
        if (chat.isMonoforum && chat.canManageDirectMessages && chat.monoforumThreadId) {
            const { ackedChat, ackedDialog } = yield namedPromises({
                ackedChat: managers.acknowledged.appChatsManager.getChat(peerId.toChatId()),
                ackedDialog: managers.acknowledged.monoforumDialogsStorage.getDialogByParent(peerId, chat.monoforumThreadId)
            });
            return {
                cached: ackedChat.cached && ackedDialog.cached,
                result: callbackify(Promise.all([ackedChat.result, ackedDialog.result]), ([chatPeer, dialog]) => {
                    var _a;
                    const starsCharged = (chatPeer === null || chatPeer === void 0 ? void 0 : chatPeer._) === 'channel' && +chatPeer.send_paid_messages_stars;
                    if (!starsCharged || ((_a = dialog === null || dialog === void 0 ? void 0 : dialog.pFlags) === null || _a === void 0 ? void 0 : _a.nopaid_messages_exception))
                        return hide;
                    return () => show({ peerId, starsCharged, monoforumThreadId: chat.monoforumThreadId });
                })
            };
        }
        if (!peerId.isUser())
            return {
                cached: true,
                result: Promise.resolve(hide)
            };
        const ackedFullUser = yield managers.acknowledged.appProfileManager.getProfile(peerId.toUserId());
        return {
            cached: ackedFullUser.cached,
            result: callbackify(ackedFullUser.result, (fullUser) => {
                var _a;
                const starsCharged = +((_a = fullUser === null || fullUser === void 0 ? void 0 : fullUser.settings) === null || _a === void 0 ? void 0 : _a.charge_paid_message_stars);
                if (!starsCharged)
                    return hide;
                return () => show({ peerId, starsCharged });
            })
        };
    });
    return Object.assign(Object.assign({}, plate), { setPeerId,
        hide });
}
export function openRemoveFeePopup(_a) {
    return __awaiter(this, arguments, void 0, function* ({ peerId, parentPeerId, managers, requirePayment }) {
        const userId = peerId.toUserId();
        const revenue = !requirePayment ? yield managers.appUsersManager.getPaidMessagesRevenue({ userId, parentPeerId }) : undefined;
        const shouldRefund = yield confirmationPopup({
            titleLangKey: requirePayment ? 'PaidMessages.ChargeFee' : 'PaidMessages.RemoveFee',
            descriptionLangKey: requirePayment ? 'PaidMessages.ChargeFeeWarning' : 'PaidMessages.RemoveFeeWarning',
            descriptionLangArgs: [yield wrapPeerTitle({ peerId, onlyFirstName: true })],
            checkbox: revenue ? {
                text: 'PaidMessages.RemoveFeeRefund',
                textArgs: [i18n('Stars', [revenue])]
            } : undefined,
            button: {
                langKey: 'Confirm'
            }
        });
        yield managers.appUsersManager.toggleNoPaidMessagesException({ userId, refundCharged: shouldRefund, parentPeerId, requirePayment });
    });
}
