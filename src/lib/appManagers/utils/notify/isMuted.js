import tsNow from '@helpers/tsNow';

export default function isMuted(peerNotifySettings) {
  return peerNotifySettings?._ === 'peerNotifySettings' &&
    (peerNotifySettings.silent || (peerNotifySettings.mute_until !== undefined && (peerNotifySettings.mute_until * 1000) > tsNow()));
}
