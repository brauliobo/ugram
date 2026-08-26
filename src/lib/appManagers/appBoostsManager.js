import { AppManager } from '@appManagers/manager';
export default class AppBoostsManager extends AppManager {
    saveBoost(peerId, boost) {
        if (boost.giveaway_msg_id) {
            boost.giveaway_msg_id = this.appMessagesIdsManager.generateMessageId(boost.giveaway_msg_id, this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined);
        }
        return boost;
    }
    saveBoosts(peerId, boosts) {
        if (!boosts || boosts.saved)
            return boosts;
        boosts.saved = true;
        boosts.forEach((boost, idx, arr) => {
            arr[idx] = this.saveBoost(peerId, boost);
        });
        return boosts;
    }
    getBoostsList({ peerId, limit, offset, gifts }) {
        return this.apiManager.invokeApi('premium.getBoostsList', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            limit,
            offset,
            gifts
        }).then((boostsList) => {
            this.appPeersManager.saveApiPeers(boostsList);
            boostsList.boosts = this.saveBoosts(peerId, boostsList.boosts);
            return boostsList;
        });
    }
    getMyBoosts() {
        return this.apiManager.invokeApiSingleProcess({
            method: 'premium.getMyBoosts',
            processResult: (myBoosts) => {
                this.appPeersManager.saveApiPeers(myBoosts);
                return myBoosts;
            }
        });
    }
    getUserBoosts(peerId, userId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'premium.getUserBoosts',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                user_id: this.appUsersManager.getUserInput(userId)
            },
            processResult: (boostsList) => {
                this.appPeersManager.saveApiPeers(boostsList);
                boostsList.boosts = this.saveBoosts(peerId, boostsList.boosts);
                return boostsList;
            }
        });
    }
    getBoostsStatus(peerId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'premium.getBoostsStatus',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId)
            }
        });
    }
    // public canApplyBoost(peerId: PeerId) {
    //   return this.apiManager.invokeApiSingleProcess({
    //     method: 'stories.canApplyBoost',
    //     params: {
    //       peer: this.appPeersManager.getInputPeerById(peerId)
    //     },
    //     processResult: (storiesCanApplyBoostResult) => {
    //       this.appPeersManager.saveApiPeers(storiesCanApplyBoostResult as StoriesCanApplyBoostResult.storiesCanApplyBoostReplace);
    //       return storiesCanApplyBoostResult;
    //     },
    //     options: {
    //       floodMaxTimeout: 0
    //     }
    //   });
    // }
    applyBoost(peerId, slots) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'premium.applyBoost',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                slots
            }
        });
    }
}
