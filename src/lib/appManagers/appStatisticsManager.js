var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import callbackify from '@helpers/callbackify';
import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import makeError from '@helpers/makeError';
export default class AppStatisticsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.processPublicForwards = (statsPublicForwards) => {
            this.appPeersManager.saveApiPeers(statsPublicForwards);
            statsPublicForwards.forwards.forEach((publicForward) => {
                publicForward.message = this.appMessagesManager.saveMessage(publicForward.message);
                publicForward.story = publicForward.story && this.appStoriesManager.saveStoryItem(publicForward.story, this.appStoriesManager.getPeerStoriesCache(this.appPeersManager.getPeerId(publicForward.peer)));
            });
            return statsPublicForwards;
        };
    }
    getInvokeOptions(_a) {
        return __awaiter(this, arguments, void 0, function* ({ peerId, dcId }) {
            const options = {};
            if (peerId.isUser()) {
                return options;
            }
            dcId !== null && dcId !== void 0 ? dcId : (dcId = yield callbackify(this.appProfileManager.getChatFull(peerId.toChatId()), (chatFull) => __awaiter(this, void 0, void 0, function* () {
                let dcId = chatFull.stats_dc;
                if (dcId === undefined) {
                    dcId = yield this.apiManager.getBaseDcId();
                }
                return dcId;
            })));
            options.dcId = dcId;
            return options;
        });
    }
    getBroadcastStats(params) {
        return __awaiter(this, void 0, void 0, function* () {
            const options = yield this.getInvokeOptions(params);
            return this.apiManager.invokeApiSingleProcess({
                method: 'stats.getBroadcastStats',
                params: {
                    channel: this.appChatsManager.getChannelInput(params.peerId.toChatId()),
                    dark: params.dark
                },
                processResult: (stats) => {
                    stats.recent_posts_interactions.forEach((postInteractionCounters) => {
                        if (postInteractionCounters._ === 'postInteractionCountersMessage') {
                            postInteractionCounters.msg_id = this.appMessagesIdsManager.generateMessageId(postInteractionCounters.msg_id, params.peerId.toChatId());
                        }
                    });
                    return {
                        stats,
                        dcId: options.dcId
                    };
                },
                options
            });
        });
    }
    loadAsyncGraph(token, x, dcId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'stats.loadAsyncGraph',
            params: {
                token,
                x
            },
            options: { dcId }
        });
    }
    getMegagroupStats(params) {
        return __awaiter(this, void 0, void 0, function* () {
            const options = yield this.getInvokeOptions(params);
            return this.apiManager.invokeApiSingleProcess({
                method: 'stats.getMegagroupStats',
                params: {
                    channel: this.appChatsManager.getChannelInput(params.peerId.toChatId()),
                    dark: params.dark
                },
                processResult: (stats) => {
                    this.appPeersManager.saveApiPeers(stats);
                    return {
                        stats,
                        dcId: options.dcId
                    };
                },
                options
            });
        });
    }
    getMessagePublicForwards(params) {
        return __awaiter(this, void 0, void 0, function* () {
            if (isEphemeralMessageId(params.mid)) {
                throw makeError('MESSAGE_ID_INVALID');
            }
            const options = yield this.getInvokeOptions(params);
            return this.apiManager.invokeApiSingleProcess({
                method: 'stats.getMessagePublicForwards',
                params: {
                    channel: this.appChatsManager.getChannelInput(params.peerId.toChatId()),
                    msg_id: getServerMessageId(params.mid),
                    offset: params.offset,
                    limit: params.limit
                },
                processResult: this.processPublicForwards,
                options
            });
        });
    }
    getMessageStats(params) {
        return __awaiter(this, void 0, void 0, function* () {
            if (isEphemeralMessageId(params.mid)) {
                throw makeError('MESSAGE_ID_INVALID');
            }
            const options = yield this.getInvokeOptions(params);
            return this.apiManager.invokeApiSingleProcess({
                method: 'stats.getMessageStats',
                params: {
                    channel: this.appChatsManager.getChannelInput(params.peerId.toChatId()),
                    dark: params.dark,
                    msg_id: getServerMessageId(params.mid)
                },
                processResult: (stats) => {
                    return {
                        stats,
                        dcId: options.dcId
                    };
                },
                options
            });
        });
    }
    getPollStats(params) {
        return __awaiter(this, void 0, void 0, function* () {
            if (isEphemeralMessageId(params.mid)) {
                throw makeError('MESSAGE_ID_INVALID');
            }
            const options = yield this.getInvokeOptions(params);
            return this.apiManager.invokeApiSingleProcess({
                method: 'stats.getPollStats',
                params: {
                    peer: this.appPeersManager.getInputPeerById(params.peerId),
                    dark: params.dark,
                    msg_id: getServerMessageId(params.mid)
                },
                processResult: (stats) => {
                    return {
                        stats,
                        dcId: options.dcId
                    };
                },
                options
            });
        });
    }
    getStoryStats(params) {
        return __awaiter(this, void 0, void 0, function* () {
            const options = yield this.getInvokeOptions(params);
            return this.apiManager.invokeApiSingleProcess({
                method: 'stats.getStoryStats',
                params: {
                    peer: this.appPeersManager.getInputPeerById(params.peerId),
                    dark: params.dark,
                    id: params.storyId
                },
                processResult: (stats) => {
                    return {
                        stats,
                        dcId: options.dcId
                    };
                },
                options
            });
        });
    }
    getStoryPublicForwards(params) {
        return __awaiter(this, void 0, void 0, function* () {
            const options = yield this.getInvokeOptions(params);
            return this.apiManager.invokeApiSingleProcess({
                method: 'stats.getStoryPublicForwards',
                params: {
                    peer: this.appPeersManager.getInputPeerById(params.peerId),
                    id: params.id,
                    limit: params.limit,
                    offset: params.offset
                },
                processResult: this.processPublicForwards,
                options
            });
        });
    }
}
