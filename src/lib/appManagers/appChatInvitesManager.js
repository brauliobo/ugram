var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import Modes from '@config/modes';
import { AppManager } from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
function starsSubscriptionPricing(amount) {
    return {
        _: 'starsSubscriptionPricing',
        amount,
        period: Modes.test ? 60 : 2592000
    };
}
export default class AppChatInvitesManager extends AppManager {
    constructor() {
        super(...arguments);
        this.onUpdatePendingJoinRequests = (update) => __awaiter(this, void 0, void 0, function* () {
            if (this.appCommunitiesManager.handlePendingJoinRequestsUpdate(update)) {
                return;
            }
            const peerId = getPeerId(update.peer);
            const state = yield this.appStateManager.getState();
            delete state.hideChatJoinRequests[peerId];
            this.appStateManager.pushToState('hideChatJoinRequests', state.hideChatJoinRequests);
            this.rootScope.dispatchEvent('chat_requests', {
                chatId: peerId.toChatId(),
                recentRequesters: update.recent_requesters,
                requestsPending: update.requests_pending
            });
        });
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updatePendingJoinRequests: this.onUpdatePendingJoinRequests,
            updateJoinChatWebViewDecision: (update) => {
                this.rootScope.dispatchEvent('join_chat_webview_decision', update);
            }
        });
    }
    saveChatInvite(hash, chatInvite) {
        if (!chatInvite) {
            return;
        }
        if (chatInvite.chat) {
            this.appChatsManager.saveApiChat(chatInvite.chat, true);
        }
        if (chatInvite.photo) {
            chatInvite.photo = this.appPhotosManager.savePhoto(chatInvite.photo, { type: 'chatInvite', hash });
        }
        return chatInvite;
    }
    exportChatInvite({ chatId, expireDate, usageLimit, requestNeeded, title, stars }) {
        return this.apiManager.invokeApi('messages.exportChatInvite', {
            peer: this.appChatsManager.getInputPeer(chatId),
            expire_date: expireDate,
            usage_limit: usageLimit,
            request_needed: requestNeeded,
            title,
            subscription_pricing: stars ? starsSubscriptionPricing(stars) : undefined
        });
    }
    checkChatInvite(hash) {
        return this.apiManager.invokeApi('messages.checkChatInvite', { hash }).then((chatInvite) => {
            return this.appChatInvitesManager.saveChatInvite(hash, chatInvite);
        });
    }
    importChatInvite(hash) {
        return this.apiManager.invokeApi('messages.importChatInvite', { hash })
            .then((result) => {
            const processed = this.appChatsManager.processChatInviteJoinResult(result);
            if (processed._ === 'chatInviteJoinWebView') {
                return processed;
            }
            this.apiUpdatesManager.processUpdateMessage(processed);
            const chat = processed.chats[0];
            return chat.id;
        });
    }
    requestChatJoinWebView(queryId, themeParams) {
        return this.apiManager.invokeApi('messages.requestChatJoinWebView', {
            query_id: queryId,
            theme_params: themeParams !== null && themeParams !== void 0 ? themeParams : this.apiManager.getThemeParams(),
            platform: 'web'
        });
    }
    getExportedChatInvites({ chatId, revoked, adminId }) {
        return this.apiManager.invokeApi('messages.getExportedChatInvites', {
            peer: this.appChatsManager.getInputPeer(chatId),
            admin_id: adminId ? this.appUsersManager.getUserInput(adminId) : { _: 'inputUserSelf' },
            limit: 50,
            revoked
        }).then((exportedChatInvites) => {
            this.appUsersManager.saveApiUsers(exportedChatInvites.users);
            return exportedChatInvites;
        });
    }
    editExportedChatInvite({ chatId, link, expireDate, usageLimit, requestNeeded, title, revoked }) {
        return this.apiManager.invokeApi('messages.editExportedChatInvite', {
            peer: this.appChatsManager.getInputPeer(chatId),
            revoked,
            link,
            expire_date: expireDate,
            usage_limit: usageLimit,
            request_needed: requestNeeded,
            title
        }).then((exportedChatInvite) => {
            this.appUsersManager.saveApiUsers(exportedChatInvite.users);
            return exportedChatInvite;
        });
    }
    deleteRevokedExportedChatInvites(chatId, adminId) {
        return this.apiManager.invokeApi('messages.deleteRevokedExportedChatInvites', {
            peer: this.appChatsManager.getInputPeer(chatId),
            admin_id: this.appUsersManager.getUserInput(adminId)
        });
    }
    deleteExportedChatInvite(chatId, link) {
        return this.apiManager.invokeApi('messages.deleteExportedChatInvite', {
            peer: this.appChatsManager.getInputPeer(chatId),
            link
        });
    }
    getAdminsWithInvites(chatId) {
        return this.apiManager.invokeApi('messages.getAdminsWithInvites', {
            peer: this.appChatsManager.getInputPeer(chatId)
        }).then((chatAdminsWithInvites) => {
            this.appUsersManager.saveApiUsers(chatAdminsWithInvites.users);
            return chatAdminsWithInvites;
        });
    }
    getChatInviteImporters({ chatId, limit = 50, offsetDate = 0, offsetUserId, link, q, requested }) {
        const offsetUser = offsetUserId ? this.appUsersManager.getUserInput(offsetUserId) : { _: 'inputUserEmpty' };
        return this.apiManager.invokeApi('messages.getChatInviteImporters', {
            peer: this.appChatsManager.getInputPeer(chatId),
            limit,
            offset_date: offsetDate,
            offset_user: offsetUser,
            link,
            q,
            requested
        }).then((chatInviteImporters) => {
            this.appUsersManager.saveApiUsers(chatInviteImporters.users);
            return chatInviteImporters;
        });
    }
}
