export function createE2eSourceMap({worker, isClosed, log}) {
  const ssrcUsers = new Map();
  let ssrcSyncPending = false;
  let ssrcSyncInFlight = false;

  function flushSsrcMap() {
    if(isClosed()) return;
    if(ssrcSyncInFlight) {
      ssrcSyncPending = true;
      return;
    }
    ssrcSyncInFlight = true;
    ssrcSyncPending = false;
    const entries = [];
    for(const [ssrc, userId] of ssrcUsers) {
      entries.push([ssrc, userId]);
    }
    void worker.setSsrcUsers(entries).catch((err) => {
      log.warn('syncSsrcMapToWorker failed', err);
    }).finally(() => {
      ssrcSyncInFlight = false;
      if(ssrcSyncPending && !isClosed()) {
        flushSsrcMap();
      }
    });
  }

  return {
    mapPeerSource(peerId, ssrc) {
      const userId = Number(peerId);
      if(!userId || userId <= 0 || !ssrc) {
        return;
      }
      const normalized = ssrc >>> 0;
      const nextUser = BigInt(userId);
      if(ssrcUsers.get(normalized) === nextUser) {
        return;
      }
      ssrcUsers.set(normalized, nextUser);
      flushSsrcMap();
    },
    unmapPeerSource(ssrc) {
      if(!ssrc) {
        return;
      }
      if(ssrcUsers.delete(ssrc >>> 0)) {
        flushSsrcMap();
      }
    },
    getUserForSsrc(normalizedSsrc) {
      return ssrcUsers.get(normalizedSsrc);
    }
  };
}
