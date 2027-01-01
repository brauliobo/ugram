import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import { getEnvironment } from '@environment/utils';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import { nextRandomUint } from '@helpers/random';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {createCallHistoryRequest, projectCallHistoryResult} from '@/backends/telegram/calls/callHistory';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import appTabsManager from '@appManagers/appTabsManager';
import { AppManager } from '@appManagers/manager';
const CALL_CONFIG_REFRESH_MS = 12 * 60 * 60 * 1000;
const MAX_CALL_DEBUG_LENGTH = 16 * 1024;
export class AppCallsManager extends AppManager {
    after() {
        this.calls = new Map();
        this.callInputs = new Map();
        this.callConfig = undefined;
        this.callConfigPromise = undefined;
        this.callConfigUpdatedAt = 0;
        if (!getEnvironment().IS_CALL_SUPPORTED) {
            return;
        }
        this.apiUpdatesManager.addMultipleEventsListeners({
            updatePhoneCall: (update) => {
                this.saveCall(update.phone_call);
            },
            updatePhoneCallSignalingData: (update) => {
                var _a;
                this.log('signaling data', update.phone_call_id, (_a = update.data) === null || _a === void 0 ? void 0 : _a.length);
                this.rootScope.dispatchEvent('call_signaling', { callId: update.phone_call_id, data: update.data });
            },
            // Conference call chain delivery — both new blocks and emoji broadcasts
            // flow through `updateGroupCallChainBlocks`. The `sub_chain_id`
            // distinguishes the main chain (blocks) from the broadcast channel.
            updateGroupCallChainBlocks: (update) => {
                var _a;
                if (update.call._ !== 'inputGroupCall')
                    return;
                this.log('chain blocks', update.call.id, { subChainId: update.sub_chain_id, blocks: (_a = update.blocks) === null || _a === void 0 ? void 0 : _a.length, nextOffset: update.next_offset });
                this.rootScope.dispatchEvent('group_call_chain_blocks', {
                    callId: update.call.id,
                    subChainId: update.sub_chain_id,
                    blocks: update.blocks,
                    nextOffset: update.next_offset
                });
            }
        });
        const refreshCallConfig = () => {
            void this.getCallConfig({force: true}).catch((error) => {
                this.log.warn('getCallConfig', error);
            });
        };
        this.rootScope.addEventListener('user_auth', refreshCallConfig);
        setInterval(refreshCallConfig, CALL_CONFIG_REFRESH_MS);
    }
    computeKey(g_b, a, p) {
        this.log('computeKey (DH)');
        return this.cryptoWorker.invokeCrypto('compute-dh-key', g_b, a, p);
    }
    saveCall(call) {
        var _a;
        const isDiscarded = call._ === 'phoneCallDiscarded';
        this.log('saveCall', call.id, call._, isDiscarded ? (_a = call.reason) === null || _a === void 0 ? void 0 : _a._ : undefined);
        if (call.access_hash !== undefined) {
            this.callInputs.set(call.id, { _: 'inputPhoneCall', id: call.id, access_hash: call.access_hash });
        }
        const oldCall = this.calls.get(call.id);
        if (oldCall) {
            // if(shouldUpdate) {
            safeReplaceObject(oldCall, call);
            // }
            if (isDiscarded) {
                this.calls.delete(call.id);
            }
            call = oldCall;
        }
        else if (!isDiscarded) {
            this.calls.set(call.id, call);
        }
        const tabs = appTabsManager.getTabs();
        tabs.sort((a, b) => a.state.idleStartTime - b.state.idleStartTime);
        const tab = tabs.find((tab) => tab.state.accountNumber === this.getAccountNumber());
        const anyTab = tabs[0];
        // this.rootScope.dispatchEvent('call_update', call);
        if (tab) {
            MTProtoMessagePort.getInstance().invokeVoid('event', {
                name: 'call_update',
                args: [call],
                accountNumber: this.getAccountNumber()
            }, tab.source);
        }
        else if (anyTab && call._ !== 'phoneCallEmpty' && call._ !== 'phoneCallDiscarded') {
            MTProtoMessagePort.getInstance().invokeVoid('callNotification', {
                callerId: call.admin_id,
                callId: call.id,
                accountNumber: this.getAccountNumber()
            });
        }
        return call;
    }
    getCall(callId) {
        return this.calls.get(callId);
    }
    getCallInput(id) {
        return this.callInputs.get(id);
    }
    // Keep the server VoIP configuration warm like the official clients.
    getCallConfig({force = false} = {}) {
        const now = Date.now();
        if (!force && this.callConfig && now - this.callConfigUpdatedAt < CALL_CONFIG_REFRESH_MS) {
            return Promise.resolve(this.callConfig);
        }
        if (this.callConfigPromise) {
            return this.callConfigPromise;
        }
        this.callConfigPromise = this.apiManager.invokeApiSingle('phone.getCallConfig', {})
            .then((result) => {
                let data = result?.data;
                if (typeof data === 'string') {
                    try {
                        data = JSON.parse(data);
                    }
                    catch (error) {
                        this.log.warn('getCallConfig invalid JSON', error);
                        data = undefined;
                    }
                }
                this.callConfig = {raw: result, data};
                this.callConfigUpdatedAt = Date.now();
                this.rootScope.dispatchEvent('call_config_update', this.callConfig);
                return this.callConfig;
            })
            .finally(() => {
                this.callConfigPromise = undefined;
            });
        return this.callConfigPromise;
    }
    getCachedCallConfig() {
        return this.callConfig;
    }
    async getCallHistory(offsetId = 0, limit = 20) {
        const result = await this.apiManager.invokeApiSingle('messages.search', createCallHistoryRequest(offsetId, limit), { noErrorBox: true });
        this.appPeersManager.saveApiPeers(result);
        const projected = projectCallHistoryResult(result);
        for(const message of projected.messages) {
            message.peerId = getPeerId(message.peer_id);
        }
        return projected;
    }
    savePhonePhoneCall(phonePhoneCall) {
        this.appUsersManager.saveApiUsers(phonePhoneCall.users);
        return this.saveCall(phonePhoneCall.phone_call);
    }
    generateDh() {
        this.log('generateDh');
        return this.apiManager.invokeApi('messages.getDhConfig', {
            version: 0,
            random_length: 256
        }).then((dhConfig) => {
            return this.cryptoWorker.invokeCrypto('generate-dh', dhConfig);
        });
    }
    // private verifyProtocolCompatibility(protocol: PhoneCallProtocol) {
    //   const my = getCallProtocol();
    //   const myVersion = my.library_versions[0];
    //   return !protocol.library_versions.find((version) => {
    //     return compareVersion(myVersion, version) > 0;
    //   });
    // }
    async requestCall(userId, protocol, g_a_hash, video) {
        this.log('requestCall', userId, { video });
        const phonePhoneCall = await this.apiManager.invokeApi('phone.requestCall', {
            user_id: this.appUsersManager.getUserInput(userId),
            protocol: protocol,
            video: video,
            random_id: nextRandomUint(32),
            g_a_hash: g_a_hash
        });
        return this.savePhonePhoneCall(phonePhoneCall);
    }
    async receivedCall(callId) {
        const call = this.getCall(callId);
        if (!call || call.access_hash === undefined) {
            this.log.warn('receivedCall: unknown call', callId);
            return false;
        }
        return this.apiManager.invokeApiSingle('phone.receivedCall', {
            peer: this.getCallInput(callId)
        });
    }
    async setCallRating(callId, rating, comment = '', userInitiative = false) {
        const updates = await this.apiManager.invokeApi('phone.setCallRating', {
            user_initiative: userInitiative,
            peer: this.getCallInput(callId),
            rating,
            comment
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    async saveCallDebug(callId, debug) {
        const data = typeof debug === 'string' ? debug : JSON.stringify(debug);
        if (typeof data !== 'string' || data.length > MAX_CALL_DEBUG_LENGTH) {
            return false;
        }
        return this.apiManager.invokeApi('phone.saveCallDebug', {
            peer: this.getCallInput(callId),
            debug: {
                _: 'dataJSON',
                data
            }
        });
    }
    async saveCallLog(callId, file, fileName = 'call-log.txt.gz') {
        const inputFile = file?._ === 'inputFile' || file?._ === 'inputFileBig' ? file : await this.apiFileManager.upload({file, fileName});
        return this.apiManager.invokeApi('phone.saveCallLog', {
            peer: this.getCallInput(callId),
            file: inputFile
        });
    }
    async deletePhoneCallHistory(revoke = false) {
        const deleted = [];
        while (true) {
            const result = await this.apiManager.invokeApi('messages.deletePhoneCallHistory', {revoke});
            deleted.push(...(result.messages || []));
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updateDeleteMessages',
                messages: result.messages || [],
                pts: result.pts,
                pts_count: result.pts_count
            });
            if (!result.offset) {
                return deleted;
            }
        }
    }
    async discardCall(callId, duration, reason, video) {
        this.log('discardCall', callId, { duration, reason: reason === null || reason === void 0 ? void 0 : reason._, video });
        if (!this.getCall(callId)) {
            this.log.warn('discardCall: unknown call', callId);
            return;
        }
        const updates = await this.apiManager.invokeApi('phone.discardCall', {
            video,
            peer: this.getCallInput(callId),
            duration,
            reason,
            connection_id: '0'
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates.updates?.find((update) => update._ === 'updatePhoneCall' && update.phone_call.id === callId)?.phone_call;
    }
    // ===== TdE2E conference call MTProto methods =====
    //
    // Thin wrappers over the phone.* conference methods. They live here (vs. a
    // dedicated ConferenceCallsManager) because the wire is shared with the
    // 1-on-1 layer — the SAME `phone.discardCall` with `phoneCallDiscardReasonMigrateConferenceCall`
    // is the migration trigger, and conference state piggy-backs on existing
    // `updatePhoneCall` flows.
    // Create an EMPTY conference call (flags=0, no e2e fields). Returns Updates
    // containing the new `updateGroupCall`. Used as step 1 of the
    // create-then-join flow (matches tdesktop's `MakeConferenceCall` +
    // iOS's `_internal_createConferenceCall`).
    async createEmptyConferenceCall() {
        this.log('createEmptyConferenceCall');
        const updates = await this.apiManager.invokeApi('phone.createConferenceCall', {
            random_id: nextRandomUint(32)
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Single-call create+join variant (flags=join|public_key|block|params).
    // Used by tdesktop's `GroupCall::startConference` ONLY for migration from
    // an existing 1-on-1 / scheduled call. Server returns `CONF_WRITE_CHAIN_INVALID`
    // when called outside that context — use `createEmptyConferenceCall` +
    // `joinGroupCall` for fresh conferences instead.
    async createAndJoinConferenceCall(opts) {
        this.log('createAndJoinConferenceCall', { muted: opts.muted, videoStopped: opts.videoStopped });
        const updates = await this.apiManager.invokeApi('phone.createConferenceCall', {
            muted: opts.muted,
            video_stopped: opts.videoStopped,
            join: true,
            random_id: nextRandomUint(32),
            public_key: opts.publicKey,
            block: opts.block,
            params: opts.params
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Invite a user to a conference. Returns Updates which include the user-side
    // `updatePhoneCallRequested` for the invitee.
    async inviteConferenceCallParticipant(call, userId, video) {
        this.log('inviteConferenceCallParticipant', 'id' in call ? call.id : call._, userId, { video });
        const updates = await this.apiManager.invokeApi('phone.inviteConferenceCallParticipant', {
            video,
            call,
            user_id: this.appUsersManager.getUserInput(userId)
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Decline an invitation we received. msgId is the service message id that
    // carried the invite.
    async declineConferenceCallInvite(msgId) {
        this.log('declineConferenceCallInvite', msgId);
        const updates = await this.apiManager.invokeApi('phone.declineConferenceCallInvite', {
            msg_id: getServerMessageId(msgId)
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Remove participants from a conference. `block` is a server-format change-
    // state block (built by the caller via `E2eCall.buildChangeStateBlock`).
    async deleteConferenceCallParticipants(opts) {
        this.log('deleteConferenceCallParticipants', 'id' in opts.call ? opts.call.id : opts.call._, { ids: opts.ids, kick: opts.kick, onlyLeft: opts.onlyLeft });
        const updates = await this.apiManager.invokeApi('phone.deleteConferenceCallParticipants', {
            only_left: opts.onlyLeft,
            kick: opts.kick,
            call: opts.call,
            ids: opts.ids,
            block: opts.block
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Broadcast a serialized GroupBroadcast (emoji commit/reveal) to every
    // participant. The server echoes back via `updateGroupCallChainBlocks`.
    async sendConferenceCallBroadcast(call, block) {
        this.log('sendConferenceCallBroadcast', 'id' in call ? call.id : call._, { bytes: block === null || block === void 0 ? void 0 : block.length });
        const updates = await this.apiManager.invokeApi('phone.sendConferenceCallBroadcast', {
            call,
            block
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    // Fetch a window of historical blocks from the conference chain — used on
    // late join (after a reconnect) or when a block update is missed.
    async getGroupCallChainBlocks(call, subChainId, offset, limit) {
        this.log('getGroupCallChainBlocks', 'id' in call ? call.id : call._, { subChainId, offset, limit });
        const updates = await this.apiManager.invokeApi('phone.getGroupCallChainBlocks', {
            call,
            sub_chain_id: subChainId,
            offset,
            limit
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
    }
    acceptCall(id, protocol, g_b) {
        return this.apiManager.invokeApi('phone.acceptCall', {
            peer: this.getCallInput(id),
            protocol,
            g_b
        });
    }
    confirmCall(id, protocol, g_a, key_fingerprint) {
        return this.apiManager.invokeApi('phone.confirmCall', {
            peer: this.getCallInput(id),
            protocol,
            g_a,
            key_fingerprint
        });
    }
    sendSignalingData(id, data) {
        return this.apiManager.invokeApi('phone.sendSignalingData', {
            peer: this.getCallInput(id),
            data
        });
    }
}
