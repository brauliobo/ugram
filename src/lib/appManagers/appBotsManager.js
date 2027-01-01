import {buildUploadedInputMedia} from '@appManagers/messages/shared';
import {makeMessageMediaInput} from '@appManagers/utils/messages/makeMessageMediaInput';
import getPhotoMediaInput from '@appManagers/utils/photos/getPhotoMediaInput';
import getDocumentMediaInput from '@appManagers/utils/docs/getDocumentMediaInput';
import { getDatabaseState } from '@config/databases/state';
import AppStorage from '@lib/storage';
import { AppManager } from '@appManagers/manager';
import { getFloodWaitTime } from './utils/getFloodWaitTime';
const DEVICE_STORAGE_QUOTA_SIZE = 5 * 1024 * 1024; // 5 MB
const DEVICE_STORAGE_QUOTA_KEYS = 10;
function previewInput({video, file}) {
    return video ? getDocumentMediaInput(file) : getPhotoMediaInput(file);
}

export default class AppBotsManager extends AppManager {
    after() {
        this.webAppStorage = new AppStorage(getDatabaseState(this.getAccountNumber()), 'webapp');
        this.recommendedBots = new Map();
        this.recommendedBotsPromises = new Map();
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
    async getBotRecommendations(botId, {overwrite = false} = {}) {
        const userId = botId?.toUserId?.() || botId;
        const key = String(userId);
        if (!overwrite && this.recommendedBots.has(key)) {
            return this.recommendedBots.get(key);
        }
        if (!overwrite && this.recommendedBotsPromises.has(key)) {
            return this.recommendedBotsPromises.get(key);
        }
        const promise = this.apiManager.invokeApi('bots.getBotRecommendations', {
            bot: this.appUsersManager.getUserInput(userId)
        }).then((result) => {
            const users = result?.users || [];
            this.appUsersManager.saveApiUsers(users);
            const recommendations = {
                count: result?._ === 'users.usersSlice' ? result.count : users.length,
                updatedAt: Date.now(),
                users
            };
            this.recommendedBots.set(key, recommendations);
            this.rootScope.dispatchEvent('bot_recommendations_update', {
                botId: userId,
                ...recommendations
            });
            return recommendations;
        }).finally(() => {
            if (this.recommendedBotsPromises.get(key) === promise) {
                this.recommendedBotsPromises.delete(key);
            }
        });
        this.recommendedBotsPromises.set(key, promise);
        return promise;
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
        const existed = oldValue !== undefined && oldValue !== null;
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
    savePreparedInlineMessage({result, userId, peerTypes} = {}) {
        return this.apiManager.invokeApiSingle('messages.savePreparedInlineMessage', {
            flags: peerTypes === undefined ? 0 : 1,
            result,
            user_id: this.appUsersManager.getUserInput(userId),
            peer_types: peerTypes
        });
    }
    savePreviewMedia(previewMedia) {
        const media = previewMedia?.media;
        if (media?._ === 'messageMediaDocument') {
            media.document = this.appDocsManager.saveDoc(media.document, {type: 'botPreviewMedia'});
        } else if (media?._ === 'messageMediaPhoto') {
            media.photo = this.appPhotosManager.savePhoto(media.photo, {type: 'botPreviewMedia'});
        }
        const video = media._ === 'messageMediaDocument';
        const file = video ? media.document : media.photo;
        return {video, file, key: (video ? 'video-' : 'photo-') + file.id};
    }
    getBotPreviewInfo(botId, langCode = '') {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.getPreviewInfo',
            params: {
                bot: this.appUsersManager.getUserInput(botId),
                lang_code: langCode
            },
            processResult: async(result) => ({
                items: result.media.map((item) => this.savePreviewMedia(item)),
                languages: result.lang_codes,
                limit: (await this.apiManager.getAppConfig()).bot_preview_medias_max ?? 10
            })
        });
    }
    getBotPreviewMedias(botId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.getPreviewMedias',
            params: {bot: this.appUsersManager.getUserInput(botId)},
            processResult: (result) => ({items: result.map((item) => this.savePreviewMedia(item))})
        });
    }
    async saveBotPreview({botId, language, file, video, previous}) {
        const inputFile = await this.apiFileManager.upload({file});
        const uploaded = await this.apiManager.invokeApi('messages.uploadMedia', {
            peer: this.appPeersManager.getInputPeerById(botId.toPeerId()),
            media: buildUploadedInputMedia({
                attachType: video ? 'video' : 'photo',
                inputFile,
                fileType: file.type,
                attributes: video && [{_: 'documentAttributeVideo', pFlags: {supports_streaming: true}, ...video}]
            })
        });
        const media = makeMessageMediaInput(uploaded);
        return previous ?
            this.editBotPreviewMedia({botId, langCode: language, media: previewInput(previous), newMedia: media}) :
            this.addBotPreviewMedia({botId, langCode: language, media});
    }
    addBotPreviewMedia({botId, langCode = '', media} = {}) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.addPreviewMedia',
            params: {
                bot: this.appUsersManager.getUserInput(botId),
                lang_code: langCode,
                media
            },
            processResult: (result) => this.savePreviewMedia(result)
        });
    }
    editBotPreviewMedia({botId, langCode = '', media, newMedia} = {}) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.editPreviewMedia',
            params: {
                bot: this.appUsersManager.getUserInput(botId),
                lang_code: langCode,
                media,
                new_media: newMedia
            },
            processResult: (result) => this.savePreviewMedia(result)
        });
    }
    deleteBotPreviewMedia({botId, language, items}) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.deletePreviewMedia',
            params: {
                bot: this.appUsersManager.getUserInput(botId),
                lang_code: language,
                media: items.map(previewInput)
            }
        });
    }
    reorderBotPreviewMedias({botId, language, items}) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.reorderPreviewMedias',
            params: {
                bot: this.appUsersManager.getUserInput(botId),
                lang_code: language,
                order: items.map(previewInput)
            }
        });
    }
    checkBotDownloadFileParams(botId, fileName, url) {
        return this.apiManager.invokeApiSingle('bots.checkDownloadFileParams', {
            bot: this.appUsersManager.getUserInput(botId),
            file_name: fileName,
            url
        });
    }
    async getAffiliateProgram(botId) {
        const [profile, config] = await Promise.all([
            this.appProfileManager.getProfile(botId, true),
            this.apiManager.getAppConfig()
        ]);
        return {
            program: profile.starref_program,
            min: config.starref_min_commission_permille ?? 1,
            max: config.starref_max_commission_permille ?? 900
        };
    }
    updateBotStarRefProgram({botId, commissionPermille, durationMonths} = {}) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.updateStarRefProgram',
            params: {
                flags: durationMonths === undefined ? 0 : 1,
                bot: this.appUsersManager.getUserInput(botId),
                commission_permille: commissionPermille,
                duration_months: durationMonths
            },
            processResult: (program) => {
                const profile = this.appProfileManager.getCachedFullUser(botId);
                if(profile) profile.starref_program = program;
                this.rootScope.dispatchEvent('bot_star_ref_program_update', {botId, program});
                return program;
            }
        });
    }
    getBotAccessSettings(botId) {
        return this.apiManager.invokeApiSingle('bots.getAccessSettings', {
            bot: this.appUsersManager.getUserInput(botId)
        });
    }
    editBotAccessSettings({botId, restricted, addUsers} = {}) {
        return this.apiManager.invokeApiSingle('bots.editAccessSettings', {
            flags: (addUsers?.length ? 2 : 0) | (restricted === undefined ? 0 : 1),
            restricted,
            bot: this.appUsersManager.getUserInput(botId),
            add_users: addUsers?.map((id) => this.appUsersManager.getUserInput(id))
        });
    }
    async getVerification(peerId) {
        const [full, config] = await Promise.all([
            this.appProfileManager.getProfileByPeerId(peerId, true),
            this.apiManager.getAppConfig()
        ]);
        return {botId: full.bot_verification?.bot_id, limit: config.bot_verification_description_length_limit ?? 70};
    }
    async setCustomVerification({peerId, botId, enabled, customDescription}) {
        await this.apiManager.invokeApiSingle('bots.setCustomVerification', {
            enabled,
            bot: this.appUsersManager.getUserInput(botId),
            peer: this.appPeersManager.getInputPeerById(peerId),
            custom_description: customDescription
        });
        await this.appProfileManager.refreshFullPeer(peerId);
    }
    getBotMenuButton(botId) {
        return this.apiManager.invokeApiSingle('bots.getBotMenuButton', {
            user_id: this.appUsersManager.getUserInput(botId)
        });
    }
    setBotMenuButton(botId, button) {
        return this.apiManager.invokeApiSingle('bots.setBotMenuButton', {
            user_id: this.appUsersManager.getUserInput(botId),
            button
        });
    }
    getBotCommands(scope, langCode = '') {
        return this.apiManager.invokeApiSingle('bots.getBotCommands', {scope, lang_code: langCode});
    }
    setBotCommands(scope, langCode, commands) {
        return this.apiManager.invokeApiSingle('bots.setBotCommands', {scope, lang_code: langCode, commands});
    }
    resetBotCommands(scope, langCode = '') {
        return this.apiManager.invokeApiSingle('bots.resetBotCommands', {scope, lang_code: langCode});
    }
    setBotBroadcastDefaultAdminRights(adminRights) {
        return this.apiManager.invokeApiSingle('bots.setBotBroadcastDefaultAdminRights', {admin_rights: adminRights});
    }
    setBotGroupDefaultAdminRights(adminRights) {
        return this.apiManager.invokeApiSingle('bots.setBotGroupDefaultAdminRights', {admin_rights: adminRights});
    }
    exportBotToken(botId, revoke = false) {
        return this.apiManager.invokeApiSingle('bots.exportBotToken', {
            bot: this.appUsersManager.getUserInput(botId),
            revoke
        });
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
