import callbackify from '@helpers/callbackify';
import ListenerSetter from '@helpers/listenerSetter';
import liteMode from '@helpers/liteMode';
import { getMiddleware } from '@helpers/middleware';
import { fullPeersStore, getCachedFullPeer } from '@stores/fullPeers';
import { getPeer } from '@stores/peers';
import { isChannelPeer, isMonoforumPeer } from '@stores/peerFlags';
import safeAssign from '@helpers/object/safeAssign';
import { i18n } from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import { avatarNew } from '@components/avatarNew';
import { ButtonMenuSync } from '@components/buttonMenu';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import PopupPremium from '@components/popups/premium';
import SetTransition from '@components/singleTransition';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import backend from '@backend';
const SEND_AS_ANIMATION_DURATION = 300;
export default class ChatSendAs {
    constructor(options) {
        safeAssign(this, options);
        this.middlewareHelper = getMiddleware();
        this.listenerSetter = new ListenerSetter();
        this.construct();
    }
    construct() {
        var _a;
        this.container = document.createElement('div');
        this.container.classList.add('new-message-send-as-container');
        this.closeBtn = document.createElement('div');
        this.closeBtn.classList.add('new-message-send-as-close', 'new-message-send-as-avatar');
        this.closeBtn.append(Icon('close'));
        const sendAsButtons = [{
                text: this.forPaidReaction ? 'SendReactionAsTitle' : 'SendMessageAsTitle',
                onClick: undefined
            }];
        this.buttons = [];
        let previousAvatar;
        const onSendAsMenuToggle = (visible) => {
            if (this.forPaidReaction) {
                return;
            }
            if (visible) {
                previousAvatar = this.avatar;
            }
            const isChanged = this.avatar !== previousAvatar;
            const useRafs = !visible && isChanged ? 2 : 0;
            SetTransition({
                element: this.closeBtn,
                className: 'is-visible',
                forwards: visible,
                duration: SEND_AS_ANIMATION_DURATION,
                useRafs
            });
            if (!isChanged) {
                SetTransition({
                    element: previousAvatar.node,
                    className: 'is-visible',
                    forwards: !visible,
                    duration: SEND_AS_ANIMATION_DURATION,
                    useRafs
                });
            }
        };
        ButtonMenuToggle({
            buttonOptions: { noRipple: true },
            listenerSetter: this.listenerSetter,
            container: (_a = this.menuContainer) !== null && _a !== void 0 ? _a : this.container,
            direction: this.forPaidReaction ? 'bottom-center' : 'top-right',
            buttons: sendAsButtons,
            onOpenBefore: () => {
                onSendAsMenuToggle(true);
            },
            onOpen: (e, btnMenu) => {
                sendAsButtons[0].element.classList.add('btn-menu-item-header');
                this.headerElement = sendAsButtons[0].element;
                this.btnMenu = btnMenu;
                this.btnMenu.classList.add('scrollable', 'scrollable-y', 'new-message-send-as-menu');
                this.btnMenu.append(...this.buttons.map((button) => button.element));
            },
            onClose: () => {
                onSendAsMenuToggle(false);
            },
            onCloseAfter: () => {
                this.btnMenu = undefined;
            }
        });
        this.container.append(this.closeBtn);
    }
    async updateButtons(peers) {
        const middleware = this.middlewareHelper.get();
        const promises = peers.map(async(sendAsPeer, idx) => {
            const textElement = document.createElement('div');
            const {peerId: sendAsPeerId, needPremium} = sendAsPeer;
            const subtitle = document.createElement('div');
            subtitle.classList.add('btn-menu-item-subtitle');
            if(sendAsPeerId.isUser()) {
                subtitle.append(i18n('Chat.SendAs.PersonalAccount'));
            }
            else if(sendAsPeerId === this.peerId && backend.model.peer.isMegagroup(apiManagerProxy.getPeer(this.peerId))) {
                subtitle.append(i18n('VoiceChat.DiscussionGroup'));
            }
            else {
                subtitle.append(await getChatMembersString(sendAsPeerId.toChatId()));
            }
            const title = document.createElement('div');
            title.append(new PeerTitle({peerId: sendAsPeerId}).element);
            if(needPremium) {
                title.append(Icon('premium_lock', 'new-message-send-as-lock'));
            }
            textElement.append(title, subtitle);
            return {
                onClick: idx ? async() => {
                    if(sendAsPeer.needPremium && !rootScope.premium) {
                        PopupPremium.show();
                        return;
                    }
                    const currentPeerId = this.peerId;
                    this.changeSendAsPeerId(sendAsPeerId);
                    const clickMiddleware = this.middlewareHelper.get();
                    const executeButtonsUpdate = () => {
                        if(this.sendAsPeerId !== sendAsPeerId || !clickMiddleware())
                            return;
                        const nextPeers = this.sendAsPeers.slice();
                        const nextIdx = nextPeers.findIndex((peer) => peer.peerId === sendAsPeerId);
                        if(nextIdx !== -1)
                            nextPeers.splice(nextIdx, 1);
                        nextPeers.unshift(sendAsPeer);
                        this.updateButtons(nextPeers);
                    };
                    if(liteMode.isAvailable('animations')) {
                        setTimeout(executeButtonsUpdate, 250);
                    }
                    else {
                        executeButtonsUpdate();
                    }
                    if(!this.forPaidReaction) {
                        backend.messages.saveDefaultSendAs(currentPeerId, sendAsPeerId);
                    }
                } : undefined,
                textElement
            };
        });
        const buttons = await Promise.all(promises);
        if(!middleware()) {
            return;
        }
        const previousButtons = this.buttons;
        const previousButtonsMiddleware = this.buttonsMiddlewareHelper;
        const buttonsMiddleware = this.buttonsMiddlewareHelper = middleware.create();
        ButtonMenuSync({buttons} /* , this.listenerSetter */);
        buttons.forEach((button, idx) => {
            const {peerId} = peers[idx];
            const avatar = avatarNew({
                middleware: buttonsMiddleware.get(),
                size: 26,
                peerId
            });
            avatar.node.classList.add('btn-menu-item-icon', 'btn-menu-item-avatar');
            if(!idx) {
                avatar.node.classList.add('active');
            }
            button.element.prepend(avatar.node);
        });
        this.buttons = buttons;
        // if already opened
        if(this.btnMenu) {
            if(this.headerElement && this.headerElement.parentElement === this.btnMenu) {
                this.btnMenu.replaceChildren(this.headerElement, ...this.buttons.map((button) => button.element));
            } else {
                previousButtons.forEach((button) => button.element.remove());
                this.btnMenu.append(...this.buttons.map((button) => button.element));
            }
        }
        previousButtonsMiddleware?.destroy();
    }
    async updateAvatar(sendAsPeerId, skipAnimation) {
        const previousAvatar = this.avatar;
        if(previousAvatar) {
            if(previousAvatar.node.dataset.peerId.toPeerId() === sendAsPeerId) {
                return;
            }
        }
        if(!this.mountedAvatar) {
            skipAnimation = true;
        }
        const useRafs = skipAnimation ? 0 : 2;
        const duration = skipAnimation ? 0 : SEND_AS_ANIMATION_DURATION;
        const middleware = this.middlewareHelper.get();
        const avatarMiddlewareHelper = middleware.create();
        const avatar = this.avatar = avatarNew({
            middleware: avatarMiddlewareHelper.get(),
            size: 40,
            isDialog: false,
            peerId: sendAsPeerId
        });
        avatar.node.classList.add('new-message-send-as-avatar');
        await avatar.readyThumbPromise;
        if(!middleware() || this.avatar !== avatar) {
            avatarMiddlewareHelper.destroy();
            return;
        }
        const outgoingAvatar = this.mountedAvatar;
        const outgoingAvatarMiddleware = this.mountedAvatarMiddlewareHelper;
        this.mountedAvatar = avatar;
        this.mountedAvatarMiddlewareHelper = avatarMiddlewareHelper;
        SetTransition({
            element: avatar.node,
            className: 'is-visible',
            forwards: true,
            duration,
            useRafs
        });
        if(outgoingAvatar && outgoingAvatar !== avatar) {
            SetTransition({
                element: outgoingAvatar.node,
                className: 'is-visible',
                forwards: false,
                duration,
                onTransitionEnd: () => {
                    outgoingAvatar.node.remove();
                    outgoingAvatarMiddleware?.destroy();
                },
                useRafs
            });
        }
        this.container.append(avatar.node);
    }
    changeSendAsPeerId(sendAsPeerId, skipAnimation) {
        this.sendAsPeerId = sendAsPeerId;
        this.onChange(sendAsPeerId);
        return this.updateAvatar(sendAsPeerId, skipAnimation);
    }
    getDefaultSendAsPeerId() {
        if (this.forPaidReaction) {
            return this.defaultPeerId;
        }
        const full = getCachedFullPeer(this.peerId);
        void fullPeersStore.request(this.peerId);
        return full?.default_send_as ? backend.model.peer.peerId(full.default_send_as) : undefined;
    }
    async updateManual(skipAnimation) {
        const peerId = this.peerId;
        const peer = getPeer(peerId);
        if(!isChannelPeer(peer) || isMonoforumPeer(peer)) {
            return;
        }
        if(this.updatingPromise) {
            this.pendingUpdate = true;
            return;
        }
        this.pendingUpdate = false;
        const middleware = this.middlewareHelper.get(() => {
            return !this.updatingPromise || this.updatingPromise === updatingPromise;
        });
        const { container } = this;
        const chatId = peerId.toChatId();
        const sendAsPeerId = this.getDefaultSendAsPeerId();
        const result = sendAsPeerId === undefined ? fullPeersStore.request(this.peerId).then((full) => full?.default_send_as ? backend.model.peer.peerId(full.default_send_as) : undefined) : sendAsPeerId;
        const wasSkippingAnimation = skipAnimation;
        if (result instanceof Promise) {
            skipAnimation = undefined;
        }
        const auto = wasSkippingAnimation && !skipAnimation;
        const updatingPromise = this.updatingPromise = callbackify(result, async(sendAsPeerId) => {
            if (!middleware() || sendAsPeerId === undefined)
                return;
            await this.changeSendAsPeerId(sendAsPeerId, skipAnimation);
            if (!middleware())
                return;
            Promise.all([
                backend.chats.getSendAs(chatId, this.forPaidReaction),
                apiManagerProxy.isPremiumFeaturesHidden()
            ]).then(([sendAsPeers, isPremiumFeaturesHidden]) => {
                if (!middleware())
                    return;
                if (isPremiumFeaturesHidden) {
                    sendAsPeers = sendAsPeers.filter((sendAsPeer) => !backend.model.peer.isSendAsPremiumRequired(sendAsPeer));
                }
                const peers = sendAsPeers.map((sendAsPeer) => {
                    return {
                        peerId: backend.model.peer.peerId(sendAsPeer.peer),
                        needPremium: backend.model.peer.isSendAsPremiumRequired(sendAsPeer)
                    };
                });
                const idx = peers.findIndex((peer) => peer.peerId === sendAsPeerId);
                if (idx !== -1) {
                    const peer = peers.splice(idx, 1)[0];
                    peers.unshift(peer);
                }
                else {
                    peers.unshift({ peerId: sendAsPeerId });
                }
                // * save AFTER folding in the current peer — for paid reactions the personal account
                // * isn't part of the server list and is injected above; slicing earlier dropped it from
                // * the canonical pool, so it vanished on the first re-render triggered by a selection.
                this.sendAsPeers = peers.slice();
                this.updateButtons(peers);
            });
            const callback = () => {
                this.onReady(container, skipAnimation);
                if (!this.addedListener) {
                    this.listenerSetter.add(rootScope)('peer_full_update', (peerId) => {
                        if (this.peerId === peerId) {
                            this.update();
                        }
                    });
                    this.addedListener = true;
                }
            };
            if (auto) {
                callback();
                return;
            }
            return callback;
        });
        updatingPromise.finally(() => {
            if(this.updatingPromise === updatingPromise) {
                this.updatingPromise = undefined;
                if(this.pendingUpdate) {
                    this.pendingUpdate = false;
                    if(this.peerId === peerId) {
                        void this.update();
                    }
                }
            }
        });
        if(!auto) {
            return updatingPromise;
        }
    }
    update(skipAnimation) {
        return this.updateManual(skipAnimation).then((callback) => callback === null || callback === void 0 ? void 0 : callback());
    }
    setPeerId(peerId) {
        /* if(this.avatar) {
          this.avatar.remove();
          this.avatar = undefined;
        } */
        this.pendingUpdate = false;
        this.middlewareHelper.clean();
        this.buttonsMiddlewareHelper = undefined;
        this.updatingPromise = undefined;
        this.peerId = peerId;
    }
    getSendAsPeerId() {
        return this.sendAsPeerId;
    }
    destroy() {
        this.container.remove();
        this.setPeerId();
        this.listenerSetter.removeAll();
    }
}
