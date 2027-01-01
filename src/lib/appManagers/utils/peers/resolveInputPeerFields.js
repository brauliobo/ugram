export default function resolveInputPeerFields(appPeersManager, target, fields = [['peerId', 'peer']]) {
  const next = {...target};
  for(const [sourceKey, targetKey, isArray] of fields) {
    if(next[sourceKey] !== undefined) {
      next[targetKey] = isArray ?
        next[sourceKey].map((peerId) => appPeersManager.getInputPeerById(peerId)) :
        appPeersManager.getInputPeerById(next[sourceKey]);
    }
    delete next[sourceKey];
  }
  return next;
}
