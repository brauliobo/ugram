import contextMenuController from '@helpers/contextMenuController';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import cancelEvent from '@helpers/dom/cancelEvent';
import ListenerSetter from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import rootScope from '@lib/rootScope';
import { ButtonMenuSync } from '@components/buttonMenu';
import PopupPremium from '@components/popups/premium';
import ChatContextMenu from '@components/chat/contextMenu';
import { ChatReactionsMenu } from '@components/chat/reactionsMenu';
import backend from '@backend';
export default class SendMenu {
    constructor(options) {
        this.options = options;
        this.middlewareHelper = options.middleware.create();
        this.createMenu();
    }
    setPeerParams(params) {
        this.type = params.peerId === rootScope.myId ? 'reminder' : 'schedule';
        this.isPaid = params.isPaid;
    }
    createButtons() {
        return [{
                icon: 'mute',
                text: 'Chat.Send.WithoutSound',
                onClick: this.options.onSilentClick,
                verify: () => this.type === 'schedule'
            }, {
                icon: 'schedule',
                text: 'Chat.Send.ScheduledMessage',
                onClick: this.options.onScheduleClick,
                verify: () => this.type === 'schedule' && !this.isPaid
            }, {
                icon: 'schedule',
                text: 'Chat.Send.SetReminder',
                onClick: this.options.onScheduleClick,
                verify: () => this.type === 'reminder'
            }, {
                icon: 'online',
                text: 'Schedule.SendWhenOnline',
                onClick: this.options.onSendWhenOnlineClick,
                verify: async() => { var _a, _b; return this.type === 'schedule' && (await ((_b = (_a = this.options).canSendWhenOnline) === null || _b === void 0 ? void 0 : _b.call(_a))) && !this.isPaid; }
            }, {
                icon: 'crossround',
                text: 'Effect.Remove',
                danger: true,
                onClick: () => this.options.onEffect(undefined),
                verify: () => { var _a, _b; return !!((_b = (_a = this.options).effect) === null || _b === void 0 ? void 0 : _b.call(_a)); }
            }];
    }
    createMenu() {
        this.middlewareHelper.clean();
        const middleware = this.middlewareHelper.get();
        const listenerSetter = new ListenerSetter();
        middleware.onClean(() => {
            listenerSetter.removeAll();
        });
        this.createButtons();
        const buttons = this.createButtons();
        const element = ButtonMenuSync({ buttons, listenerSetter });
        element.classList.add('menu-send', this.options.openSide);
        this.options.onRef(element);
        attachContextMenuListener({
            element: this.options.onContextElement,
            callback: async(e) => {
                var _a, _b, _c, _d;
                if (this.options.onOpen && !this.options.onOpen()) {
                    return;
                }
                cancelEvent(e);
                await Promise.all(buttons.map(async(button) => {
                    const result = await button.verify();
                    button.element.classList.toggle('hide', !result);
                }));
                const middlewareHelper = getMiddleware();
                const middleware = middlewareHelper.get();
                const reactionsMenuPosition = 'horizontal';
                let reactionsMenu;
                if ((_b = (_a = this.options).withEffects) === null || _b === void 0 ? void 0 : _b.call(_a)) {
                    reactionsMenu = new ChatReactionsMenu({
                        managers: undefined,
                        type: reactionsMenuPosition,
                        middleware,
                        onFinish: async(reaction) => {
                            contextMenuController.close();
                            reaction = await reaction;
                            if (!reaction) {
                                return;
                            }
                            const stickerDocId = reaction.document_id;
                            if (!rootScope.premium && !reactionsMenu.freeCustomEmoji.has(stickerDocId)) {
                                PopupPremium.show({ feature: 'premium_stickers' });
                                return;
                            }
                            const availableEffects = await backend.reactions.getAvailableEffects();
                            const availableEffect = availableEffects.find((effect) => effect.effect_sticker_id === stickerDocId);
                            this.options.onEffect(availableEffect.id);
                        },
                        getOpenPosition: (hasMenu) => ChatContextMenu.getReactionsOpenPosition(reactionsMenu, hasMenu),
                        isEffects: true
                    });
                    await reactionsMenu.init();
                    // const menuPadding = ChatContextMenu.getReactionsMenuPadding(reactionsMenuPosition);
                }
                const reactionsCallbacks = reactionsMenu && ChatContextMenu.appendReactionsMenu({ element: element, reactionsMenu, reactionsMenuPosition });
                (_d = (_c = this.options).onToggle) === null || _d === void 0 ? void 0 : _d.call(_c, true);
                contextMenuController.openBtnMenu(element, () => {
                    var _a, _b;
                    (_b = (_a = this.options).onToggle) === null || _b === void 0 ? void 0 : _b.call(_a, false);
                    reactionsCallbacks === null || reactionsCallbacks === void 0 ? void 0 : reactionsCallbacks.onClose();
                    middlewareHelper.destroy();
                    this.createMenu();
                    setTimeout(() => {
                        element.remove();
                    }, 400);
                });
                reactionsCallbacks === null || reactionsCallbacks === void 0 ? void 0 : reactionsCallbacks.onAfterInit();
            },
            listenerSetter
        });
    }
}
;
