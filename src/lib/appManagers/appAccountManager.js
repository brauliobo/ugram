import {SERVICE_PEER_ID} from '@appManagers/constants';
import App from '@config/app';
import ctx from '@environment/ctx';
import { bigIntFromBytes } from '@helpers/bigInt/bigIntConversion';
import tsNow from '@helpers/tsNow';
import { areSameUnconfirmedAuthorizations } from '@helpers/unconfirmedAuthorizations';
import AccountController from '@lib/accounts/accountController';
import { AppManager } from '@appManagers/manager';
import { DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD, normalizeAuthorizationAutoconfirmPeriod } from '@appManagers/utils/authorizationAutoconfirmPeriod';
import { attachAuthCodePhone } from '@appManagers/utils/authCode';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import makeError from '@helpers/makeError';
function loginCodes(text) {
    return (text.match(/\d[\d-]*/g) || []).map((code) => code.replaceAll('-', '')).filter((code) => code.length >= 5 && code.length <= 7);
}

function applyUnconfirmedAuthorizationUpdate(authorizations, update) {
    var _a, _b, _c;
    const updated = authorizations.filter((authorization) => {
        return '' + authorization.hash !== '' + update.hash;
    });
    if (update.pFlags.unconfirmed) {
        updated.unshift({
            hash: update.hash,
            date: (_a = update.date) !== null && _a !== void 0 ? _a : 0,
            device: (_b = update.device) !== null && _b !== void 0 ? _b : '',
            location: (_c = update.location) !== null && _c !== void 0 ? _c : ''
        });
    }
    return updated;
}
function filterExpiredUnconfirmedAuthorizations(authorizations, period, now = tsNow(true)) {
    return authorizations.filter((authorization) => {
        return authorization.date + period > now;
    });
}
function makePeerColor(color, backgroundEmojiId) {
    if (color && typeof color === 'object') {
        return color;
    }
    const peerColor = {
        _: 'peerColor',
        flags: 0
    };
    if (color !== undefined && color !== null) {
        peerColor.flags |= 1;
        peerColor.color = color;
    }
    if (backgroundEmojiId !== undefined && backgroundEmojiId !== null) {
        peerColor.flags |= 2;
        peerColor.background_emoji_id = backgroundEmojiId;
    }
    return peerColor;
}
export default class AppAccountManager extends AppManager {
    constructor() {
        super(...arguments);
        this.unconfirmedAuthorizations = [];
        this.unconfirmedAuthorizationMutationVersion = 0;
        this.unconfirmedAuthorizationClearVersion = 0;
        this.unconfirmedAuthorizationMutations = new Map();
        this.authorizationAutoconfirmPeriod = DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD;
        this.authorizationAutoconfirmPeriodVersion = 0;
        this.savedRingtones = undefined;
    }
    after() {
        const pendingUpdates = [];
        let loaded = false;
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateAutoSaveSettings: () => this.invalidateAutoSave(),
            updateWebBrowserSettings: () => this.rootScope.dispatchEvent('browser_settings_update'),
            updateWebBrowserException: () => this.rootScope.dispatchEvent('browser_settings_update'),
            updateNewAuthorization: (update) => {
                if (!loaded) {
                    pendingUpdates.push(update);
                    return;
                }
                this.processNewAuthorizationUpdate(update);
            },
            updateSavedRingtones: () => {
                this.savedRingtones = undefined;
                this.rootScope.dispatchEvent('saved_ringtones_update');
            }
        });
        this.rootScope.addEventListener('app_config', (appConfig) => {
            ++this.authorizationAutoconfirmPeriodVersion;
            this.setAuthorizationAutoconfirmPeriod(appConfig.authorization_autoconfirm_period, loaded);
        });
        this.rootScope.addEventListener('user_auth', () => {
            this.unconfirmedAuthorizationsLoaded.then(() => {
                this.getAuthorizations().catch(() => { });
            });
        });
        const periodVersion = this.authorizationAutoconfirmPeriodVersion;
        const loadedPromise = this.appStateManager.getState().then((state) => {
            var _a, _b;
            if (periodVersion === this.authorizationAutoconfirmPeriodVersion) {
                this.setAuthorizationAutoconfirmPeriod((_a = state.appConfig) === null || _a === void 0 ? void 0 : _a.authorization_autoconfirm_period, false);
            }
            const saved = (_b = state.unconfirmedAuthorizations) !== null && _b !== void 0 ? _b : [];
            const restored = filterExpiredUnconfirmedAuthorizations(saved, this.authorizationAutoconfirmPeriod);
            this.unconfirmedAuthorizations = restored;
            if (!areSameUnconfirmedAuthorizations(saved, restored)) {
                this.appStateManager.pushToState('unconfirmedAuthorizations', restored);
            }
            loaded = true;
            pendingUpdates.forEach((update) => this.processNewAuthorizationUpdate(update));
            this.scheduleAuthorizationExpiration();
        });
        this.unconfirmedAuthorizationsLoaded = loadedPromise;
        return loadedPromise;
    }
    setAuthorizationAutoconfirmPeriod(period, updateAuthorizations = true) {
        const normalizedPeriod = normalizeAuthorizationAutoconfirmPeriod(period);
        if (this.authorizationAutoconfirmPeriod === normalizedPeriod)
            return;
        this.authorizationAutoconfirmPeriod = normalizedPeriod;
        if (updateAuthorizations) {
            this.setUnconfirmedAuthorizations(this.unconfirmedAuthorizations);
        }
    }
    scheduleAuthorizationExpiration() {
        if (this.authorizationExpirationTimeout !== undefined) {
            ctx.clearTimeout(this.authorizationExpirationTimeout);
            this.authorizationExpirationTimeout = undefined;
        }
        if (!this.unconfirmedAuthorizations.length)
            return;
        const expiresAt = Math.min(...this.unconfirmedAuthorizations.map((authorization) => {
            return authorization.date + this.authorizationAutoconfirmPeriod;
        }));
        const delay = Math.max(0, expiresAt - tsNow(true)) * 1000;
        this.authorizationExpirationTimeout = ctx.setTimeout(() => {
            this.authorizationExpirationTimeout = undefined;
            this.setUnconfirmedAuthorizations(this.unconfirmedAuthorizations);
        }, delay);
    }
    setUnconfirmedAuthorizations(authorizations) {
        const updated = filterExpiredUnconfirmedAuthorizations(authorizations, this.authorizationAutoconfirmPeriod);
        if (areSameUnconfirmedAuthorizations(this.unconfirmedAuthorizations, updated)) {
            this.scheduleAuthorizationExpiration();
            return;
        }
        this.unconfirmedAuthorizations = updated;
        this.appStateManager.pushToState('unconfirmedAuthorizations', updated);
        this.rootScope.dispatchEvent('unconfirmed_authorizations_update', updated);
        this.scheduleAuthorizationExpiration();
    }
    processNewAuthorizationUpdate(update) {
        const updated = applyUnconfirmedAuthorizationUpdate(this.unconfirmedAuthorizations, update);
        this.recordUnconfirmedAuthorizationMutation(update.hash, updated.find((authorization) => '' + authorization.hash === '' + update.hash));
        this.setUnconfirmedAuthorizations(updated);
    }
    removeUnconfirmedAuthorization(hash) {
        this.recordUnconfirmedAuthorizationMutation(hash);
        this.setUnconfirmedAuthorizations(this.unconfirmedAuthorizations.filter((authorization) => {
            return '' + authorization.hash !== '' + hash;
        }));
    }
    recordUnconfirmedAuthorizationMutation(hash, authorization) {
        this.unconfirmedAuthorizationMutations.set('' + hash, {
            version: ++this.unconfirmedAuthorizationMutationVersion,
            authorization
        });
    }
    applyUnconfirmedAuthorizationMutations(authorizations, afterVersion) {
        if (this.unconfirmedAuthorizationClearVersion > afterVersion) {
            authorizations = [];
            afterVersion = this.unconfirmedAuthorizationClearVersion;
        }
        const mutations = Array.from(this.unconfirmedAuthorizationMutations.entries())
            .filter(([, mutation]) => mutation.version > afterVersion)
            .sort((a, b) => a[1].version - b[1].version);
        return mutations.reduce((updated, [hash, mutation]) => {
            updated = updated.filter((authorization) => '' + authorization.hash !== hash);
            if (mutation.authorization) {
                updated.unshift(mutation.authorization);
            }
            return updated;
        }, authorizations);
    }
    getUnconfirmedAuthorizationsFromSessions(authorizations) {
        return authorizations
            .filter((authorization) => authorization.pFlags.unconfirmed)
            .map((authorization) => ({
            hash: authorization.hash,
            date: authorization.date_created,
            device: [authorization.device_model, authorization.platform].filter(Boolean).join(', ') ||
                [authorization.app_name, authorization.app_version].filter(Boolean).join(' '),
            location: [authorization.region, authorization.country].filter(Boolean).join(', ')
        }))
            .sort((a, b) => b.date - a.date);
    }
    getUnconfirmedAuthorizations() {
        return this.unconfirmedAuthorizations.slice();
    }
    initPasskeyRegistration() {
        return this.apiManager.invokeApi('account.initPasskeyRegistration');
    }
    registerPasskey(credential) {
        return this.apiManager.invokeApi('account.registerPasskey', { credential });
    }
    getPasskeys() {
        return this.apiManager.invokeApi('account.getPasskeys');
    }
    deletePasskey(id) {
        return this.apiManager.invokeApiSingle('account.deletePasskey', { id });
    }
    initPasskeyLogin() {
        return this.apiManager.invokeApi('auth.initPasskeyLogin', {
            api_hash: App.hash,
            api_id: App.id
        });
    }
    getPasskeyLoginOptions() {
        return Promise.all([
            this.apiManager.getBaseDcId(),
            this.initPasskeyLogin()
        ]);
    }
    setPasskeyLoginBaseDcId(dcId) {
        return this.apiManager.setBaseDcId(dcId);
    }
    async finishPasskeyLogin(credential, fromDcId) {
        const fromAuthKey = fromDcId ? await this.apiManager.getAuthKeyFromHex((await AccountController.get(this.getAccountNumber()))[`dc${fromDcId}_auth_key`]) : undefined;
        return this.apiManager.invokeApi('auth.finishPasskeyLogin', Object.assign({ credential }, (fromDcId ? {
            from_dc_id: fromDcId,
            from_auth_key_id: bigIntFromBytes(fromAuthKey.id.reverse()).toString()
        } : {})), { ignoreErrors: true }).then((authorization) => {
            if (authorization._ === 'auth.authorization') {
                this.apiManager.setUser(authorization.user);
            }
            return authorization;
        });
    }
    sendSignInCode(phoneNumber) {
        return this.apiManager.invokeApi('auth.sendCode', {
            phone_number: phoneNumber,
            api_id: App.id,
            api_hash: App.hash,
            settings: {
                _: 'codeSettings',
                pFlags: {}
            }
        }).then(async(code) => {
            if (code._ === 'auth.sentCodeSuccess' && code.authorization._ === 'auth.authorization') {
                await this.apiManager.setUser(code.authorization.user);
            }
            return attachAuthCodePhone(code, phoneNumber);
        });
    }
    // Verifies a recovery code without consuming the recovery transition.
    checkRecoveryPassword(code) {
        return this.apiManager.invokeApiSingle('auth.checkRecoveryPassword', {code});
    }
    // Paid-auth challenge for a login flow that has a payment form.
    checkPaidAuth(phoneNumber, phoneCodeHash, formId) {
        return this.apiManager.invokeApi('auth.checkPaidAuth', {
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash,
            form_id: formId
        }).then(async(result) => {
            if(result._ === 'auth.sentCodeSuccess') await this.apiManager.setUser(result.authorization.user);
            return result;
        });
    }
    // Firebase delivery is native-only; callers must provide one attestation secret.
    requestFirebaseSms(phoneNumber, phoneCodeHash, {safetyNetToken, playIntegrityToken, iosPushSecret} = {}) {
        const flags = (safetyNetToken ? 1 : 0) | (iosPushSecret ? 2 : 0) | (playIntegrityToken ? 4 : 0);
        if (!flags) {
            return Promise.reject(makeError('FIREBASE_TOKEN_REQUIRED'));
        }
        return this.apiManager.invokeApi('auth.requestFirebaseSms', {
            flags,
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash,
            safety_net_token: safetyNetToken,
            play_integrity_token: playIntegrityToken,
            ios_push_secret: iosPushSecret
        });
    }
    invalidateSignInCodes({text, forwarded}) {
        const candidates = new Set(loginCodes(text));
        if(!candidates.size && !forwarded) return;
        const codes = new Set();
        const messages = this.appMessagesManager.getHistoryMessagesStorage(SERVICE_PEER_ID);
        for(const [id, message] of messages) {
            if(message.media || message.pFlags.out || !message.message) continue;
            for(const code of loginCodes(message.message)) {
                if(candidates.has(code) || forwarded?.includes(id)) codes.add(code);
            }
        }
        if(codes.size) return this.apiManager.invokeApiSingle('account.invalidateSignInCodes', {codes: [...codes]});
    }
    resendSignInCode(phoneNumber, phoneCodeHash, reason) {
        const params = {
            flags: reason ? 1 : 0,
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash
        };
        if (reason) {
            params.reason = reason;
        }
        return this.apiManager.invokeApi('auth.resendCode', params, {
            ignoreErrors: true,
            rawError: true
        }).then((code) => attachAuthCodePhone(code, phoneNumber));
    }
    cancelSignInCode(phoneNumber, phoneCodeHash) {
        return this.apiManager.invokeApi('auth.cancelCode', {
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash
        }, {
            ignoreErrors: true,
            rawError: true
        });
    }
    reportMissingSignInCode(phoneNumber, phoneCodeHash, mobileNetworkCode = 'none') {
        return this.apiManager.invokeApi('auth.reportMissingCode', {
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash,
            mnc: mobileNetworkCode || 'none'
        }, {
            ignoreErrors: true,
            rawError: true
        });
    }
    getSavedMusicIds() {
        return this.apiManager.invokeApiSingle('account.getSavedMusicIds', {hash: 0});
    }
    async isMusicSaved(documentId) {
        const {ids} = await this.getSavedMusicIds();
        return ids.some((id) => String(id) === String(documentId));
    }
    async saveMusic(document, unsave = false, afterDocument) {
        const result = await this.apiManager.invokeApi('account.saveMusic', {
            unsave: unsave || undefined,
            id: getDocumentInput(document),
            after_id: afterDocument && getDocumentInput(afterDocument)
        });
        if(!result) throw new Error('MUSIC_NOT_SAVED');
        const userId = this.rootScope.myId.toUserId();
        const {documents} = await this.appProfileManager.getSavedMusic(userId, 0, 1);
        this.appProfileManager.modifyCachedFullUser(userId, (full) => {
            full.saved_music = documents[0];
        });
        this.rootScope.dispatchEvent('saved_music_update', {document, remove: unsave, afterId: afterDocument?.id});
    }
    async signIn(params) {
        const authorization = await this.apiManager.invokeApi('auth.signIn', params, { ignoreErrors: true });
        if (authorization._ === 'auth.authorization') {
            await this.apiManager.setUser(authorization.user);
        }
        return authorization;
    }
    async signUp(params) {
        const authorization = await this.apiManager.invokeApi('auth.signUp', params);
        if (authorization._ === 'auth.authorization') {
            await this.apiManager.setUser(authorization.user);
        }
        return authorization;
    }
    async processLoginToken(loginToken) {
        if (loginToken._ === 'auth.loginTokenSuccess' && loginToken.authorization._ === 'auth.authorization') {
            await this.apiManager.setUser(loginToken.authorization.user);
        }
        return loginToken;
    }
    acceptLoginToken(token) {
        return this.apiManager.invokeApi('auth.acceptLoginToken', {token});
    }
    resetLoginEmail(phoneNumber, phoneCodeHash) {
        return this.apiManager.invokeApi('auth.resetLoginEmail', {
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash
        });
    }
    async exportLoginToken(exceptIds) {
        const loginToken = await this.apiManager.invokeApi('auth.exportLoginToken', {
            api_id: App.id,
            api_hash: App.hash,
            except_ids: exceptIds
        }, { ignoreErrors: true });
        return this.processLoginToken(loginToken);
    }
    async importLoginToken(token, dcId) {
        if (dcId !== undefined) {
            await this.apiManager.setBaseDcId(dcId);
        }
        const loginToken = await this.apiManager.invokeApi('auth.importLoginToken', { token }, Object.assign(Object.assign({}, (dcId !== undefined ? { dcId } : {})), { ignoreErrors: true }));
        return this.processLoginToken(loginToken);
    }
    async importWebTokenAuthorization(data) {
        await this.apiManager.setBaseDcId(data.dcId);
        const authorization = await this.apiManager.invokeApi('auth.importWebTokenAuthorization', {
            api_id: App.id,
            api_hash: App.hash,
            web_auth_token: data.token
        }, { dcId: data.dcId, ignoreErrors: true });
        if (authorization._ === 'auth.authorization') {
            await this.apiManager.setUser(authorization.user);
        }
        return authorization;
    }
    prepareSignIn() {
        return this.apiManager.invokeApi('help.getNearestDc').then((nearestDcResult) => {
            const dcs = new Set([1, 2, 3, 4, 5]);
            dcs.delete(nearestDcResult.this_dc);
            if (nearestDcResult.nearest_dc !== nearestDcResult.this_dc) {
                dcs.delete(nearestDcResult.nearest_dc);
                this.apiManager.getNetworkerVoid(nearestDcResult.nearest_dc);
            }
            const warmNextDc = async() => {
                const dcId = dcs.values().next().value;
                if (!dcId)
                    return;
                dcs.delete(dcId);
                const accountData = await AccountController.get(this.getAccountNumber());
                const key = accountData[`dc${dcId}_auth_key`];
                if (key)
                    return warmNextDc();
                setTimeout(() => {
                    this.apiManager.getNetworkerVoid(dcId).finally(warmNextDc);
                }, 3000);
            };
            void warmNextDc();
            return nearestDcResult;
        });
    }
    getSuggestedLanguageCode() {
        return Promise.resolve(this.apiManager.getConfig()).then((config) => config.suggested_lang_code);
    }
    getAccountTTL() {
        return this.apiManager.invokeApiSingle('account.getAccountTTL');
    }
    // Loads the server presets used by Telegram's automatic media downloader.
    getAutoDownloadSettings(overwrite = false) {
        if (!overwrite && this.autoDownloadSettings) {
            return this.autoDownloadSettings;
        }
        const request = this.apiManager.invokeApiSingle('account.getAutoDownloadSettings');
        this.autoDownloadSettings = request;
        return request.finally(() => {
            if (this.autoDownloadSettings === request) {
                this.autoDownloadSettings = undefined;
            }
        });
    }
    saveAutoDownloadSettings(settings, {low = false, high = false} = {}) {
        const flags = (low ? 1 : 0) | (high ? 2 : 0);
        return this.apiManager.invokeApi('account.saveAutoDownloadSettings', {
            flags,
            low: low || undefined,
            high: high || undefined,
            settings
        }).then((result) => {
            this.autoDownloadSettings = undefined;
            this.rootScope.dispatchEvent('auto_download_settings_update');
            return result;
        });
    }
    getAutoSaveSettings(overwrite = false) {
        if (!overwrite && this.autoSaveSettings) {
            return this.autoSaveSettings;
        }
        const read = (settings) => ({
            photos: !!settings.pFlags.photos,
            videos: !!settings.pFlags.videos,
            videoLimit: Number(settings.video_max_size ?? 100 * 1024 * 1024)
        });
        const request = this.apiManager.invokeApi('account.getAutoSaveSettings').then((result) => {
            this.appPeersManager.saveApiPeers(result);
            return {
                private: read(result.users_settings),
                groups: read(result.chats_settings),
                channels: read(result.broadcasts_settings),
                exceptions: result.exceptions.map(({peer, settings}) => ({
                    peerId: this.appPeersManager.getPeerId(peer),
                    ...read(settings)
                }))
            };
        });
        this.autoSaveSettings = request;
        return request.catch((error) => {
            if(this.autoSaveSettings === request) this.autoSaveSettings = undefined;
            throw error;
        });
    }
    saveAutoSaveSettings(settings, {users = false, chats = false, broadcasts = false, peerId} = {}) {
        const flags = (users ? 1 : 0) | (chats ? 2 : 0) | (broadcasts ? 4 : 0) | (peerId === undefined ? 0 : 8);
        return this.apiManager.invokeApi('account.saveAutoSaveSettings', {
            flags,
            users: users || undefined,
            chats: chats || undefined,
            broadcasts: broadcasts || undefined,
            peer: peerId === undefined ? undefined : this.appPeersManager.getInputPeerById(peerId),
            settings
        }).then((result) => {
            this.invalidateAutoSave();
            return result;
        });
    }
    invalidateAutoSave() {
        this.autoSaveSettings = undefined;
        this.rootScope.dispatchEvent('auto_save_settings_update');
    }
    async deleteAutoSaveExceptions() {
        await this.apiManager.invokeApiSingle('account.deleteAutoSaveExceptions');
        this.invalidateAutoSave();
    }
    getDefaultBackgroundEmojis(overwrite = false) {
        return this.getEmojiCatalog('account.getDefaultBackgroundEmojis', overwrite);
    }
    getDefaultProfilePhotoEmojis(overwrite = false) {
        return this.getEmojiCatalog('account.getDefaultProfilePhotoEmojis', overwrite);
    }
    getDefaultGroupPhotoEmojis(overwrite = false) {
        return this.getEmojiCatalog('account.getDefaultGroupPhotoEmojis', overwrite);
    }
    getCollectibleEmojiStatuses(overwrite = false) {
        if (!overwrite && this.collectibleEmojiStatuses) {
            return this.collectibleEmojiStatuses;
        }
        const request = this.apiManager.invokeApiHashable({
            method: 'account.getCollectibleEmojiStatuses',
            params: {hash: 0}
        });
        this.collectibleEmojiStatuses = request;
        return request.finally(() => {
            if (this.collectibleEmojiStatuses === request) {
                this.collectibleEmojiStatuses = undefined;
            }
        });
    }
    clearRecentEmojiStatuses() {
        return this.apiManager.invokeApiSingle('account.clearRecentEmojiStatuses').then((result) => {
            this.apiUpdatesManager.processLocalUpdate({_: 'updateRecentEmojiStatuses'});
            return result;
        });
    }
    getEmojiCatalog(method, overwrite = false) {
        const key = method.split('.').pop();
        if (!overwrite && this.emojiCatalogs?.[key]) {
            return this.emojiCatalogs[key];
        }
        this.emojiCatalogs ??= {};
        const request = this.apiManager.invokeApiHashable({
            method,
            params: {hash: 0}
        });
        this.emojiCatalogs[key] = request;
        return request.finally(() => {
            if (this.emojiCatalogs[key] === request) {
                this.emojiCatalogs[key] = undefined;
            }
        });
    }
    setAccountTTL(days) {
        return this.apiManager.invokeApi('account.setAccountTTL', {
            ttl: {
                _: 'accountDaysTTL',
                days
            }
        });
    }
    setAuthorizationTTL(days) {
        return this.apiManager.invokeApi('account.setAuthorizationTTL', {
            authorization_ttl_days: days
        });
    }
    sendVerifyPhoneCode(phoneNumber, settings = { _: 'codeSettings', pFlags: {} }) {
        return this.apiManager.invokeApi('account.sendVerifyPhoneCode', {
            phone_number: phoneNumber,
            settings
        }).then((code) => attachAuthCodePhone(code, phoneNumber));
    }
    verifyPhone(phoneNumber, phoneCodeHash, phoneCode) {
        return this.apiManager.invokeApi('account.verifyPhone', {
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash,
            phone_code: phoneCode
        });
    }
    sendChangePhoneCode(phoneNumber, settings = { _: 'codeSettings', pFlags: {} }) {
        return this.apiManager.invokeApi('account.sendChangePhoneCode', {
            phone_number: phoneNumber,
            settings
        }, {ignoreErrors: true, rawError: true}).then((code) => attachAuthCodePhone(code, phoneNumber));
    }
    async changePhone(phoneNumber, phoneCodeHash, phoneCode) {
        const user = await this.apiManager.invokeApi('account.changePhone', {
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash,
            phone_code: phoneCode
        }, {ignoreErrors: true, rawError: true});
        this.appUsersManager.saveApiUser(user);
        return user;
    }
    sendConfirmPhoneCode(hash, settings = { _: 'codeSettings', pFlags: {} }) {
        return this.apiManager.invokeApi('account.sendConfirmPhoneCode', {
            hash,
            settings
        }, {ignoreErrors: true, rawError: true});
    }
    confirmPhone(phoneCodeHash, phoneCode) {
        return this.apiManager.invokeApi('account.confirmPhone', {
            phone_code_hash: phoneCodeHash,
            phone_code: phoneCode
        }, {ignoreErrors: true, rawError: true});
    }
    getTermsOfServiceUpdate() {
        return this.apiManager.invokeApiSingle('help.getTermsOfServiceUpdate');
    }
    acceptTermsOfService(id) {
        return this.apiManager.invokeApi('help.acceptTermsOfService', { id });
    }
    getSupport() {
        return this.apiManager.invokeApiSingle('help.getSupport').then((support) => {
            if (support?._ === 'help.support') {
                this.appUsersManager.saveApiUser(support.user);
            }
            return support;
        });
    }
    getSupportName() {
        return this.apiManager.invokeApiSingle('help.getSupportName');
    }
    getUserInfo(userId) {
        return this.apiManager.invokeApiSingle('help.getUserInfo', {
            user_id: this.appUsersManager.getUserInput(userId)
        });
    }
    editUserInfo(userId, message, entities = []) {
        return this.apiManager.invokeApi('help.editUserInfo', {
            user_id: this.appUsersManager.getUserInput(userId),
            message,
            entities
        });
    }
    getDeepLinkInfo(path) {
        return this.apiManager.invokeApiSingle('help.getDeepLinkInfo', {path});
    }
    getAppUpdate(source = '') {
        return this.apiManager.invokeApiSingle('help.getAppUpdate', {source}).then((result) => {
            if (result?._ === 'help.appUpdate') {
                if (result.document) {
                    result.document = this.appDocsManager.saveDoc(result.document, {type: 'appUpdate'});
                }
                if (result.sticker) {
                    result.sticker = this.appDocsManager.saveDoc(result.sticker, {type: 'appUpdateSticker'});
                }
            }
            return result;
        });
    }
    saveAppLog(events) {
        return this.apiManager.invokeApi('help.saveAppLog', {events});
    }
    // CDN keys are read-only transport configuration and remain manager-owned.
    getCdnConfig() {
        return this.apiManager.invokeApiSingle('help.getCdnConfig');
    }
    async getSavedRingtones(overwrite = false) {
        if (!overwrite && this.savedRingtones) {
            return this.savedRingtones;
        }
        const result = await this.apiManager.invokeApiHashable({
            method: 'account.getSavedRingtones',
            overwrite,
            processResult: (savedRingtones) => {
                if (savedRingtones._ === 'account.savedRingtones') {
                    savedRingtones.ringtones.forEach((document) => this.appDocsManager.saveDoc(document, { type: 'savedRingtones' }));
                }
                return savedRingtones;
            }
        });
        this.savedRingtones = result;
        return result;
    }
    async setRingtoneSaved(document, saved = true) {
        await this.apiManager.invokeApi('account.saveRingtone', {
            id: getDocumentInput(document),
            unsave: !saved
        });
        this.savedRingtones = undefined;
        this.rootScope.dispatchEvent('saved_ringtones_update');
    }
    async uploadRingtone(file) {
        const inputFile = await this.apiFileManager.upload({
            file,
            fileName: file.name
        });
        const document = await this.apiManager.invokeApi('account.uploadRingtone', {
            file: inputFile,
            file_name: file.name,
            mime_type: file.type || 'audio/ogg'
        });
        this.appDocsManager.saveDoc(document, { type: 'savedRingtones' });
        this.savedRingtones = undefined;
        this.rootScope.dispatchEvent('saved_ringtones_update');
        return document;
    }
    sendVerifyEmailCode(purpose, email) {
        return this.apiManager.invokeApi('account.sendVerifyEmailCode', { purpose, email });
    }
    verifyEmail(purpose, verification) {
        return this.apiManager.invokeApi('account.verifyEmail', { purpose, verification });
    }
    getAuthorizations() {
        if (this.authorizationsPromise)
            return this.authorizationsPromise;
        const mutationVersion = this.unconfirmedAuthorizationMutationVersion;
        const promise = this.authorizationsPromise = this.apiManager.invokeApi('account.getAuthorizations')
            .then((authorizations) => {
            this.setUnconfirmedAuthorizations(this.applyUnconfirmedAuthorizationMutations(this.getUnconfirmedAuthorizationsFromSessions(authorizations.authorizations), mutationVersion));
            return authorizations;
        })
            .finally(() => {
            if (this.authorizationsPromise === promise) {
                this.authorizationsPromise = undefined;
            }
        });
        return promise;
    }
    resetAuthorization(hash) {
        return this.apiManager.invokeApi('account.resetAuthorization', { hash }).then((result) => {
            if (result) {
                this.removeUnconfirmedAuthorization(hash);
            }
            return result;
        });
    }
    resetAuthorizations() {
        return this.apiManager.invokeApi('auth.resetAuthorizations').then((result) => {
            if (result) {
                this.unconfirmedAuthorizationClearVersion = ++this.unconfirmedAuthorizationMutationVersion;
                this.unconfirmedAuthorizationMutations.clear();
                this.setUnconfirmedAuthorizations([]);
            }
            return result;
        });
    }
    // Wraps account.changeAuthorizationSettings. Used by the Speakers-and-Camera
    // settings tab to flip the "Accept calls on this device" switch — which the
    // server stores as the inverted `call_requests_disabled` flag on the
    // session's Authorization. `hash` is the session id from getAuthorizations().
    changeAuthorizationSettings(hash, options) {
        return this.apiManager.invokeApi('account.changeAuthorizationSettings', {
            hash,
            call_requests_disabled: options.callRequestsDisabled,
            encrypted_requests_disabled: options.encryptedRequestsDisabled,
            confirmed: options.confirmed
        }).then((result) => {
            if (result && options.confirmed) {
                this.removeUnconfirmedAuthorization(hash);
            }
            return result;
        });
    }
    // Account-level controls shared by settings, privacy and profile surfaces.
    async getAdsEnabled() {
        const profile = await this.appProfileManager.getProfile(this.rootScope.myId.toUserId());
        return !!profile.pFlags.sponsored_enabled;
    }
    toggleSponsoredMessages(enabled) {
        return this.apiManager.invokeApi('account.toggleSponsoredMessages', {enabled}).then((result) => {
            this.appProfileManager.modifyCachedFullUser(this.rootScope.myId.toUserId(), (profile) => {
                profile.pFlags.sponsored_enabled = enabled;
            });
            this.rootScope.dispatchEvent('sponsored_messages_update', enabled);
            return result;
        });
    }
    updateDeviceLocked(period) {
        return this.apiManager.invokeApi('account.updateDeviceLocked', {period});
    }
    getWebBrowserSettings(hash = 0) {
        return this.apiManager.invokeApiHashable({
            method: 'account.getWebBrowserSettings',
            params: {hash}
        });
    }
    updateWebBrowserSettings({openExternalBrowser, displayCloseButton} = {}) {
        const flags = (openExternalBrowser ? 1 : 0) | (displayCloseButton ? 2 : 0);
        return this.apiManager.invokeApi('account.updateWebBrowserSettings', {
            flags,
            open_external_browser: openExternalBrowser || undefined,
            display_close_button: displayCloseButton || undefined
        });
    }
    toggleWebBrowserSettingsException(url, options = {}) {
        const deleting = !!options.delete;
        const hasOpenExternalBrowser = options.openExternalBrowser !== undefined;
        const flags = (hasOpenExternalBrowser ? 1 : 0) | (deleting ? 2 : 0);
        return this.apiManager.invokeApi('account.toggleWebBrowserSettingsException', {
            flags,
            delete: deleting || undefined,
            open_external_browser: options.openExternalBrowser,
            url
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
            return this.getWebBrowserSettings();
        });
    }
    deleteWebBrowserSettingsExceptions() {
        return this.apiManager.invokeApiSingle('account.deleteWebBrowserSettingsExceptions');
    }
    reportPeer(peerId, reason, message = '') {
        return this.apiManager.invokeApi('account.reportPeer', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            reason,
            message
        });
    }
    reportProfilePhoto(peerId, photo, reason, message = '') {
        return this.apiManager.invokeApi('account.reportProfilePhoto', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            photo_id: getPhotoInput(photo),
            reason,
            message
        });
    }
    getChannelDefaultEmojiStatuses() {
        return this.apiManager.invokeApiHashable({
            method: 'account.getChannelDefaultEmojiStatuses',
            params: { hash: 0 }
        });
    }
    getChannelRestrictedStatusEmojis() {
        return this.apiManager.invokeApiHashable({
            method: 'account.getChannelRestrictedStatusEmojis',
            params: { hash: 0 }
        });
    }
    updateColor({ forProfile = false, color, backgroundEmojiId } = {}) {
        const hasColor = color !== undefined || backgroundEmojiId !== undefined;
        const peerColor = hasColor ? makePeerColor(color, backgroundEmojiId) : undefined;
        const updates = this.apiManager.invokeApi('account.updateColor', {
            flags: (forProfile ? 2 : 0) | (hasColor ? 4 : 0),
            for_profile: forProfile || undefined,
            color: peerColor
        });
        return updates.then((result) => {
            if (hasColor && this.appUsersManager) {
                const user = this.appUsersManager.getSelf();
                if (user) {
                    this.appUsersManager.saveApiUser(Object.assign(Object.assign({}, user), { [forProfile ? 'profile_color' : 'color']: peerColor }));
                }
            }
            return result;
        });
    }
    confirmUnconfirmedAuthorization(hash) {
        return this.changeAuthorizationSettings(hash, { confirmed: true });
    }
    deleteAccount(reason) {
        return this.apiManager.invokeApi('account.deleteAccount', { reason });
    }
}
