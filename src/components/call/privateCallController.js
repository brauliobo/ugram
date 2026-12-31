import CALL_STATE from '@lib/calls/callState';
import toHHMMSS from '@helpers/string/toHHMMSS';

function callStatusKey(instance) {
  switch(instance.connectionState) {
    case CALL_STATE.PENDING:
      return instance.isOutgoing ? 'Call.StatusRinging' : 'Call.StatusCalling';
    case CALL_STATE.REQUESTING:
      return 'Call.StatusRequesting';
    case CALL_STATE.EXCHANGING_KEYS:
      return 'VoipExchangingKeys';
    case CALL_STATE.CLOSED:
      return instance.connectedAt !== undefined ? 'Call.StatusEnded' : 'Call.StatusFailed';
    default:
      return 'Call.StatusConnecting';
  }
}

export function createPrivateCallSnapshot(instance) {
  const outputState = instance.getMediaState('output');

  return {
    closed: instance.connectionState === CALL_STATE.CLOSED,
    connected: instance.connectionState === CALL_STATE.CONNECTED,
    connectionState: instance.connectionState,
    duration: instance.connectionState === CALL_STATE.CONNECTED ? toHHMMSS(instance.duration, true) : '',
    fingerprint: [],
    incoming: !instance.isOutgoing && instance.connectionState === CALL_STATE.PENDING,
    muted: instance.isMuted,
    outputMuted: !!outputState?.muted,
    screenSharing: instance.isSharingScreen,
    statusKey: callStatusKey(instance),
    videoSharing: instance.isSharingVideo,
    videos: {input: undefined, output: undefined}
  };
}

export function createPrivateCallController(options) {
  const {instance, onChange} = options;
  let disposed = false;
  let durationTimer;
  const snapshot = createPrivateCallSnapshot(instance);

  function emit() {
    if(!disposed) onChange({...snapshot, videos: {...snapshot.videos}});
  }

  function sync() {
    if(disposed) return;
    const next = createPrivateCallSnapshot(instance);
    Object.assign(snapshot, next, {fingerprint: snapshot.fingerprint});
    for(const type of ['input', 'output']) {
      const mediaState = instance.getMediaState(type);
      const video = instance.getVideoElement(type);
      snapshot.videos[type] = video && mediaState && (
        mediaState.videoState === 'active' || mediaState.screencastState === 'active'
      ) ? video : undefined;
    }
    emit();
  }

  function updateDuration() {
    if(snapshot.connected) {
      snapshot.duration = toHHMMSS(instance.duration, true);
      emit();
    }
  }

  async function loadFingerprint() {
    const emojis = await instance.getEmojisFingerprint();
    if(disposed) return;
    snapshot.fingerprint = emojis;
    emit();
  }

  function start() {
    instance.addEventListener('state', sync);
    instance.addEventListener('mediaState', sync);
    instance.addEventListener('verified', loadFingerprint);
    durationTimer = window.setInterval(updateDuration, 1000);
    sync();
    if(instance.joined) void loadFingerprint();
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    instance.removeEventListener('state', sync);
    instance.removeEventListener('mediaState', sync);
    instance.removeEventListener('verified', loadFingerprint);
    clearInterval(durationTimer);
  }

  return {
    accept: () => instance.acceptCall(),
    dispose,
    end: () => instance.hangUp(),
    getSnapshot: () => snapshot,
    start,
    toggleMute: () => instance.toggleMuted(),
    toggleScreen: () => instance.toggleScreenSharing(),
    toggleVideo: () => instance.toggleVideoSharing()
  };
}
