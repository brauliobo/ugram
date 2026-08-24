var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { Match, Switch } from 'solid-js';
import { I18nTsx } from '@helpers/solid/i18n';
import { i18n } from '@lib/langPack';
import tsNow from '@helpers/tsNow';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import formatDuration, { DurationType } from '@helpers/formatDuration';
import { createCurrentTime } from '@helpers/solid/createCurrentTime';
import styles from '@components/chat/bubbles/starGiftOffer.module.scss';
import { StarGiftBackdrop } from '@components/stargifts/stargiftBackdrop';
import { StickerTsx } from '@components/wrappers/sticker';
import Icon from '@components/icon';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import confirmationPopup from '@components/confirmationPopup';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import rootScope from '@lib/rootScope';
import { transferStarGiftConfirmationPopup } from '@components/popups/transferStarGift';
import PopupElement from '../../popups';
import PopupStarGiftInfo from '../../popups/starGiftInfo';
function wrapExpiresIn(duration) {
    const formatted = formatDuration(duration, 2);
    if (formatted[0].type <= DurationType.Minutes) {
        formatted.splice(1, Infinity);
    }
    return wrapFormattedDuration(formatted);
}
export function StarGiftOfferBubble(props) {
    const now = createCurrentTime({
        fn: () => tsNow(true),
        updateWrapper: props.modifyBubble
    });
    const expired = () => props.action.expires_at < now();
    return (<div class={/* @once */styles.wrap} onClick={() => {
            PopupElement.createPopup(PopupStarGiftInfo, { gift: props.gift });
        }}>
      <div class={/* @once */styles.giftWrap}>
        <StarGiftBackdrop backdrop={props.gift.collectibleAttributes.backdrop} patternEmoji={props.gift.collectibleAttributes.pattern.document} small canvasClass={/* @once */styles.giftBackdropCanvas}/>
        <StickerTsx sticker={props.gift.collectibleAttributes.model.document} width={48} height={48} autoStyle extraOptions={{ play: true }}/>
      </div>

      <div class={/* @once */styles.title}>
        {props.title}
      </div>

      <Switch>
        <Match when={props.action.pFlags.accepted}>
          <I18nTsx class={/* @once */styles.status} key="StarGiftOffer.Accepted"/>
        </Match>
        <Match when={props.action.pFlags.declined}>
          <I18nTsx class={/* @once */styles.status} key="StarGiftOffer.Rejected"/>
        </Match>
        <Match when={!expired()}>
          <I18nTsx class={/* @once */styles.status} key="StarGiftOffer.ExpiresIn" args={[wrapExpiresIn(props.action.expires_at - now())]}/>
        </Match>
        <Match when={expired()}>
          <I18nTsx class={/* @once */styles.status} key="StarGiftOffer.Expired"/>
        </Match>
      </Switch>
    </div>);
}
export function showStarGiftOfferButtons(act) {
    return !act.pFlags.accepted && !act.pFlags.declined && act.expires_at > tsNow(true);
}
export function StarGiftOfferReplyMarkup(props) {
    const onRejectClick = () => __awaiter(this, void 0, void 0, function* () {
        yield confirmationPopup({
            titleLangKey: 'StarGiftOffer.RejectOfferTitle',
            descriptionLangKey: 'StarGiftOffer.RejectOfferText',
            descriptionLangArgs: [yield wrapPeerTitle({ peerId: props.message.peerId })],
            button: {
                langKey: 'StarGiftOffer.Reject',
                isDanger: true
            }
        });
        yield rootScope.managers.appGiftsManager.resolveGiftOffer(props.message.id, 'reject');
    });
    const onAcceptClick = () => {
        transferStarGiftConfirmationPopup({
            gift: props.gift,
            recipient: props.message.peerId,
            fromOffer: props.message.action,
            handleSubmit: () => __awaiter(this, void 0, void 0, function* () {
                yield rootScope.managers.appGiftsManager.resolveGiftOffer(props.message.id, 'accept');
            })
        });
    };
    return (<ReplyMarkupLayout>
      <ReplyMarkupLayout.Row>
        <ReplyMarkupLayout.Button textClass="reply-markup-suggested-action" onClick={onRejectClick}>
          {Icon('crossround_filled')}{/* @once */i18n('StarGiftOffer.Reject')}
        </ReplyMarkupLayout.Button>
        <ReplyMarkupLayout.Button textClass="reply-markup-suggested-action" onClick={onAcceptClick}>
          {Icon('checkround_filled')}{/* @once */i18n('StarGiftOffer.Accept')}
        </ReplyMarkupLayout.Button>
      </ReplyMarkupLayout.Row>
    </ReplyMarkupLayout>);
}
