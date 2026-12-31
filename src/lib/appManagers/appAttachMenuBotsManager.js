import { AppManager } from '@appManagers/manager';
import assumeType from '@helpers/assumeType';
import makeError from '@helpers/makeError';
import getAttachMenuBotIcon from '@appManagers/utils/attachMenuBots/getAttachMenuBotIcon';
import { randomLong } from '@helpers/random';
const BOTS_SUPPORTED = true;
export default class AppAttachMenuBotsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.clear = (init = false) => {
            if (!init) {
                this.attachMenuBots.clear();
                this.attachMenuBotsArr = undefined;
            }
            else {
                this.attachMenuBots = new Map();
            }
        };
        this.onUpdateAttachMenuBots = (update) => {
            this.clear();
            this.getAttachMenuBots();
        };
        this.onUpdateWebViewResultSent = (update) => {
            this.rootScope.dispatchEvent('web_view_result_sent', update.query_id);
        };
    }
    after() {
        this.clear(true);
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateAttachMenuBots: this.onUpdateAttachMenuBots,
            updateWebViewResultSent: this.onUpdateWebViewResultSent
        });
        this.rootScope.addEventListener('user_auth', () => {
            this.appAttachMenuBotsManager.getAttachMenuBots();
            setInterval(() => {
                this.onUpdateAttachMenuBots({ _: 'updateAttachMenuBots' });
            }, 30 * 60e3);
        });
    }
    onLanguageChange() {
        var _a;
        if (!((_a = this.attachMenuBots) === null || _a === void 0 ? void 0 : _a.size)) {
            return;
        }
        this.onUpdateAttachMenuBots({ _: 'updateAttachMenuBots' });
    }
    saveAttachMenuBot(attachMenuBot) {
        this.attachMenuBots.set(attachMenuBot.bot_id, attachMenuBot);
        const menuBotIcon = getAttachMenuBotIcon(attachMenuBot);
        if (menuBotIcon) {
            menuBotIcon.icon = this.appDocsManager.saveDoc(menuBotIcon.icon, { type: 'attachMenuBotIcon', botId: attachMenuBot.bot_id });
            this.apiFileManager.downloadMedia({ media: menuBotIcon.icon });
        }
        this.rootScope.dispatchEvent('attach_menu_bot', attachMenuBot);
        return attachMenuBot;
    }
    saveAttachMenuBots(attachMenuBots) {
        if (attachMenuBots.saved)
            return;
        attachMenuBots.saved = true;
        attachMenuBots.forEach((user) => this.saveAttachMenuBot(user));
    }
    saveBotApp(botId, botApp) {
        if (!botApp) {
            return;
        }
        assumeType(botApp);
        const referenceContext = {
            type: 'botApp',
            botId,
            appName: botApp.short_name
        };
        botApp.photo = this.appPhotosManager.savePhoto(botApp.photo, referenceContext);
        botApp.document = this.appDocsManager.saveDoc(botApp.document, referenceContext);
        return botApp;
    }
    getAttachMenuBots() {
        var _a;
        return (_a = this.attachMenuBotsArr) !== null && _a !== void 0 ? _a : this.apiManager.invokeApiSingleProcess({
            method: 'messages.getAttachMenuBots',
            processResult: (attachMenuBots) => {
                assumeType(attachMenuBots);
                this.appUsersManager.saveApiUsers(attachMenuBots.users);
                this.saveAttachMenuBots(attachMenuBots.bots);
                return this.attachMenuBotsArr = attachMenuBots.bots.slice(0, BOTS_SUPPORTED ? undefined : 0);
            }
        });
    }
    getAttachMenuBotCached(botId) {
        return this.attachMenuBots.get(botId);
    }
    getAttachMenuBot(botId, overwrite) {
        var _a;
        if (!this.appUsersManager.isAttachMenuBot(botId) || !BOTS_SUPPORTED) {
            throw makeError('BOT_INVALID');
        }
        return (_a = (!overwrite && this.getAttachMenuBotCached(botId))) !== null && _a !== void 0 ? _a : this.apiManager.invokeApiSingleProcess({
            method: 'messages.getAttachMenuBot',
            params: {
                bot: this.appUsersManager.getUserInput(botId)
            },
            processResult: (attachMenuBotsBot) => {
                this.appUsersManager.saveApiUsers(attachMenuBotsBot.users);
                const attachMenuBot = this.saveAttachMenuBot(attachMenuBotsBot.bot);
                return attachMenuBot;
            }
        });
    }
    requestWebView(options) {
        const { botId, peerId, url, fromBotMenu, fromSwitchWebView, fromSideMenu, themeParams = this.apiManager.getThemeParams(), 
        // platform,
        silent, sendAsPeerId, startParam, isSimpleWebView, app, writeAllowed, main, compact, fullscreen } = options;
        const platform = 'web';
        const commonOptions = {
            start_param: startParam,
            theme_params: themeParams,
            compact,
            fullscreen,
            platform
        };
        if (app) {
            return this.apiManager.invokeApiSingleProcess({
                method: 'messages.requestAppWebView',
                params: Object.assign(Object.assign({}, commonOptions), { peer: this.appPeersManager.getInputPeerById(peerId), write_allowed: writeAllowed, app: {
                        _: 'inputBotAppID',
                        access_hash: app.access_hash,
                        id: app.id
                    } })
            });
        }
        if (isSimpleWebView) {
            return this.apiManager.invokeApiSingleProcess({
                method: 'messages.requestSimpleWebView',
                params: Object.assign(Object.assign({}, commonOptions), { bot: this.appUsersManager.getUserInput(botId), url, from_switch_webview: fromSwitchWebView, from_side_menu: fromSideMenu })
            });
        }
        if (main) {
            return this.apiManager.invokeApiSingleProcess({
                method: 'messages.requestMainWebView',
                params: Object.assign(Object.assign({}, commonOptions), { peer: this.appPeersManager.getInputPeerById(peerId), bot: this.appUsersManager.getUserInput(botId) })
            });
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.requestWebView',
            params: Object.assign(Object.assign({}, commonOptions), { peer: this.appPeersManager.getInputPeerById(peerId), bot: this.appUsersManager.getUserInput(botId), silent,
                url, reply_to: this.appMessagesManager.getInputReplyTo(options), from_bot_menu: fromBotMenu, send_as: sendAsPeerId ? this.appPeersManager.getInputPeerById(sendAsPeerId) : undefined })
        });
    }
    prolongWebView(options) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.prolongWebView',
            params: {
                peer: this.appPeersManager.getInputPeerById(options.peerId),
                bot: this.appUsersManager.getUserInput(options.botId),
                query_id: options.queryId,
                silent: options.silent,
                reply_to: this.appMessagesManager.getInputReplyTo(options),
                send_as: options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined
            }
        });
    }
    replaceCachedAttachMenuBot(botId, attachMenuBot) {
        this.attachMenuBots.set(botId, attachMenuBot);
        if (Array.isArray(this.attachMenuBotsArr)) {
            const idx = this.attachMenuBotsArr.findIndex((item) => item?.bot_id === botId);
            if (idx !== -1) {
                this.attachMenuBotsArr = this.attachMenuBotsArr.slice();
                this.attachMenuBotsArr[idx] = attachMenuBot;
            }
        }
        this.rootScope.dispatchEvent('attach_menu_bot', attachMenuBot);
    }
    async toggleBotInAttachMenu(botId, enabled, writeAllowed) {
        const previous = this.attachMenuBots.get(botId);
        let nextBot;
        if (previous) {
            const nextFlags = Object.assign({}, previous.pFlags);
            if (enabled) {
                delete nextFlags.inactive;
            }
            else {
                nextFlags.inactive = true;
            }
            nextBot = Object.assign({}, previous, { pFlags: nextFlags });
            this.replaceCachedAttachMenuBot(botId, nextBot);
        }
        try {
            const result = await this.apiManager.invokeApiSingleProcess({
                method: 'messages.toggleBotInAttachMenu',
                params: {
                    bot: this.appUsersManager.getUserInput(botId),
                    enabled,
                    write_allowed: writeAllowed
                }
            });
            return nextBot || result;
        }
        catch (err) {
            if (previous) {
                this.replaceCachedAttachMenuBot(botId, previous);
            }
            throw err;
        }
    }
    sendWebViewData(botId, buttonText, data) {
        return this.apiManager.invokeApi('messages.sendWebViewData', {
            bot: this.appUsersManager.getUserInput(botId),
            button_text: buttonText,
            data,
            random_id: randomLong()
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
        });
    }
    getBotApp(botId, shortName) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getBotApp',
            params: {
                app: {
                    _: 'inputBotAppShortName',
                    bot_id: this.appUsersManager.getUserInput(botId),
                    short_name: shortName
                },
                hash: 0
            },
            processResult: (messagesBotApp) => {
                messagesBotApp.app = this.saveBotApp(botId, messagesBotApp.app);
                return messagesBotApp;
            }
        });
    }
    getPopularAppBots(offset = '', limit = 50) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'bots.getPopularAppBots',
            params: {
                limit,
                offset
            },
            processResult: (popularAppBots) => {
                this.appPeersManager.saveApiPeers(popularAppBots);
                return {
                    nextOffset: popularAppBots.next_offset,
                    userIds: popularAppBots.users.map((user) => user.id)
                };
            }
        });
    }
    invokeWebViewCustomMethod(botId, customMethod, params) {
        return this.apiManager.invokeApi('bots.invokeWebViewCustomMethod', {
            bot: this.appUsersManager.getUserInput(botId),
            custom_method: customMethod,
            params: {
                _: 'dataJSON',
                data: JSON.stringify(params)
            }
        });
    }
    getRequestedWebViewButton(botId, webappReqId) {
        return this.apiManager.invokeApi('bots.getRequestedWebViewButton', {
            bot: this.appUsersManager.getUserInput(botId),
            webapp_req_id: webappReqId
        });
    }
}
