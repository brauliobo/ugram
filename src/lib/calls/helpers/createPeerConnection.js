import { logger } from '@lib/logger';
export default function createPeerConnection(config, log) {
    if (!log) {
        log = logger('RTCPeerConnection');
    }
    log('constructor');
    // @ts-ignore
    const connection = new RTCPeerConnection(config);
    connection.addEventListener('track', (event) => {
        log('ontrack', event);
    });
    connection.addEventListener('signalingstatechange', () => {
        log('onsignalingstatechange', connection.signalingState);
    });
    connection.addEventListener('connectionstatechange', () => {
        var _a, _b, _c;
        // Also surface the DTLS transport state + ICE state: the common "ICE connected
        // but connectionState stuck at connecting" failure is a stalled DTLS handshake,
        // and this is the single signal that pins it in an exported log.
        const dtlsTransport = ((_a = connection.sctp) === null || _a === void 0 ? void 0 : _a.transport) ||
            ((_b = connection.getSenders().find((s) => s.transport)) === null || _b === void 0 ? void 0 : _b.transport) ||
            ((_c = connection.getReceivers().find((r) => r.transport)) === null || _c === void 0 ? void 0 : _c.transport);
        log('onconnectionstatechange', connection.connectionState, 'dtls:', dtlsTransport === null || dtlsTransport === void 0 ? void 0 : dtlsTransport.state, 'ice:', connection.iceConnectionState);
    });
    connection.addEventListener('negotiationneeded', () => {
        log('onnegotiationneeded', connection.signalingState);
    });
    connection.addEventListener('icecandidate', (event) => {
        log('onicecandidate', event);
    });
    connection.addEventListener('iceconnectionstatechange', () => {
        log('oniceconnectionstatechange', connection.iceConnectionState);
    });
    connection.addEventListener('icegatheringstatechange', () => {
        log('onicegatheringstatechange', connection.iceGatheringState);
    });
    connection.addEventListener('datachannel', () => {
        log('ondatachannel');
    });
    connection.log = log;
    return { connection };
}
