var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { formatDate } from '@helpers/date';
import { makeDateFromTimestamp } from '@helpers/date/makeDateFromTimestamp';
import formatDuration from '@helpers/formatDuration';
import prepareTextWithEntitiesForCopying from '@helpers/prepareTextWithEntitiesForCopying';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import { isBannedParticipant } from '@appManagers/utils/chats/isBannedParticipant';
import removeChatBannedRightsFromParticipant from '@appManagers/utils/chats/removeChatBannedRightsFromParticipant';
import I18n from '@lib/langPack';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { resolveAdminRightFlagI18n } from '@components/sidebarRight/tabs/adminRecentActions/adminRightsI18nResolver';
import { participantRightsMap } from '@components/sidebarRight/tabs/adminRecentActions/participantRightsMap';
import { diffFlags } from '@components/sidebarRight/tabs/adminRecentActions/utils';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
export function getDateTextForCopy(timestamp) {
    const date = makeDateFromTimestamp(timestamp);
    const dateElement = formatDate(date, { withTime: true });
    return dateElement.textContent || '';
}
export function formatDurationAsText(seconds) {
    return wrapFormattedDuration(formatDuration(seconds), true);
}
export function extractBanChanges(action, channelId, apiManagerProxy) {
    var _a, _b, _c, _d;
    const isBanned = isBannedParticipant(action.new_participant);
    const prevBannedParticipant = ((_a = action.prev_participant) === null || _a === void 0 ? void 0 : _a._) === 'channelParticipantBanned' ? action.prev_participant : undefined;
    const newBannedParticipant = ((_b = action.new_participant) === null || _b === void 0 ? void 0 : _b._) === 'channelParticipantBanned' ? action.new_participant : undefined;
    const channel = apiManagerProxy.getChat(channelId);
    const removeDefaultRights = (rights) => (channel === null || channel === void 0 ? void 0 : channel._) === 'channel' && rights ?
        removeChatBannedRightsFromParticipant(channel, rights) :
        rights;
    const participantPeerId = getParticipantPeerId(action.prev_participant || action.new_participant);
    const participantUser = apiManagerProxy.getUser(participantPeerId.toUserId());
    const username = (participantUser === null || participantUser === void 0 ? void 0 : participantUser.username) || '';
    const diff = diffFlags((_c = removeDefaultRights(prevBannedParticipant === null || prevBannedParticipant === void 0 ? void 0 : prevBannedParticipant.banned_rights)) === null || _c === void 0 ? void 0 : _c.pFlags, (_d = removeDefaultRights(newBannedParticipant === null || newBannedParticipant === void 0 ? void 0 : newBannedParticipant.banned_rights)) === null || _d === void 0 ? void 0 : _d.pFlags);
    // yes, they need to be inversed here
    const removed = diff.new.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    const added = diff.old.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    return { isBanned, participantPeerId, participantUser, username, added, removed };
}
export function extractAdminChanges(action, apiManagerProxy, isBroadcast) {
    const prevParticipantRights = 'admin_rights' in action.prev_participant ? action.prev_participant.admin_rights : null;
    const newParticipantRights = 'admin_rights' in action.new_participant ? action.new_participant.admin_rights : null;
    const diff = diffFlags(prevParticipantRights === null || prevParticipantRights === void 0 ? void 0 : prevParticipantRights.pFlags, newParticipantRights === null || newParticipantRights === void 0 ? void 0 : newParticipantRights.pFlags);
    const participantPeerId = getParticipantPeerId(action.prev_participant || action.new_participant);
    const participantUser = apiManagerProxy.getUser(participantPeerId.toUserId());
    const username = (participantUser === null || participantUser === void 0 ? void 0 : participantUser.username) || '';
    const added = diff.new.map(key => I18n.format(resolveAdminRightFlagI18n(key, { isBroadcast }), true));
    const removed = diff.old.map(key => I18n.format(resolveAdminRightFlagI18n(key, { isBroadcast }), true));
    return { participantPeerId, participantUser, username, added, removed };
}
export function extractDefaultRightsChanges(action) {
    var _a, _b;
    const diff = diffFlags((_a = action.prev_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags, (_b = action.new_banned_rights) === null || _b === void 0 ? void 0 : _b.pFlags);
    const added = diff.old.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    const removed = diff.new.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    return { added, removed };
}
export function getMessageTextForCopy(message) {
    if (message._ !== 'message') {
        return { text: '', html: '' };
    }
    return prepareTextWithEntitiesForCopying({
        text: message.message,
        entities: message.entities
    });
}
export function createSimpleServiceCopyText(timestamp, peerId, formatText) {
    return __awaiter(this, void 0, void 0, function* () {
        const { getPeerTitle } = useHotReloadGuard();
        const dateText = getDateTextForCopy(timestamp);
        const peerTitle = yield getPeerTitle({ peerId, plainText: true });
        const text = formatText(peerTitle);
        return { text: `${text} [${dateText}]` };
    });
}
export function createMessageCopyText(timestamp, peerId, message, formatText) {
    return __awaiter(this, void 0, void 0, function* () {
        const { getPeerTitle } = useHotReloadGuard();
        const dateText = getDateTextForCopy(timestamp);
        const peerTitle = yield getPeerTitle({ peerId, plainText: true });
        const text = formatText(peerTitle);
        const msg = getMessageTextForCopy(message);
        return {
            text: `${text} [${dateText}]\n${msg.text}`,
            html: `${text} [${dateText}]<br/>${msg.html}`
        };
    });
}
export function createPreviousValueCopyText(timestamp, peerId, formatMainText, newValue, prevValue, formatPreviousLabel) {
    return __awaiter(this, void 0, void 0, function* () {
        const { getPeerTitle } = useHotReloadGuard();
        const dateText = getDateTextForCopy(timestamp);
        const peerTitle = yield getPeerTitle({ peerId, plainText: true });
        const mainText = formatMainText(peerTitle);
        const previousLabel = formatPreviousLabel();
        return {
            text: `${mainText} [${dateText}]\n${newValue}\n\n${previousLabel}:\n${prevValue}`
        };
    });
}
export function createMultiLineCopyText(timestamp, peerId, buildLines) {
    return __awaiter(this, void 0, void 0, function* () {
        const { getPeerTitle } = useHotReloadGuard();
        const dateText = getDateTextForCopy(timestamp);
        const peerTitle = yield getPeerTitle({ peerId, plainText: true });
        const lines = buildLines(peerTitle, dateText);
        return { text: lines.join('\n') };
    });
}
export function createMessageWithPreviousCopyText(timestamp, peerId, newMessage, prevMessage, formatMainText, formatPreviousLabel) {
    return __awaiter(this, void 0, void 0, function* () {
        const { getPeerTitle } = useHotReloadGuard();
        const dateText = getDateTextForCopy(timestamp);
        const peerTitle = yield getPeerTitle({ peerId, plainText: true });
        const mainText = formatMainText(peerTitle);
        const newMsg = getMessageTextForCopy(newMessage);
        const prevMsg = getMessageTextForCopy(prevMessage);
        const previousLabel = formatPreviousLabel();
        return {
            text: `${mainText} [${dateText}]\n${newMsg.text}\n\n${previousLabel}:\n${prevMsg.text}`,
            html: `${mainText} [${dateText}]<br/>${newMsg.html}<br/><br/>${previousLabel}:<br/>${prevMsg.html}`
        };
    });
}
export function createTwoPeerCopyText(timestamp, peerId, secondPeerId, formatText) {
    return __awaiter(this, void 0, void 0, function* () {
        const { getPeerTitle } = useHotReloadGuard();
        const dateText = getDateTextForCopy(timestamp);
        const peerTitle = yield getPeerTitle({ peerId, plainText: true });
        const secondPeerTitle = yield getPeerTitle({ peerId: secondPeerId, plainText: true });
        const text = formatText(peerTitle, secondPeerTitle);
        return { text: `${text} [${dateText}]` };
    });
}
