/**
 * Converts between neutral 1:1 WebRTC signals and Telegram's tgcalls JSON wire format.
 * Only this backend codec knows `@type` names and tgcalls field aliases.
 */

export function encodeSignal(signal) {
  if(!signal || typeof signal !== 'object') {
    throw new Error('encodeSignal: missing signal');
  }
  switch(signal.kind) {
    case 'transport':
      return {
        '@type': 'InitialSetup',
        ufrag: signal.ufrag,
        pwd: signal.pwd,
        renomination: Boolean(signal.renomination),
        fingerprints: signal.fingerprints
      };
    case 'channels':
      return {
        '@type': 'NegotiateChannels',
        exchangeId: signal.exchangeId,
        contents: signal.contents
      };
    case 'candidates':
      return {
        '@type': 'Candidates',
        exchangeId: signal.exchangeId,
        ...(signal.ufrag !== undefined ? {ufrag: signal.ufrag} : {}),
        candidates: (signal.candidates || []).map((candidate) => ({
          sdpString: candidate.sdp,
          ...(candidate.mid !== undefined ? {sdpMid: candidate.mid} : {}),
          ...(candidate.lineIndex !== undefined ? {sdpMLineIndex: candidate.lineIndex} : {}),
          ...(candidate.ufrag !== undefined ? {usernameFragment: candidate.ufrag} : {})
        }))
      };
    case 'mediaState':
      return {
        '@type': 'MediaState',
        videoRotation: signal.rotation || 0,
        muted: Boolean(signal.muted),
        lowBattery: Boolean(signal.batteryLow),
        videoState: signal.video === 'active' ? 'active' : 'inactive',
        screencastState: signal.screen === 'active' ? 'active' : 'inactive'
      };
    default:
      throw new Error(`encodeSignal: unknown signal kind "${signal.kind}"`);
  }
}

export function decodeSignal(wire) {
  if(!wire || typeof wire !== 'object') {
    return undefined;
  }
  switch(wire['@type']) {
    case 'InitialSetup':
      return {
        kind: 'transport',
        ufrag: wire.ufrag,
        pwd: wire.pwd,
        renomination: Boolean(wire.renomination),
        fingerprints: wire.fingerprints
      };
    case 'NegotiateChannels':
      return {
        kind: 'channels',
        exchangeId: wire.exchangeId,
        contents: wire.contents
      };
    case 'Candidates':
      return {
        kind: 'candidates',
        exchangeId: wire.exchangeId,
        ufrag: wire.ufrag,
        candidates: (wire.candidates || []).map((candidate) => ({
          sdp: candidate.sdpString,
          mid: candidate.sdpMid,
          lineIndex: candidate.sdpMLineIndex,
          ufrag: candidate.usernameFragment
        }))
      };
    case 'MediaState':
      return {
        kind: 'mediaState',
        direction: 'output',
        muted: Boolean(wire.muted),
        batteryLow: Boolean(wire.lowBattery),
        video: wire.videoState === 'active' ? 'active' : 'inactive',
        screen: wire.screencastState === 'active' ? 'active' : 'inactive',
        rotation: wire.videoRotation || 0
      };
    default:
      return undefined;
  }
}
