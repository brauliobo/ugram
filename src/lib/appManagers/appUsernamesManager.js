import { AppManager } from '@appManagers/manager';
export default class AppUsernamesManager extends AppManager {
    resolveUsername({ username }) {
        return this.appUsersManager.resolveUsername(username);
    }
    checkUsername({ username, peerId }) {
        if (peerId && peerId.isAnyChat()) {
            return this.appChatsManager.checkUsername(peerId.toChatId(), username);
        }
        return this.appUsersManager.checkUsername(username);
    }
    async updateUsername({username, peerId}) {
        if (peerId && peerId.isAnyChat()) {
            await this.appChatsManager.updateUsername(peerId.toChatId(), username);
        } else {
            await this.appUsersManager.updateUsername(username);
        }
    }
    toggleUsername({ username, active, peerId }) {
        if (!peerId || peerId === this.appUsersManager.userId) {
            return this.apiManager.invokeApi('account.toggleUsername', { username, active });
        }
        else if (peerId.isAnyChat()) {
            const chatId = peerId.toChatId();
            const promise = this.apiManager.invokeApi('channels.toggleUsername', {
                channel: this.appChatsManager.getChannelInput(chatId),
                username,
                active
            });
            return this.appChatsManager.refreshChatAfterRequest(chatId, promise);
        }
        else {
            return this.apiManager.invokeApi('bots.toggleUsername', {
                bot: this.appUsersManager.getUserInput(peerId),
                username,
                active
            });
        }
    }
    reorderUsernames({ peerId, order }) {
        if (!peerId || peerId === this.appUsersManager.userId) {
            return this.apiManager.invokeApi('account.reorderUsernames', { order });
        }
        else if (peerId.isAnyChat()) {
            const chatId = peerId.toChatId();
            const promise = this.apiManager.invokeApi('channels.reorderUsernames', {
                channel: this.appChatsManager.getChannelInput(chatId),
                order
            });
            return this.appChatsManager.refreshChatAfterRequest(chatId, promise);
        }
        else {
            return this.apiManager.invokeApi('bots.reorderUsernames', {
                bot: this.appUsersManager.getUserInput(peerId),
                order
            });
        }
    }
    // Resolves Fragment collectible identities without attributing ownership locally.
    getCollectibleInfo(collectible) {
        return this.apiManager.invokeApiSingle('fragment.getCollectibleInfo', {collectible});
    }
}
