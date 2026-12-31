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
import { patchE2eBackend } from '@/vue/settings/e2eBackendPatch';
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
            restoreBackend();
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__chatReactionsVueE2E;
        }
    };
    const restoreBackend = patchE2eBackend({
        reactions: {
            getActiveAvailableReactions: async() => availableReactions
        },
        profile: {
            getChatFull: async() => ({
                _: 'chatFull',
                available_reactions: {
                    _: 'chatReactionsSome',
                    reactions: [{ _: 'reactionEmoji', emoticon: '👍' }]
                }
            })
        },
        chats: {
            isBroadcast: async() => false,
            setChatAvailableReactions: async(_chatId, reactions) => {
                saves.push(reactions);
            }
        }
    });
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
            chatId: 55
        }
    });
    window.__chatReactionsVueE2E = state;
    return state;
}
