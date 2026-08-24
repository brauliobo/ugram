/*
 * Originally from:
 * https://github.com/evgeny-nadymov/telegram-react
 * Copyright (C) 2018 Evgeny Nadymov
 * https://github.com/evgeny-nadymov/telegram-react/blob/master/LICENSE
 */
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import safeAssign from '@helpers/object/safeAssign';
import { fixMediaLineType, SDPBuilder, WEBRTC_MEDIA_PORT } from '@lib/calls/sdpBuilder';
export class ConferenceEntry {
    constructor(mid, type) {
        this.mid = mid;
        this.type = type;
        this.port = WEBRTC_MEDIA_PORT;
    }
    setDirection(direction) {
        if (!this.originalDirection) {
            this.originalDirection = direction;
        }
        return this.direction = direction;
    }
    setPort(port) {
        return this.port = port;
    }
    setEndpoint(endpoint) {
        return this.endpoint = endpoint;
    }
    setPeerId(peerId) {
        return this.peerId = peerId;
    }
    createTransceiver(connection, init) {
        if (init === null || init === void 0 ? void 0 : init.direction) {
            this.setDirection(init.direction);
        }
        return this.transceiver = connection.addTransceiver(fixMediaLineType(this.type), init);
    }
    setSource(source) {
        let sourceGroups;
        if (Array.isArray(source)) {
            if (!source[0])
                return;
            sourceGroups = source;
            source = sourceGroups[0].sources[0];
        }
        this.sourceGroups = sourceGroups;
        return this.source = source;
    }
    shouldBeSkipped(isAnswer) {
        return isAnswer && this.direction === 'inactive';
    }
}
export function generateSsrc(type, source, endpoint) {
    let sourceGroups;
    if (Array.isArray(source)) {
        if (!source[0])
            return;
        sourceGroups = source;
        source = sourceGroups[0].sources[0];
    }
    return {
        endpoint,
        type,
        source,
        sourceGroups
    };
}
export default class LocalConferenceDescription {
    constructor(connection) {
        this.connection = connection;
        this.sessionId = '' + Date.now();
        // this.ssrcs = [];
        this.maxSeenId = -1;
        this.entries = [];
        this.entriesByMid = new Map();
        this.entriesBySource = new Map();
        this.entriesByPeerId = new Map();
    }
    setData(data) {
        return safeAssign(this, data);
    }
    createEntry(type) {
        const mid = '' + ++this.maxSeenId;
        const entry = new ConferenceEntry(mid, type);
        this.entries.push(entry);
        this.entriesByMid.set(mid, entry);
        return entry;
    }
    deleteEntry(entry) {
        indexOfAndSplice(this.entries, entry);
        this.entriesByMid.delete(entry.mid);
        this.entriesBySource.delete(entry.source);
        const set = this.entriesByPeerId.get(entry.peerId);
        if (set) {
            set.delete(entry);
            if (!set.size) {
                this.entriesByPeerId.delete(entry.peerId);
            }
        }
    }
    setEntrySource(entry, source) {
        entry.setSource(source);
        this.entriesBySource.set(entry.source, entry);
    }
    setEntryPeerId(entry, peerId) {
        entry.setPeerId(peerId);
        let set = this.entriesByPeerId.get(peerId);
        if (!set) {
            this.entriesByPeerId.set(peerId, set = new Set());
        }
        set.add(entry);
    }
    findEntry(verify) {
        return this.entries.find(verify);
    }
    findFreeSendRecvEntry(type, isSending) {
        let entry = this.entries.find((entry) => {
            return entry.direction === 'sendrecv' && entry.type === type && !(isSending ? entry.sendEntry : entry.recvEntry);
        });
        if (!entry) {
            entry = this.createEntry(type);
            entry.setDirection('sendrecv');
        }
        return entry;
    }
    getEntryByMid(mid) {
        return this.entriesByMid.get(mid);
    }
    getEntryBySource(source) {
        return this.entriesBySource.get(source);
    }
    getEntriesByPeerId(peerId) {
        return this.entriesByPeerId.get(peerId);
    }
    generateSdp(options) {
        return SDPBuilder.fromConference(Object.assign({ conference: this }, options));
    }
}
