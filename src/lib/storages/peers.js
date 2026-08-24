import applyMixins from '@helpers/applyMixins';
import EventListenerBase from '@helpers/eventListenerBase';
import { AppManager } from '@appManagers/manager';
class PeersStorage {
    constructor() {
        this.neededPeers = new Map();
        this.singlePeerMap = new Map();
        this._constructor(false);
    }
    after() {
        this.rootScope.addEventListener('user_auth', () => {
            this.requestPeer(this.appPeersManager.peerId, 'self');
        });
    }
    requestPeer(peerId, key) {
        let set = this.neededPeers.get(peerId);
        if (set && set.has(key)) {
            return;
        }
        if (!set) {
            set = new Set();
            this.neededPeers.set(peerId, set);
        }
        set.add(key);
        this.dispatchEvent('peerNeeded', peerId);
    }
    releasePeer(peerId, key) {
        const set = this.neededPeers.get(peerId);
        if (!set) {
            return;
        }
        set.delete(key);
        if (!set.size) {
            this.neededPeers.delete(peerId);
            this.dispatchEvent('peerUnneeded', peerId);
        }
    }
    requestPeersForKey(peerIds, key) {
        if (Array.isArray(peerIds)) {
            peerIds = new Set(peerIds);
        }
        let set = this.singlePeerMap.get(key);
        if (set) {
            for (const peerId of set) {
                if (peerIds.has(peerId)) {
                    continue;
                }
                this.releasePeer(peerId, key);
                set.delete(peerId);
            }
            if (!set.size && !peerIds.size) {
                this.singlePeerMap.delete(key);
                return;
            }
        }
        if (peerIds.size) {
            if (!set) {
                set = new Set();
                this.singlePeerMap.set(key, set);
            }
            for (const peerId of peerIds) {
                if (set.has(peerId)) {
                    continue;
                }
                this.requestPeer(peerId, key);
                set.add(peerId);
            }
        }
    }
    isPeerNeeded(peerId) {
        return this.neededPeers.has(peerId);
    }
}
applyMixins(PeersStorage, [EventListenerBase, AppManager]);
export default PeersStorage;
