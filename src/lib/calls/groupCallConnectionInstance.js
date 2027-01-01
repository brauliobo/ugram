import forEachReverse from '@helpers/array/forEachReverse';
import throttle from '@helpers/schedulers/throttle';
import CallConnectionInstanceBase from '@lib/calls/callConnectionInstanceBase';
import filterServerCodecs from '@lib/calls/helpers/filterServerCodecs';
import fixLocalOffer from '@lib/calls/helpers/fixLocalOffer';
import processMediaSection from '@lib/calls/helpers/processMediaSection';
import senderKind from '@lib/calls/helpers/senderKind';
import { E2E_MAIN_CHANNEL_ID, E2E_SCREENCAST_CHANNEL_ID } from '@lib/calls/constants';
import { ConferenceEntry } from '@lib/calls/localConferenceDescription';
import backend from '@backend';
export default class GroupCallConnectionInstance extends CallConnectionInstanceBase {
    constructor(options) {
        super(options);
        this.negotiateThrottled = throttle(this.negotiate.bind(this), 0, false);
    }
    createPeerConnection() {
        return this.connection || super.createPeerConnection({
            iceServers: [],
            iceTransportPolicy: 'all',
            bundlePolicy: 'max-bundle',
            rtcpMuxPolicy: 'require',
            iceCandidatePoolSize: 0
            // sdpSemantics: "unified-plan",
            // extmapAllowMixed: true,
        });
    }
    createDataChannel() {
        if (this.dataChannel) {
            return this.dataChannel;
        }
        const dataChannel = super.createDataChannel();
        dataChannel.addEventListener('open', () => {
            this.maybeUpdateRemoteVideoConstraints();
        });
        dataChannel.addEventListener('close', () => {
            if (this.updateConstraintsInterval) {
                clearInterval(this.updateConstraintsInterval);
                this.updateConstraintsInterval = undefined;
            }
        });
        return dataChannel;
    }
    createDescription() {
        if (this.description) {
            return this.description;
        }
        const description = super.createDescription();
        /* const perType = 0;
        const types = ['audio' as const, 'video' as const];
        const count = types.length * perType;
        const init: RTCRtpTransceiverInit = {direction: 'recvonly'};
        types.forEach((type) => {
          for(let i = 0; i < perType; ++i) {
            description.createEntry(type).createTransceiver(connection, init);
          }
        }); */
        return description;
    }
    appendStreamToConference(onSenderCreated) {
        super.appendStreamToConference(onSenderCreated); /* .then(() => {
          currentGroupCall.connections.main.negotiating = false;
          this.startNegotiation({
            type: type,
            isMuted: muted,
            rejoin
          });
        }); */
    }
    async invokeJoinGroupCall(localSdp, mainChannels, options) {
        const { groupCall, description } = this;
        const groupCallId = groupCall.id;
        // DTLS role (client = passive, SFU = active) is the same for legacy and
        // conference calls — see processMediaSection comment.
        const processedChannels = mainChannels.map((section) => {
            const processed = processMediaSection(localSdp, section);
            this.sources[processed.entry.type] = processed.entry;
            return processed;
        });
        const audioChannel = processedChannels.find((channel) => channel.media.mediaType === 'audio');
        const videoChannel = processedChannels.find((channel) => channel.media.mediaType === 'video');
        const { source } = audioChannel || {};
        const useChannel = videoChannel || audioChannel;
        const channels = {
            audio: audioChannel,
            video: videoChannel
        };
        description.entries.forEach((entry) => {
            if (entry.direction === 'sendonly') {
                const channel = channels[entry.type];
                if (!channel)
                    return;
                description.setEntrySource(entry, channel.sourceGroups || channel.source);
                description.setEntryPeerId(entry, backend.session.peekMyId());
            }
        });
        // overwrite ssrc with audio in video transport params
        const transport = Object.assign({}, useChannel.params);
        if (source !== undefined) {
            transport.ssrc = source;
        }
        else {
            delete transport.ssrc;
        }
        const joined = await backend.calls.joinGroup({
            callId: groupCallId,
            ref: options.type === 'main' ? options.e2eCallInput : undefined,
            channel: options.type === 'presentation' ? 'presentation' : 'main',
            transport,
            muted: options.isMuted,
            video: options.joinVideo,
            joinAsPeerId: options.joinAsPeerId,
            e2ePublicKey: options.e2ePublicKey,
            e2eBlock: options.e2eBlock,
            getE2eBlock: options.type === 'main' ? options.e2eRebuildBlock : undefined
        });
        if (joined.callId !== undefined && joined.callId !== this.groupCall.id) {
            this.groupCall.id = joined.callId;
            if (!this.groupCall.groupCall && joined.call) {
                this.groupCall.groupCall = joined.call;
            }
        }
        const data = joined.transport;
        data.audio = data.audio || groupCall.connections.main.description.audio;
        description.setData(data);
        filterServerCodecs(mainChannels, data);
        return data;
    }
    async negotiateInternal() {
        const { connection, description } = this;
        const isNewConnection = connection.iceConnectionState === 'new' && !description.getEntryByMid('0').source;
        const log = this.log.bindPrefix('startNegotiation');
        log('start');
        const originalOffer = await connection.createOffer({ iceRestart: false });
        if (connection.signalingState === 'closed') {
            return;
        }
        if (isNewConnection && this.dataChannel) {
            const dataChannelEntry = description.createEntry('application');
            dataChannelEntry.setDirection('sendrecv');
        }
        const { sdp: localSdp, offer } = fixLocalOffer({
            offer: originalOffer,
            data: description
        });
        log('[sdp] setLocalDescription', offer.sdp);
        await connection.setLocalDescription(offer);
        if (connection.signalingState === 'closed') {
            return;
        }
        const mainChannels = localSdp.media.filter((media) => {
            return media.mediaType !== 'application' && media.isSending;
        });
        if (isNewConnection) {
            try {
                await this.invokeJoinGroupCall(localSdp, mainChannels, this.options);
            }
            catch (e) {
                this.log.error('[tdweb] joinGroupCall error', e);
            }
        }
        if (connection.signalingState === 'closed') {
            return;
        }
        /* if(!data) {
          log('abort 0');
          this.closeConnectionAndStream(connection, streamManager);
          return;
        } */
        /* if(connection.iceConnectionState !== 'new') {
          log(`abort 1 connectionState=${connection.iceConnectionState}`);
          this.closeConnectionAndStream(connection, streamManager);
          return;
        } */
        /* if(this.currentGroupCall !== currentGroupCall || connectionHandler.connection !== connection) {
          log('abort', this.currentGroupCall, currentGroupCall);
          this.closeConnectionAndStream(connection, streamManager);
          return;
        } */
        const isAnswer = true;
        // const _bundleMids = bundleMids.slice();
        const entriesToDelete = [];
        const bundle = localSdp.bundle;
        forEachReverse(bundle, (mid, idx, arr) => {
            const entry = description.getEntryByMid(mid);
            // Entry may be undefined for mids we addTransceiver'd outside of
            // the LocalConferenceDescription (e.g. the conference-path's
            // pre-added recvonly transceivers for receive-side e2e transform
            // attachment). Leave such mids in the bundle as-is; Chrome's
            // generated SDP for them is already valid.
            if (entry && entry.shouldBeSkipped(isAnswer)) {
                arr.splice(idx, 1);
                entriesToDelete.push(entry);
            }
        });
        /* forEachReverse(description.entries, (entry, idx, arr) => {
          const mediaSection = _parsedSdp.media.find((section) => section.oa.get('mid').oa === entry.mid);
          const deleted = !mediaSection;
          // const deleted = !_bundleMids.includes(entry.mid); // ! can't use it because certain mid can be missed in bundle
          if(deleted) {
            arr.splice(idx, 1);
          }
        }); */
        const entries = localSdp.media.map((section) => {
            const mid = section.mid;
            let entry = description.getEntryByMid(mid);
            if (!entry) {
                entry = new ConferenceEntry(mid, section.mediaType);
                entry.setDirection('inactive');
            }
            return entry;
        });
        const answerDescription = {
            type: 'answer',
            sdp: description.generateSdp({
                bundle,
                entries,
                isAnswer
            })
        };
        entriesToDelete.forEach((entry) => {
            description.deleteEntry(entry);
        });
        log(`[sdp] setRemoteDescription signaling=${connection.signalingState} ice=${connection.iceConnectionState} gathering=${connection.iceGatheringState} connection=${connection.connectionState}`, answerDescription.sdp);
        await connection.setRemoteDescription(answerDescription);
        log('end');
    }
    negotiate() {
        let promise = this.negotiating;
        if (promise) {
            return promise;
        }
        promise = super.negotiate();
        // NB: don't try to attach e2e transforms here. Chrome rejects
        // `RTCRtpScriptTransform` assignments after the codec has produced its
        // first frame ("Too late to create encoded streams" in the parallel
        // createEncodedStreams API). Senders get their transforms pre-negotiate
        // in groupCallsController.joinConferenceCommon; receivers get them in
        // the `track` event handler, also before the first frame.
        if (this.updateConstraints) {
            promise.then(() => {
                this.maybeUpdateRemoteVideoConstraints();
                this.updateConstraints = false;
            });
        }
        if (this.options.type === 'presentation') {
            promise.then(() => {
                this.connection.getTransceivers().find((transceiver) => {
                    var _a, _b;
                    if (((_b = (_a = transceiver.sender) === null || _a === void 0 ? void 0 : _a.track) === null || _b === void 0 ? void 0 : _b.kind) === 'video') {
                        transceiver.sender.setParameters(Object.assign(Object.assign({}, transceiver.sender.getParameters()), { degradationPreference: 'maintain-resolution' }));
                    }
                });
            });
        }
        return promise;
    }
    maybeUpdateRemoteVideoConstraints() {
        if (this.dataChannel.readyState !== 'open') {
            return;
        }
        this.log('maybeUpdateRemoteVideoConstraints');
        const obj = {
            colibriClass: 'ReceiverVideoConstraints',
            constraints: {},
            defaultConstraints: { maxHeight: 0 },
            onStageEndpoints: []
        };
        for (const entry of this.description.entries) {
            if (entry.direction !== 'recvonly' || entry.type !== 'video') {
                continue;
            }
            const { endpoint } = entry;
            obj.onStageEndpoints.push(endpoint);
            obj.constraints[endpoint] = {
                minHeight: 180,
                maxHeight: 720
            };
        }
        this.sendDataChannelData(obj);
        if (!obj.onStageEndpoints.length) {
            if (this.updateConstraintsInterval) {
                clearInterval(this.updateConstraintsInterval);
                this.updateConstraintsInterval = undefined;
            }
        }
        else if (!this.updateConstraintsInterval) {
            this.updateConstraintsInterval = window.setInterval(this.maybeUpdateRemoteVideoConstraints.bind(this), 5000);
        }
    }
    addInputVideoStream(stream) {
        // const {sources} = this;
        // if(sources?.video) {
        // const source = this.sources.video.source;
        // stream.source = '' + source;
        this.groupCall.saveInputVideoStream(stream, this.type);
        // }
        this.streamManager.addStream(stream, 'input');
        // Attach the e2e send transform to any sender created here, in the
        // createTransceiver→replaceTrack gap (the only window Chrome accepts it).
        // The MAIN connection's senders are already wired at join
        // (joinConferenceCommon's onSenderCreated hook), so for that connection the
        // video transceiver already exists and this hook does not re-fire. It DOES
        // fire for the PRESENTATION (screen-share) connection, which is created
        // later with no such wiring — without it, screen-share video would go out
        // UNENCRYPTED and the SFU/peer couldn't decrypt it. attachE2eSendTransform
        // no-ops for legacy (non-e2e) calls and for already-transformed senders.
        this.appendStreamToConference((sender) => {
            const kind = senderKind(this.connection, sender);
            // Screencast video uses its own e2e channel so its per-(sender, channel)
            // replay window doesn't contend with the main camera/audio. tde2e keys
            // replay by channel_id; the id value itself isn't validated by the peer
            // (the mismatch check is disabled), only its distinctness matters.
            const channelId = this.type === 'presentation' && kind === 'video' ?
                E2E_SCREENCAST_CHANNEL_ID :
                E2E_MAIN_CHANNEL_ID;
            this.groupCall.attachE2eSendTransform(sender, kind, channelId);
        }); // replace sender track
    }
}
