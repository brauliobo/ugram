import { formatDate } from '@helpers/date';
import { makeDateFromTimestamp } from '@helpers/date/makeDateFromTimestamp';
import formatDuration from '@helpers/formatDuration';
import prepareTextWithEntitiesForCopying from '@helpers/prepareTextWithEntitiesForCopying';
import I18n from '@lib/langPack';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import { resolveAdminRightFlagI18n } from '@components/sidebarRight/tabs/adminRecentActions/adminRightsI18nResolver';
import { participantRightsMap } from '@components/sidebarRight/tabs/adminRecentActions/participantRightsMap';
import { diffFlags } from '@components/sidebarRight/tabs/adminRecentActions/logEntryPrimitives';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import backend from '@backend';
export function getDateTextForCopy(timestamp) {
    const date = makeDateFromTimestamp(timestamp);
    const dateElement = formatDate(date, { withTime: true });
    return dateElement.textContent || '';
}
export function formatDurationAsText(seconds) {
    return wrapFormattedDuration(formatDuration(seconds), true);
}
export function extractBanChanges(action, channelId) {
    const partModel = backend.model.participant;
    const change = partModel.adminLogChange(action);
    const prevParticipant = change.previous;
    const newParticipant = change.next;
    const isBanned = partModel.isBanned(newParticipant);
    const prevBannedParticipant = partModel.isBannedRecord(prevParticipant) ? prevParticipant : undefined;
    const newBannedParticipant = partModel.isBannedRecord(newParticipant) ? newParticipant : undefined;
    const channel = backend.peers.peek(channelId.toPeerId(true));
    const isRealChannel = backend.model.peer.isChannel(channel) && !backend.model.peer.isForbidden(channel);
    const removeDefaultRights = (rights) => isRealChannel && rights ?
        partModel.removeChatBannedRights(channel, rights) :
        rights;
    const participantPeerId = partModel.peerId(prevParticipant || newParticipant);
    const participantUser = backend.peers.peek(participantPeerId.toUserId().toPeerId());
    const username = (participantUser === null || participantUser === void 0 ? void 0 : participantUser.username) || '';
    const diff = diffFlags(partModel.rightsFlags(removeDefaultRights(partModel.bannedRights(prevBannedParticipant))), partModel.rightsFlags(removeDefaultRights(partModel.bannedRights(newBannedParticipant))));
    // yes, they need to be inversed here
    const removed = diff.new.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    const added = diff.old.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    return { isBanned, participantPeerId, participantUser, username, added, removed };
}
export function extractAdminChanges(action, isBroadcast) {
    const partModel = backend.model.participant;
    const change = partModel.adminLogChange(action);
    const prevParticipantRights = partModel.adminRights(change.previous) ?? null;
    const newParticipantRights = partModel.adminRights(change.next) ?? null;
    const diff = diffFlags(partModel.rightsFlags(prevParticipantRights), partModel.rightsFlags(newParticipantRights));
    const participantPeerId = partModel.peerId(change.previous || change.next);
    const participantUser = backend.peers.peek(participantPeerId.toUserId().toPeerId());
    const username = (participantUser === null || participantUser === void 0 ? void 0 : participantUser.username) || '';
    const added = diff.new.map(key => I18n.format(resolveAdminRightFlagI18n(key, { isBroadcast }), true));
    const removed = diff.old.map(key => I18n.format(resolveAdminRightFlagI18n(key, { isBroadcast }), true));
    return { participantPeerId, participantUser, username, added, removed };
}
export function extractDefaultRightsChanges(action) {
    const partModel = backend.model.participant;
    const change = partModel.adminLogChange(action);
    const diff = diffFlags(partModel.rightsFlags(change.previous), partModel.rightsFlags(change.next));
    const added = diff.old.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    const removed = diff.new.map(key => participantRightsMap[key]).filter(Boolean).map(key => I18n.format(key, true));
    return { added, removed };
}
export function getMessageTextForCopy(message) {
    if (!backend.model.message.isRegular(message)) {
        return { text: '', html: '' };
    }
    return prepareTextWithEntitiesForCopying({
        text: backend.model.message.text(message),
        entities: message.entities
    });
}
export async function createSimpleServiceCopyText(timestamp, peerId, formatText) {
    const dateText = getDateTextForCopy(timestamp);
    const peerTitle = await getPeerTitle({ peerId, plainText: true });
    const text = formatText(peerTitle);
    return { text: `${text} [${dateText}]` };
}
export async function createMessageCopyText(timestamp, peerId, message, formatText) {
    const dateText = getDateTextForCopy(timestamp);
    const peerTitle = await getPeerTitle({ peerId, plainText: true });
    const text = formatText(peerTitle);
    const msg = getMessageTextForCopy(message);
    return {
        text: `${text} [${dateText}]\n${msg.text}`,
        html: `${text} [${dateText}]<br/>${msg.html}`
    };
}
export async function createPreviousValueCopyText(timestamp, peerId, formatMainText, newValue, prevValue, formatPreviousLabel) {
    const dateText = getDateTextForCopy(timestamp);
    const peerTitle = await getPeerTitle({ peerId, plainText: true });
    const mainText = formatMainText(peerTitle);
    const previousLabel = formatPreviousLabel();
    return {
        text: `${mainText} [${dateText}]\n${newValue}\n\n${previousLabel}:\n${prevValue}`
    };
}
export async function createMultiLineCopyText(timestamp, peerId, buildLines) {
    const dateText = getDateTextForCopy(timestamp);
    const peerTitle = await getPeerTitle({ peerId, plainText: true });
    const lines = buildLines(peerTitle, dateText);
    return { text: lines.join('\n') };
}
export async function createMessageWithPreviousCopyText(timestamp, peerId, newMessage, prevMessage, formatMainText, formatPreviousLabel) {
    const dateText = getDateTextForCopy(timestamp);
    const peerTitle = await getPeerTitle({ peerId, plainText: true });
    const mainText = formatMainText(peerTitle);
    const newMsg = getMessageTextForCopy(newMessage);
    const prevMsg = getMessageTextForCopy(prevMessage);
    const previousLabel = formatPreviousLabel();
    return {
        text: `${mainText} [${dateText}]\n${newMsg.text}\n\n${previousLabel}:\n${prevMsg.text}`,
        html: `${mainText} [${dateText}]<br/>${newMsg.html}<br/><br/>${previousLabel}:<br/>${prevMsg.html}`
    };
}
export async function createTwoPeerCopyText(timestamp, peerId, secondPeerId, formatText) {
    const dateText = getDateTextForCopy(timestamp);
    const peerTitle = await getPeerTitle({ peerId, plainText: true });
    const secondPeerTitle = await getPeerTitle({ peerId: secondPeerId, plainText: true });
    const text = formatText(peerTitle, secondPeerTitle);
    return { text: `${text} [${dateText}]` };
}
