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
                if(publicForward.message) publicForward.message = this.appMessagesManager.saveMessage(publicForward.message);
                publicForward.story = publicForward.story && this.appStoriesManager.saveStoryItem(publicForward.story, this.appStoriesManager.getPeerStoriesCache(this.appPeersManager.getPeerId(publicForward.peer)));
            });
            return statsPublicForwards;
        };
    }
    async getInvokeOptions({ peerId, dcId }) {
        const options = {};
        if (peerId.isUser()) {
            return options;
        }
        dcId !== null && dcId !== void 0 ? dcId : (dcId = await callbackify(this.appProfileManager.getChatFull(peerId.toChatId()), async(chatFull) => {
            let dcId = chatFull.stats_dc;
            if (dcId === undefined) {
                dcId = await this.apiManager.getBaseDcId();
            }
            return dcId;
        }));
        options.dcId = dcId;
        return options;
    }
    async getBroadcastStats(params) {
        const options = await this.getInvokeOptions(params);
        return this.apiManager.invokeApiSingleProcess({
            method: 'stats.getBroadcastStats',
            params: {
                channel: this.appChatsManager.getChannelInput(params.peerId.toChatId()),
                dark: params.dark
            },
            processResult: (stats) => {
                stats.recent_posts_interactions?.forEach((postInteractionCounters) => {
                    if (postInteractionCounters._ === 'postInteractionCountersMessage') {
                        postInteractionCounters.msg_id = this.appMessagesIdsManager.generateMessageId(postInteractionCounters.msg_id, params.peerId.toChatId());
                    }
                });
                return {
                    stats,
                    dcId: options.dcId
                };
            },
            options: {
                ...options,
                overwrite: true,
                timeoutMs: 45000
            }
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
    async getMegagroupStats(params) {
        const options = await this.getInvokeOptions(params);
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
            options: {
                ...options,
                overwrite: true,
                timeoutMs: 45000
            }
        });
    }
    async getMessagePublicForwards(params) {
        if (isEphemeralMessageId(params.mid)) {
            throw makeError('MESSAGE_ID_INVALID');
        }
        const options = await this.getInvokeOptions(params);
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
    }
    async getMessageStats(params) {
        if (isEphemeralMessageId(params.mid)) {
            throw makeError('MESSAGE_ID_INVALID');
        }
        const options = await this.getInvokeOptions(params);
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
    }
    async getPollStats(params) {
        if (isEphemeralMessageId(params.mid)) {
            throw makeError('MESSAGE_ID_INVALID');
        }
        const options = await this.getInvokeOptions(params);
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
    }
    async getStoryStats(params) {
        const options = await this.getInvokeOptions(params);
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
    }
    async getStoryPublicForwards(params) {
        const options = await this.getInvokeOptions(params);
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
    }
}
