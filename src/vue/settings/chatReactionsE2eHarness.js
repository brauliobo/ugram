var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountVue } from '@/vue';
import ChatReactionsTab from '@components/vueTabs/ChatReactionsTab.vue';
function createAvailableReaction(reaction, title) {
    return {
        _: 'availableReaction',
        reaction,
        title,
        static_icon: undefined,
        pFlags: {}
    };
}
export function mountChatReactionsE2E() {
    const host = document.createElement('div');
    host.className = 'chat-reactions-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    host.append(target);
    let mount;
    const saves = [];
    const availableReactions = [
        createAvailableReaction('👍', 'Like'),
        createAvailableReaction('🔥', 'Fire')
    ];
    const state = {
        saves,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__chatReactionsVueE2E;
        }
    };
    const managers = {
        reactionsManager: {
            getActiveAvailableReactions: () => __awaiter(this, void 0, void 0, function* () { return availableReactions; })
        },
        profileManager: {
            getChatFull: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'chatFull',
                    available_reactions: {
                        _: 'chatReactionsSome',
                        reactions: [{ _: 'reactionEmoji', emoticon: '👍' }]
                    }
                });
            })
        },
        chatsManager: {
            isBroadcast: () => __awaiter(this, void 0, void 0, function* () { return false; }),
            setChatAvailableReactions: (_chatId, reactions) => __awaiter(this, void 0, void 0, function* () {
                saves.push(reactions);
            })
        }
    };
    const tab = {
        header: document.createElement('div'),
        container: host,
        close: () => true,
        setConfirmationGuard: () => { }
    };
    mount = mountVue({
        component: ChatReactionsTab,
        target,
        props: {
            tab,
            chatId: 55,
            managers
        }
    });
    window.__chatReactionsVueE2E = state;
    return state;
}
