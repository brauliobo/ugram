import { getDatabaseState } from '@config/databases/state';
import AppStorage from '@lib/storage';
import { AppManager } from '@appManagers/manager';
import { getFloodWaitTime } from './utils/getFloodWaitTime';
const DEVICE_STORAGE_QUOTA_SIZE = 5 * 1024 * 1024; // 5 MB
const DEVICE_STORAGE_QUOTA_KEYS = 10;
export default class AppBotsManager extends AppManager {
    after() {
        this.webAppStorage = new AppStorage(getDatabaseState(this.getAccountNumber()), 'webapp');
    }
    canSendMessage(botId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.canSendMessage',
            params: {
                bot: this.appUsersManager.getUserInput(botId)
            }
        });
    }
    allowSendMessage(botId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.allowSendMessage',
            params: {
                bot: this.appUsersManager.getUserInput(botId)
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    async getAdminedBots() {
        const users = await this.apiManager.invokeApi('bots.getAdminedBots');
        this.appUsersManager.saveApiUsers(users);
        return users;
    }
    toggleEmojiStatusPermission(botId, enabled) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.toggleUserEmojiStatusPermission',
            params: {
                bot: this.appUsersManager.getUserInput(botId),
                enabled
            },
            processResult: (ok) => {
                this.appProfileManager.refreshFullPeerIfNeeded(botId.toPeerId());
            }
        });
    }
    readBotStorage(botId, scope, key) {
        return this.webAppStorage.get(`${botId.toString()}:${scope}:${key}`);
    }
    readBotInternalStorage(botId, key) {
        return this.readBotStorage(botId, 'internal', key);
    }
    readBotDeviceStorage(botId, key) {
        return this.readBotStorage(botId, 'device', key);
    }
    writeBotStorage(botId, scope, key, value) {
        return this.webAppStorage.set({ [`${botId.toString()}:${scope}:${key}`]: value });
    }
    async deleteBotStorage(botId, scope, key) {
        await this.webAppStorage.delete(`${botId.toString()}:${scope}:${key}`);
    }
    writeBotInternalStorage(botId, key, value) {
        return this.writeBotStorage(botId, 'internal', key, value);
    }
    async writeBotDeviceStorage(botId, key, value) {
        var _a, _b;
        if (typeof key !== 'string')
            return 'KEY_INVALID';
        if (typeof value !== 'string' && value !== null)
            return 'VALUE_INVALID';
        const oldValue = await this.readBotDeviceStorage(botId, key);
        if (oldValue === value)
            return null;
        const existed = !!oldValue;
        if (!existed && !value)
            return null;
        const prevQuota = Number((_a = (await this.readBotInternalStorage(botId, 'deviceStorageUsed'))) !== null && _a !== void 0 ? _a : '0');
        const oldItemQuota = oldValue ? key.length + oldValue.length : 0;
        const newQuota = prevQuota - oldItemQuota + (value ? key.length + value.length : 0);
        const prevQuotaKeys = Number((_b = (await this.readBotInternalStorage(botId, 'deviceStorageUsedKeys'))) !== null && _b !== void 0 ? _b : '0');
        const newQuotaKeys = prevQuotaKeys + (value ? 1 : 0) - (existed ? 1 : 0);
        if (newQuota > DEVICE_STORAGE_QUOTA_SIZE || newQuotaKeys > DEVICE_STORAGE_QUOTA_KEYS) {
            return 'QUOTA_EXCEEDED';
        }
        try {
            if (value) {
                await this.writeBotStorage(botId, 'device', key, value);
            }
            else {
                await this.deleteBotStorage(botId, 'device', key);
            }
            await this.writeBotInternalStorage(botId, 'deviceStorageUsed', newQuota.toString());
            await this.writeBotInternalStorage(botId, 'deviceStorageUsedKeys', newQuotaKeys.toString());
        }
        catch (err) {
            return 'UNKNOWN_ERROR';
        }
        return null;
    }
    async clearBotDeviceStorage(botId) {
        const prefix = `${botId.toString()}:device:`;
        const keys = await this.webAppStorage.getAllKeys();
        const keysToDelete = keys.filter(key => typeof key === 'string' && key.startsWith(prefix));
        await Promise.all(keysToDelete.map(key => this.webAppStorage.delete(key)));
        await this.writeBotInternalStorage(botId, 'deviceStorageUsed', '0');
        await this.writeBotInternalStorage(botId, 'deviceStorageUsedKeys', '0');
    }
    async getPreparedMessage(botId, messageId) {
        const res = await this.apiManager.invokeApiSingleProcess({
            method: 'messages.getPreparedInlineMessage',
            params: {
                bot: this.appUsersManager.getUserInput(botId),
                id: messageId
            }
        });
        this.appUsersManager.saveApiUsers(res.users);
        if (res.result._ === 'botInlineMediaResult') {
            if (res.result.document) {
                this.appDocsManager.saveDoc(res.result.document);
            }
            if (res.result.photo) {
                this.appPhotosManager.savePhoto(res.result.photo);
            }
        }
        return res;
    }
    async createManagedBot({ managerId, botName, username }) {
        try {
            const user = await this.apiManager.invokeApi('bots.createBot', {
                manager_id: this.appUsersManager.getUserInput(managerId.toUserId()),
                name: botName,
                username: username
            });
            if (user._ === 'userEmpty')
                return { status: 'error' };
            this.appUsersManager.saveApiUser(user);
            return { status: 'created', user };
        }
        catch (e) {
            const error = e;
            const waitTimeResult = getFloodWaitTime(error);
            if (waitTimeResult.hasWaitTime) {
                return { status: 'wait', waitTime: waitTimeResult.waitTime };
            }
            return { status: 'error' };
        }
    }
    async checkUsername(username) {
        try {
            const isAvailable = await this.apiManager.invokeApi('bots.checkUsername', { username });
            return isAvailable ? 'available' : 'taken';
        }
        catch (e) {
            const error = e;
            if (error.type === 'USERNAME_OCCUPIED')
                return 'taken';
            if (error.type === 'USERNAME_INVALID')
                return 'invalid';
            return 'error';
        }
    }
}
