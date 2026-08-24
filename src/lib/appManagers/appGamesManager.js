import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import makeError from '@helpers/makeError';
export default class AppGamesManager extends AppManager {
    saveGame(game, mediaContext) {
        if (!game || game._ !== 'game')
            return game;
        if (game.photo) {
            game.photo = this.appPhotosManager.savePhoto(game.photo, mediaContext) || game.photo;
        }
        if (game.document) {
            game.document = this.appDocsManager.saveDoc(game.document, mediaContext) || game.document;
        }
        return game;
    }
    setGameScore({ peerId, mid, userId, score, editMessage, force }) {
        if (isEphemeralMessageId(mid)) {
            return Promise.reject(makeError('MESSAGE_ID_INVALID'));
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.setGameScore',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                id: getServerMessageId(mid),
                user_id: this.appUsersManager.getUserInput(userId),
                score,
                edit_message: editMessage,
                force
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
                return true;
            }
        });
    }
    getGameHighScores(peerId, mid, userId) {
        if (isEphemeralMessageId(mid)) {
            return Promise.reject(makeError('MESSAGE_ID_INVALID'));
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getGameHighScores',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                id: getServerMessageId(mid),
                user_id: this.appUsersManager.getUserInput(userId)
            },
            processResult: (highScores) => {
                this.appPeersManager.saveApiPeers(highScores);
                return highScores;
            }
        });
    }
}
