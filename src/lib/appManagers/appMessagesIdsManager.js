import { MESSAGE_ID_OFFSET } from '@appManagers/constants';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import isLegacyMessageId from '@appManagers/utils/messageId/isLegacyMessageId';
export class AppMessagesIdsManager {
    // private channelLocals: {[channelId: ChatId]: number} = {};
    // private channelsByLocals: {[local: number]: ChatId} = {};
    // private channelCurLocal = 0;
    generateTempMessageId(messageId, channelId) {
        return +(this.generateMessageId(messageId, channelId) + 0.0001).toFixed(4);
    }
    generateMessageId(messageId, channelId) {
        if (isEphemeralMessageId(messageId) ||
            !channelId ||
            !Number.isInteger(messageId) ||
            messageId <= 0) {
            return messageId;
        }
        messageId = getServerMessageId(messageId);
        // let localStart = this.channelLocals[channelId];
        const localStart = MESSAGE_ID_OFFSET;
        // if(!localStart) {
        //   localStart = ++this.channelCurLocal * MESSAGE_ID_OFFSET;
        //   this.channelsByLocals[localStart] = channelId;
        //   this.channelLocals[channelId] = localStart;
        // }
        return localStart + messageId;
    }
    incrementMessageId(messageId, increment) {
        return this.generateMessageId(getServerMessageId(messageId) + increment, isLegacyMessageId(messageId) ? 0 : 1);
    }
    getMessageIdInfo(mid, channelId) {
        const messageId = getServerMessageId(mid);
        return { messageId, channelId: mid === messageId ? undefined : channelId };
        // if(mid === messageId) {
        //   return {messageId, channelId: undefined as number};
        // }
        // const channelId = this.channelsByLocals[mid - messageId];
        // return {messageId, channelId};
    }
    splitMessageIdsByChannels(mids, _channelId) {
        const out = [];
        let prevItem;
        for (let i = 0, length = mids.length; i < length; ++i) {
            const mid = mids[i];
            const { messageId, channelId } = this.getMessageIdInfo(mid, _channelId);
            if (!prevItem || prevItem[0] !== channelId) {
                prevItem = [channelId, { mids: [], messageIds: [] }];
                out.push(prevItem);
            }
            prevItem[1].mids.push(mid);
            prevItem[1].messageIds.push(messageId);
        }
        return out;
    }
}
