import {randomBytes} from '@helpers/random';
import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import makeError from '@helpers/makeError';
export default class AppGamesManager extends AppManager {
    async getEmojiGameInfo() {
        const info = await this.apiManager.invokeApiSingle('messages.getEmojiGameInfo', {});
        if(info._ === 'messages.emojiGameUnavailable') return;
        const config = await this.apiManager.getAppConfig();
        return {
            round: info.game_hash,
            previous: info.prev_stake,
            streak: info.current_streak,
            playsLeft: info.plays_left,
            returns: info.params.slice(0, 7).map(value => value / 1000),
            minimum: config.ton_stakedice_stake_amount_min ?? 100000000,
            maximum: config.ton_stakedice_stake_amount_max ?? 50000000000,
            presets: config.ton_stakedice_stake_suggested_amounts ?? [1e8, 1e9, 2e9, 5e9, 1e10, 2e10]
        };
    }
    rollDice({round, amount, options}) {
        const inputMedia = amount ? {
            _: 'inputMediaStakeDice',
            game_hash: round,
            ton_amount: amount,
            client_seed: randomBytes(32)
        } : {_: 'inputMediaDice', emoticon: '🎲'};
        return this.appMessagesManager.sendOther({...options, inputMedia});
    }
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
