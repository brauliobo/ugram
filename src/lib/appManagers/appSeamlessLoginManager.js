import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
export default class AppSeamlessLoginManager extends AppManager {
    requestUrlAuth(url, peerId, mid, buttonId) {
        if (peerId &&
            mid &&
            (this.appMessagesManager.isEphemeralMessageId(mid) ||
                this.appMessagesManager.isEphemeralMessage(this.appMessagesManager.getMessageByPeer(peerId, mid)))) {
            return Promise.resolve({ _: 'urlAuthResultDefault' });
        }
        return this.apiManager.invokeApi('messages.requestUrlAuth', {
            button_id: buttonId,
            msg_id: mid ? getServerMessageId(mid) : undefined,
            peer: peerId ? this.appPeersManager.getInputPeerById(peerId) : undefined,
            url
        }).then((urlAuthResult) => {
            if (urlAuthResult._ === 'urlAuthResultRequest') {
                this.appUsersManager.saveApiUser(urlAuthResult.bot);
            }
            return urlAuthResult;
        });
    }
    acceptUrlAuth(url, peerId, mid, buttonId, writeAllowed, matchCode) {
        if (peerId &&
            mid &&
            (this.appMessagesManager.isEphemeralMessageId(mid) ||
                this.appMessagesManager.isEphemeralMessage(this.appMessagesManager.getMessageByPeer(peerId, mid)))) {
            return Promise.resolve({ _: 'urlAuthResultDefault' });
        }
        return this.apiManager.invokeApi('messages.acceptUrlAuth', {
            button_id: buttonId,
            msg_id: mid ? getServerMessageId(mid) : undefined,
            peer: peerId ? this.appPeersManager.getInputPeerById(peerId) : undefined,
            url,
            pFlags: {write_allowed: writeAllowed},
            match_code: matchCode
        }).then((urlAuthResult) => {
            return urlAuthResult;
        });
    }
    declineUrlAuth(url) {
        return this.apiManager.invokeApi('messages.declineUrlAuth', { url });
    }
    checkUrlAuthMatchCode(url, matchCode) {
        return this.apiManager.invokeApi('messages.checkUrlAuthMatchCode', {
            url,
            match_code: matchCode
        });
    }
    getWebAuthorizations() {
        return this.apiManager.invokeApi('account.getWebAuthorizations').then((webAuthorizations) => {
            this.appUsersManager.saveApiUsers(webAuthorizations.users);
            return webAuthorizations.authorizations;
        });
    }
    resetWebAuthorization(hash) {
        return this.apiManager.invokeApi('account.resetWebAuthorization', {
            hash
        });
    }
    resetWebAuthorizations() {
        return this.apiManager.invokeApi('account.resetWebAuthorizations');
    }
}
