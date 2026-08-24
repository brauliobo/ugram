var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import I18n, { i18n } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { StarsBalance } from '@components/popups/stars';
import { createEffect, createMemo, createSignal, For, on } from 'solid-js';
import { easeOutCircApply } from '@helpers/easing/easeOutCirc';
import Row from '@components/rowTsx';
import CheckboxField from '@components/checkboxField';
import { replaceButtonIcon } from '@components/button';
import rootScope from '@lib/rootScope';
import { AvatarNewTsx } from '@components/avatarNew';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { IconTsx } from '@components/iconTsx';
import classNames from '@helpers/string/classNames';
import appImManager from '@lib/appImManager';
import { Ripple } from '@components/rippleTsx';
import clamp from '@helpers/number/clamp';
import { fastRaf } from '@helpers/schedulers';
import { AnimatedCounter } from '@components/animatedCounter';
import debounce from '@helpers/schedulers/debounce';
import { Sparkles } from '@components/sparkles';
import ChatSendAs from '@components/chat/sendAs';
import Icon from '@components/icon';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { useAppState } from '@stores/appState';
import { SEND_PAID_REACTION_ANONYMOUS_PEER_ID } from '@appManagers/constants';
import { PENDING_PAID_REACTIONS } from '@components/chat/reactions';
import findAndSplice from '@helpers/array/findAndSplice';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import { LimitLineTsx } from '@components/limitLineTsx';
export default class PopupStarReaction extends PopupElement {
    constructor(peerId, mid, chat) {
        super('popup-stars popup-star-reaction', {
            closable: true,
            overlayClosable: true,
            body: true,
            scrollable: true,
            footer: true,
            withConfirm: true,
            old: true
            // title: true
        });
        this.peerId = peerId;
        this.mid = mid;
        this.chat = chat;
        this.footer.classList.add('abitlarger');
        // * cancel all pending paid reactions
        PENDING_PAID_REACTIONS.forEach((it) => it.abortController.abort());
        this.construct();
    }
    _construct(params) {
        const { defaultSendAs, peerTitle, message } = params;
        this.footer.append(this.btnConfirm);
        this.body.after(this.footer);
        const sendText = new I18n.IntlElement({ key: 'PaidReaction.Send' });
        this.btnConfirm.append(sendText.element);
        replaceButtonIcon(this.btnConfirm, 'star');
        const sendAsContainer = document.createElement('div');
        sendAsContainer.classList.add('popup-stars-send-as');
        this.header.append(sendAsContainer);
        this.header.append(StarsBalance());
        const [appState] = useAppState();
        const maximumStars = appState.appConfig.stars_paid_reaction_amount_max;
        const [starsSliderValue, setStarsSliderValue] = createSignal(0.1); // 50 stars
        const [sendAsPeerId, setSendAsPeerId] = createSignal((!defaultSendAs || defaultSendAs._ === 'paidReactionPrivacyDefault') ? rootScope.myId :
            defaultSendAs._ === 'paidReactionPrivacyAnonymous' ? SEND_PAID_REACTION_ANONYMOUS_PEER_ID :
                getPeerId(defaultSendAs.peer));
        const topSenders = () => {
            var _a, _b, _c;
            return (_c = (_b = (_a = message.reactions) === null || _a === void 0 ? void 0 : _a.top_reactors) === null || _b === void 0 ? void 0 : _b.slice()) !== null && _c !== void 0 ? _c : [];
        };
        let defaultSendAsPeerId;
        const myReactor = topSenders().find((sender) => sender.pFlags.my);
        if (myReactor) {
            defaultSendAsPeerId = getPeerId(myReactor.peer_id);
        }
        else {
            defaultSendAsPeerId = rootScope.myId;
        }
        const starsCount = () => {
            const value$ = starsSliderValue();
            const v = easeOutCircApply(1 - value$, 1);
            return Math.max(1, Math.round((1 - v) * maximumStars));
        };
        attachClickEvent(this.btnConfirm, () => {
            this.chat.sendReaction({
                sendAsPeerId: sendAsPeerId(),
                message,
                reaction: { _: 'reactionPaid' },
                count: starsCount()
            });
            this.destroy();
        }, { listenerSetter: this.listenerSetter });
        const checkboxField = new CheckboxField({
            text: 'StarsReactionShowMeInTopSenders',
            checked: myReactor ? !myReactor.pFlags.anonymous : (defaultSendAs === null || defaultSendAs === void 0 ? void 0 : defaultSendAs._) !== 'paidReactionPrivacyAnonymous'
        });
        checkboxField.input.addEventListener('change', () => {
            const sendAsPeerId$ = checkboxField.checked ? sendAs.getSendAsPeerId() : SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
            setSendAsPeerId(sendAsPeerId$);
        });
        const hintCounter = new AnimatedCounter({
            reverse: true,
            duration: 50,
            calculateWidth: true
        });
        hintCounter.setCount(starsCount());
        const sendAs = new ChatSendAs({
            managers: this.managers,
            menuContainer: sendAsContainer,
            onReady: (el) => {
                sendAsContainer.replaceChildren(el, Icon('down'));
            },
            onChange: (peerId) => {
                if (sendAsPeerId() === SEND_PAID_REACTION_ANONYMOUS_PEER_ID)
                    return;
                setSendAsPeerId(peerId);
            },
            forPaidReaction: true,
            defaultPeerId: defaultSendAsPeerId
        });
        sendAs.setPeerId(message.peerId);
        sendAs.update(true);
        // * modify privacy
        if (myReactor)
            createEffect(on(sendAsPeerId, (sendAsPeerId$) => {
                this.managers.appReactionsManager.togglePaidReactionPrivacy(message.peerId, message.mid, sendAsPeerId$);
            }, { defer: true }));
        const updateCounterDebounced = debounce(val => fastRaf(() => hintCounter.setCount(val)), 10, true, true);
        createEffect(() => {
            sendText.compareAndUpdate({
                args: [starsCount()]
            });
            updateCounterDebounced(starsCount());
        });
        const mySender = createMemo(() => {
            const existing = topSenders().find((sender) => sender.pFlags.my);
            const sendAsPeerId$ = sendAsPeerId();
            const anonymous = sendAsPeerId$ === SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
            const peerId = anonymous ? undefined : (sendAsPeerId$ === rootScope.myId ?
                { _: 'peerUser', user_id: rootScope.myId } :
                { _: 'peerChannel', channel_id: sendAsPeerId$ });
            const reactor = {
                _: 'messageReactor',
                pFlags: { my: true, anonymous: anonymous || undefined },
                peer_id: peerId,
                get count() {
                    return ((existing === null || existing === void 0 ? void 0 : existing.count) || 0) + starsCount();
                }
            };
            return reactor;
        });
        const topSendersWithMe = createMemo(() => {
            const topSenders$ = topSenders();
            findAndSplice(topSenders$, (sender) => sender.pFlags.my);
            topSenders$.push(mySender());
            return topSenders$.sort((a, b) => b.count - a.count).slice(0, 3);
        });
        const sparkles = (<Sparkles count={clamp(starsCount(), 20, 100)} mode="progress"/>);
        const renderSender = (sender) => {
            const peerId = getPeerId(sender.peer_id);
            const anonymous = sender.pFlags.anonymous;
            let ret = (<div class={classNames('popup-star-reaction-senders-item', !anonymous && 'is-clickable')} onClick={() => {
                    if (anonymous)
                        return;
                    appImManager.setInnerPeer({
                        peerId,
                        stack: {
                            peerId: this.peerId,
                            mid: this.mid
                        }
                    });
                    this.hide();
                }}>
          <div class="popup-star-reaction-senders-avatar-wrap">
            {anonymous ? (<div class="popup-star-reaction-senders-item-anonymous">
                <img src="assets/img/anon_paid_reaction.png" alt="Anonymous"/>
              </div>) : (<AvatarNewTsx peerId={peerId} size={60}/>)}
            <div class="popup-star-reaction-senders-amount">
              <IconTsx icon="star"/>
              {sender.count}
            </div>
          </div>
          {anonymous ? (<div class="peer-title">
              {i18n('AuthorHiddenShort')}
            </div>) : (<PeerTitleTsx peerId={peerId}/>)}
        </div>);
            if (!anonymous) {
                ret = (<Ripple>
            {ret}
          </Ripple>);
            }
            return ret;
        };
        return (<>
        <LimitLineTsx class="popup-stars-slider" filledProgressElement={sparkles} progress={starsSliderValue()} onScrub={setStarsSliderValue} hint={<div class="popup-stars-slider-hint">
              {hintCounter.container}
              <Sparkles mode="button"/>
            </div>} hintIcon="star"/>
        <div class="popup-stars-title">{i18n('StarsReactionTitle')}</div>
        <div class="popup-stars-subtitle">{i18n('StarsReactionText', [peerTitle])}</div>
        <div class="popup-star-reaction-senders">
          <div class="popup-star-reaction-senders-delimiter">
            <div class="popup-star-reaction-senders-line"></div>
            <span class="popup-star-reaction-senders-text">
              {i18n('StarsReactionTopSenders')}
            </span>
            <div class="popup-star-reaction-senders-line"></div>
          </div>
          <div class="popup-star-reaction-senders-list">
            <For each={topSendersWithMe()}>
              {renderSender}
            </For>
          </div>
        </div>
        <div class="popup-star-reaction-checkbox">
          <Row class="popup-star-reaction-checkbox-row">
            <Row.CheckboxField>{checkboxField.label}</Row.CheckboxField>
          </Row>
        </div>
      </>);
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            const [peerTitle, message, privacy] = yield Promise.all([
                wrapPeerTitle({ peerId: this.peerId }),
                rootScope.managers.appMessagesManager.getMessageByPeer(this.peerId, this.mid),
                rootScope.managers.appReactionsManager.getPaidReactionPrivacy()
            ]);
            this.appendSolid(() => this._construct({
                peerTitle,
                message: message,
                defaultSendAs: privacy
            }));
            this.show();
        });
    }
}
