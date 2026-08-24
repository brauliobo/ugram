var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import { i18n } from '@lib/langPack';
import { SUGGESTED_POST_WAIT_FOR_REWARD_HOURS } from '@appManagers/constants';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import ripple from '@components/ripple';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import SuggestedPostAcceptWithTimePopup from '@components/chat/bubbleParts/suggestedPostAcceptWithTimePopup';
import { useFormattedCommission } from '@components/chat/bubbleParts/suggestedPostAcceptWithTimePopup/useFormattedCommission';
import SuggestedPostRejectPopup from '@components/chat/bubbleParts/suggestedPostRejectPopup';
ripple; // keep
if (import.meta.hot)
    import.meta.hot.accept();
const SuggestedPostReplyMarkupContent = defineSolidElement({
    name: 'suggested-post-reply-markup-content',
    component: (props) => {
        const { rootScope, HotReloadGuard } = useHotReloadGuard();
        const { commission, formattedCommission } = useFormattedCommission();
        const onAcceptClick = () => __awaiter(void 0, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e;
            const canManageDirectMessages = yield rootScope.managers.appPeersManager.canManageDirectMessages(props.message.peerId);
            const stars = ((_b = (_a = props.message.suggested_post) === null || _a === void 0 ? void 0 : _a.price) === null || _b === void 0 ? void 0 : _b._) === 'starsAmount' && +((_d = (_c = props.message.suggested_post) === null || _c === void 0 ? void 0 : _c.price) === null || _d === void 0 ? void 0 : _d.amount) || undefined;
            let scheduleDate = ((_e = props.message.suggested_post) === null || _e === void 0 ? void 0 : _e.schedule_date) || undefined;
            if (scheduleDate * 1000 < Date.now())
                scheduleDate = undefined;
            if (canManageDirectMessages && !scheduleDate) {
                new SuggestedPostAcceptWithTimePopup({
                    message: props.message,
                    peerId: props.chat.peerId,
                    HotReloadGuard,
                    offeredStars: stars
                }).show();
                return;
            }
            try {
                yield confirmationPopup({
                    className: 'suggested-post-popup',
                    titleLangKey: 'SuggestedPosts.AcceptOffer',
                    descriptionLangKey: canManageDirectMessages ?
                        stars ? 'SuggestedPosts.AcceptOfferDescription.ForAdminPaid' : 'SuggestedPosts.AcceptOfferDescription.ForAdmin' :
                        'SuggestedPosts.AcceptOfferDescription.ForSubscriber',
                    descriptionLangArgs: [
                        yield wrapPeerTitle({ peerId: props.message.fromId, onlyFirstName: true }),
                        ...(canManageDirectMessages && stars ? [
                            i18n('Stars', [numberThousandSplitterForStars((stars * commission()).toFixed(2))]),
                            formattedCommission(),
                            SUGGESTED_POST_WAIT_FOR_REWARD_HOURS
                        ] : [])
                    ],
                    button: { langKey: 'SuggestedPosts.Accept' }
                });
                yield rootScope.managers.monoforumDialogsStorage.toggleSuggestedPostApproval({
                    parentPeerId: props.message.peerId,
                    messageId: props.message.mid
                });
            }
            catch (_f) { }
        });
        const onRejectClick = () => {
            new SuggestedPostRejectPopup({
                peerId: props.message.peerId,
                messageId: props.message.mid
            }).show();
        };
        const onSuggestChangesClick = () => {
            props.chat.input.initSuggestPostChange(props.message.mid);
        };
        return (<ReplyMarkupLayout>
        <ReplyMarkupLayout.Row>
          <ReplyMarkupLayout.Button textClass="reply-markup-suggested-action" onClick={onRejectClick}>
            {Icon('crossround_filled')}{/* @once */i18n('SuggestedPosts.Reject')}
          </ReplyMarkupLayout.Button>
          <ReplyMarkupLayout.Button textClass="reply-markup-suggested-action" onClick={onAcceptClick}>
            {Icon('checkround_filled')}{/* @once */i18n('SuggestedPosts.Accept')}
          </ReplyMarkupLayout.Button>
        </ReplyMarkupLayout.Row>
        <ReplyMarkupLayout.Row>
          <ReplyMarkupLayout.Button textClass="reply-markup-suggested-action" onClick={onSuggestChangesClick}>
            {Icon('newchat_filled')}{/* @once */i18n('SuggestedPosts.SuggestChanges')}
          </ReplyMarkupLayout.Button>
        </ReplyMarkupLayout.Row>
      </ReplyMarkupLayout>);
    }
});
export default SuggestedPostReplyMarkupContent;
