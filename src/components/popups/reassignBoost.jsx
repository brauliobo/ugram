var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { For, createEffect, createMemo, createRoot, createSignal, untrack } from 'solid-js';
import { formatFullSentTime } from '@helpers/date';
import anchorCallback from '@helpers/dom/anchorCallback';
import cancelEvent from '@helpers/dom/cancelEvent';
import appImManager from '@lib/appImManager';
import { i18n } from '@lib/langPack';
import AppSelectPeers from '@components/appSelectPeers';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { BoostsConfirmButton } from '@components/popups/boostsViaGifts';
import PopupPeer from '@components/popups/peer';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import toggleDisability from '@helpers/dom/toggleDisability';
import { AvatarNew } from '@components/avatarNew';
import classNames from '@helpers/string/classNames';
import filterUnique from '@helpers/array/filterUnique';
import { resolveElements } from '@solid-primitives/refs';
import liteMode from '@helpers/liteMode';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { hideToast, toastNew } from '@components/toast';
import tsNow from '@helpers/tsNow';
import { wrapLeftDuration } from '@components/wrappers/wrapDuration';
import { IconTsx } from '@components/iconTsx';
import { createListTransition } from '@vendor/createListTransition';
const className = 'popup-boost';
export default class PopupReassignBoost extends PopupPeer {
    constructor(peerId, myBoosts, appConfig) {
        super('popup-forward popup-chatlist-invite ' + className, {
            closable: true,
            overlayClosable: true,
            body: true,
            description: true,
            footer: true,
            withConfirm: true
        });
        this.peerId = peerId;
        this.myBoosts = myBoosts;
        this.appConfig = appConfig;
        this.btnClose.remove();
        this.header.remove();
        createRoot((dispose) => {
            this.middlewareHelper.get().onDestroy(dispose);
            this.construct();
        });
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const [selected, setSelected] = createSignal([]);
            const [count, setCount] = createSignal(0);
            const map = new Map();
            const Avatars = () => {
                const createAvatar = (props) => {
                    const avatar = untrack(() => {
                        return AvatarNew({
                            peerId: props.peerId,
                            size: 60
                        });
                    });
                    avatar.node.classList.add(`${className}-avatars-avatar`);
                    avatar.node.append();
                    return avatar;
                };
                const avatar = createAvatar({ peerId: this.peerId, right: true });
                const peerIds = createMemo((previous) => {
                    const previosIndexes = new Map();
                    previous === null || previous === void 0 ? void 0 : previous.forEach((peerId, index) => {
                        previosIndexes.set(peerId, index);
                    });
                    const current = filterUnique(selected().map((myBoost) => getPeerId(myBoost.peer)).reverse());
                    current.sort((a, b) => { var _a, _b; return ((_a = previosIndexes.get(a)) !== null && _a !== void 0 ? _a : 0) - ((_b = previosIndexes.get(b)) !== null && _b !== void 0 ? _b : 0); });
                    return current;
                });
                const offset = 26;
                const realList = (<For each={peerIds()}>{(peerId, index) => {
                        const { element } = createAvatar({ peerId });
                        const diff = createMemo(() => peerIds().length - index() - 1);
                        return (<div class={`${className}-avatars-avatar-container`} style={`--offset: ${diff() * -offset}px`}>
              {element}
              <IconTsx icon="boostcircle" class={classNames(`${className}-avatars-avatar-icon`, !diff() && 'is-visible')}/>
            </div>);
                    }}</For>);
                const transitionList = createListTransition(resolveElements(() => realList).toArray, {
                    exitMethod: 'keep-index',
                    onChange: ({ added, removed, finishRemoved }) => {
                        const options = { duration: liteMode.isAvailable('animations') ? 200 : 0 /* , fill: 'forwards' */, easing: 'ease-in-out' };
                        const keyframes = [{ transform: 'translateX(var(--offset)) scale(0)' }, { transform: 'translateX(var(--offset)) scale(1)' }];
                        queueMicrotask(() => {
                            for (const element of added) {
                                element.animate(keyframes, options);
                            }
                            const reversedKeyframes = keyframes.slice().reverse();
                            const promises = [];
                            for (const element of removed) {
                                const animation = element.animate(reversedKeyframes, options);
                                promises.push(animation.finished);
                            }
                            Promise.all(promises).then(() => finishRemoved(removed));
                        });
                    }
                });
                return (<div class={classNames(`${className}-avatars`, peerIds().length && 'has-left')} style={`transform: translateX(${Math.max(0, peerIds().length - 1) * (offset / 2)}px)`}>
          <div class={`${className}-avatars-left`}>
            {transitionList}
          </div>
          <IconTsx icon="next" class={`${className}-avatars-arrow`}/>
          <div class={`${className}-avatars-right`}>
            {avatar.element}
          </div>
        </div>);
            };
            this.description.before(Avatars(), (<div class={`${className}-title`}>{i18n('Boost.Replace')}</div>));
            const leftTimes = new Map();
            this.selector = new AppSelectPeers({
                middleware: this.middlewareHelper.get(),
                appendTo: this.body,
                onChange: (length) => {
                    setSelected(this.selector.getSelected().map((key) => map.get(key)));
                    setCount(length);
                },
                onFirstRender: () => {
                    this.show();
                },
                multiSelect: true,
                noSearch: true,
                sectionNameLangPackKey: 'BoostingRemoveBoostFrom',
                avatarSize: 'abitbigger',
                managers: this.managers,
                peerType: [],
                getSubtitleForElement: (key) => {
                    const myBoost = map.get(key);
                    return createRoot((dispose) => {
                        this.middlewareHelper.get().onDestroy(() => {
                            dispose();
                            clearInterval(interval);
                        });
                        const expirationSpan = i18n('BoostsExpiration', [1, formatFullSentTime(myBoost.expires, undefined, true)]);
                        const [timestamp, setTimestamp] = createSignal(tsNow(true));
                        const leftTime = createMemo((prev) => {
                            const left = Math.max(0, (myBoost.cooldown_until_date || 0) - timestamp());
                            if (!left && prev !== undefined) {
                                clearInterval(interval);
                            }
                            return left;
                        });
                        leftTimes.set(key, leftTime);
                        const interval = leftTime() ? window.setInterval(() => {
                            setTimestamp(tsNow(true));
                        }, 1e3) : undefined;
                        return (<span>
              {leftTime() ? i18n('BoostingAvailableIn', [wrapLeftDuration(leftTime())]) : expirationSpan}
            </span>);
                    });
                },
                getPeerIdFromKey: (key) => key.split('_')[1].toPeerId(),
                processElementAfter: (key, dialogElement) => {
                    const leftTime = leftTimes.get(key);
                    createRoot((dispose) => {
                        this.middlewareHelper.get().onDestroy(dispose);
                        createEffect(() => {
                            dialogElement.container.classList.toggle('is-unavailable', !!leftTime());
                        });
                    });
                }
            });
            const _add = this.selector.add.bind(this.selector);
            this.selector.add = (...args) => {
                var _a;
                const element = this.selector.getElementByKey(args[0].key);
                if (element.classList.contains('is-unavailable')) {
                    toastNew({
                        langPackKey: 'Boost.Reassign.Wait',
                        langPackArguments: [
                            i18n('MoreBoosts', [(_a = this.appConfig.boosts_per_sent_gift) !== null && _a !== void 0 ? _a : 1]),
                            anchorCallback(() => {
                                hideToast();
                                this.hideWithCallback(() => {
                                    appImManager.initGifting();
                                });
                            })
                        ]
                    });
                    return false;
                }
                return _add(...args);
            };
            const keys = this.myBoosts.my_boosts.map((myBoost) => {
                const peerId = getPeerId(myBoost.peer);
                if (peerId === this.peerId) {
                    return;
                }
                const key = 'S' + myBoost.slot + '_' + peerId;
                map.set(key, myBoost);
                return key;
            }).filter(Boolean);
            this.scrollable = this.selector.scrollable;
            this.attachScrollableListeners();
            this.selector.renderResultsFunc(keys);
            let processing = false;
            const onClick = (e) => __awaiter(this, void 0, void 0, function* () {
                cancelEvent(e);
                processing = true;
                const toggle = toggleDisability(this.btnConfirm, true);
                try {
                    const slots = selected().map((myBoost) => myBoost.slot);
                    const uniquePeers = filterUnique(selected().map((myBoost) => getPeerId(myBoost.peer)));
                    yield this.managers.appBoostsManager.applyBoost(this.peerId, slots);
                    this.hide();
                    toastNew({
                        langPackKey: 'BoostingReassignedFromPlural',
                        langPackArguments: [slots.length, i18n('BoostingFromOtherChannel', [uniquePeers.length])]
                    });
                }
                catch (err) {
                    console.error('error replacing boosts', err);
                    toggle();
                }
                processing = false;
            });
            attachClickEvent(this.btnConfirm, onClick, { listenerSetter: this.listenerSetter });
            BoostsConfirmButton({
                button: this.btnConfirm,
                langKey: () => 'Boost.Reassign',
                langArgs: () => [count() || 1],
                boosts: count
            });
            createEffect(() => {
                if (processing) {
                    return;
                }
                toggleDisability(this.btnConfirm, !count());
            });
            this.description.append(i18n('Boost.Reassign.Description', [
                yield wrapPeerTitle({ peerId: this.peerId }),
                i18n('Boost.GiftPremium', [
                    anchorCallback(() => {
                        this.hideWithCallback(() => {
                            appImManager.initGifting();
                        });
                    })
                ]),
                i18n('Boost.Additional', [(_a = this.appConfig.boosts_per_sent_gift) !== null && _a !== void 0 ? _a : 1])
            ]));
            this.footer.append(this.btnConfirm);
            this.body.after(this.footer);
        });
    }
}
