import PeerTitle from '@components/peerTitle';

export default async function wrapPeerTitle(options) {
  const peerTitle = new PeerTitle();
  await peerTitle.update(options);
  return peerTitle.element;
}
