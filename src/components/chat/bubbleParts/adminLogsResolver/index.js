import {makeDateFromTimestamp} from '@helpers/date/makeDateFromTimestamp';
import {getDirection} from '@helpers/dom/setInnerHTML';
import formatDuration from '@helpers/formatDuration';
import I18n, {i18n} from '@lib/langPack';
import backend from '@backend';
import {AdminLogActionKind} from '@backend/model';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTelegramUrlToAnchor from '@lib/richTextProcessor/wrapTelegramUrlToAnchor';
import {resolveAdminRightFlagI18n} from '@components/sidebarRight/tabs/adminRecentActions/adminRightsI18nResolver';
import {participantRightsMap} from '@components/sidebarRight/tabs/adminRecentActions/participantRightsMap';
import {diffFlags} from '@components/sidebarRight/tabs/adminRecentActions/logEntryPrimitives';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import wrapReply from '@components/wrappers/reply';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import {generateTail, isMessage, linkColor, makeTime} from '@components/chat/utils';
import {
    createMessageCopyText,
    createMessageWithPreviousCopyText,
    createMultiLineCopyText,
    createPreviousValueCopyText,
    createSimpleServiceCopyText,
    createTwoPeerCopyText,
    extractAdminChanges,
    extractBanChanges,
    extractDefaultRightsChanges,
    formatDurationAsText,
    getDateTextForCopy
} from './copyTextHelpers';

const defaultBubbleClass = 'can-have-tail has-fake-service is-forced-rounded';

function appendContent(container, content) {
    if(content === undefined || content === null || content === false) return;
    container.append(content);
}

function makeServiceText(key, args) {
    const element = document.createElement('div');
    element.classList.add('service-msg');
    element.append(i18n(key, args));
    return element;
}

function makeReply({colorPeerId, title, text, entities, middleware}) {
    const {container} = wrapReply({
        setColorPeerId: colorPeerId,
        title,
        quote: {text, entities},
        middleware
    });
    container.classList.add('margin-0');
    return container;
}

function makeSpace() {
    const element = document.createElement('span');
    element.style.display = 'block';
    element.style.height = '0.5rem';
    return element;
}

function makeMinimalContent({date, name, children}) {
    const wrapper = document.createElement('div');
    wrapper.classList.add('bubble-content-wrapper');
    const content = document.createElement('div');
    content.classList.add('bubble-content');
    if(name) {
        const nameElement = document.createElement('div');
        nameElement.classList.add('name', 'colored-name', 'next-is-message');
        nameElement.append(name);
        content.append(nameElement);
    }
    const message = document.createElement('div');
    message.classList.add('message', 'spoilers-container');
    message.dir = getDirection();
    children.forEach(child => appendContent(message, child));
    const time = document.createElement('div');
    time.classList.add('time');
    const timeInner = document.createElement('div');
    timeInner.classList.add('time-inner');
    time.append(makeTime(date), timeInner);
    timeInner.append(makeTime(date));
    const clear = document.createElement('div');
    clear.classList.add('clearfix');
    message.append(time, clear);
    content.append(message, generateTail());
    wrapper.append(content);
    return wrapper;
}

function renderNode(node) {
    return container => container.append(node);
}

function makeSimpleServiceEntry(key, peerId, event, makePeerTitle, extraArgs = []) {
    return {
        type: 'service',
        renderContent: renderNode(i18n(key, [makePeerTitle(peerId), ...extraArgs])),
        getCopyText: () => createSimpleServiceCopyText(event.date, peerId, peerTitle => I18n.format(key, true, [peerTitle, ...extraArgs]))
    };
}

function makeToggleServiceEntry(condition, trueKey, falseKey, peerId, event, makePeerTitle) {
    return makeSimpleServiceEntry(condition ? trueKey : falseKey, peerId, event, makePeerTitle);
}

function makeTwoPeerServiceEntry(key, peerId, secondPeerId, event, makePeerTitle) {
    return {
        type: 'service',
        renderContent: renderNode(i18n(key, [makePeerTitle(peerId), makePeerTitle(secondPeerId)])),
        getCopyText: () => createTwoPeerCopyText(event.date, peerId, secondPeerId, (first, second) => I18n.format(key, true, [first, second]))
    };
}

function makeDefaultMessageEntry(key, message, peerId, event, makePeerTitle) {
    return {
        type: 'default',
        message,
        renderServiceContent: renderNode(i18n(key, [makePeerTitle(peerId)])),
        getCopyText: () => createMessageCopyText(event.date, peerId, message, peerTitle => I18n.format(key, true, [peerTitle]))
    };
}

function makeTopicName(topic, middleware) {
    if(backend.model.dialog.isForumTopicDeleted(topic)) return '';
    const element = document.createElement('span');
    element.classList.add('topic-name');
    element.append(topic.title);
    wrapTopicIcon({topic, middleware}).then(icon => element.prepend(icon));
    return element;
}

function makeTopicServiceEntry(key, topic, peerId, event, makePeerTitle, middleware) {
    return {
        type: 'service',
        renderContent: renderNode(i18n(key, [makePeerTitle(peerId), makeTopicName(topic, middleware)])),
        getCopyText: () => createSimpleServiceCopyText(event.date, peerId, peerTitle => I18n.format(key, true, [peerTitle, backend.model.dialog.isForumTopicDeleted(topic) ? '' : topic.title]))
    };
}

function makeDurationToggleServiceEntry(enabledKey, disabledKey, duration, peerId, event, makePeerTitle) {
    const key = duration ? enabledKey : disabledKey;
    const args = [makePeerTitle(peerId)];
    if(duration) args.push(wrapFormattedDuration(formatDuration(duration)));
    return {
        type: 'service',
        renderContent: renderNode(i18n(key, args)),
        getCopyText: async () => {
            const dateText = getDateTextForCopy(event.date);
            const peerTitle = await getPeerTitle({peerId, plainText: true});
            const textArgs = duration ? [peerTitle, formatDurationAsText(duration)] : [peerTitle];
            return {text: `${I18n.format(key, true, textArgs)} [${dateText}]`};
        }
    };
}

function makeRankServiceEntry(action, event, makePeerTitle) {
    let key;
    if(action.user_id === event.user_id) key = action.new_rank ? (action.prev_rank ? 'EventLogRankSelfEdit' : 'EventLogRankSelfAdd') : 'EventLogRankSelfRemove';
    else key = action.new_rank ? (action.prev_rank ? 'EventLogRankEdit' : 'EventLogRankAdd') : 'EventLogRankRemove';
    const adminPeerId = event.user_id.toPeerId(false);
    const targetPeerId = action.user_id.toPeerId(false);
    const ranks = [action.prev_rank || '', action.new_rank || ''];
    return {
        type: 'service',
        renderContent: renderNode(i18n(key, [makePeerTitle(adminPeerId), makePeerTitle(targetPeerId), ...ranks])),
        getCopyText: () => createTwoPeerCopyText(event.date, adminPeerId, targetPeerId, (first, second) => I18n.format(key, true, [first, second, ...ranks]))
    };
}

function makeChangesContent({event, peerId, makeMessagePeerTitle, isOut, heading, added, removed}) {
    const children = [heading];
    if(added.length || removed.length) {
        children.push(document.createElement('br'));
        added.forEach(text => {
            const line = document.createElement('div');
            line.append(`+ ${text}`);
            children.push(line);
        });
        removed.forEach(text => {
            const line = document.createElement('div');
            line.append(`- ${text}`);
            children.push(line);
        });
    }
    return makeMinimalContent({
        date: makeDateFromTimestamp(event.date),
        name: isOut ? null : makeMessagePeerTitle(peerId),
        children
    });
}

const serviceActions = {
    channelAdminLogEventActionChangeTitle: ({isBroadcast, action}) => [isBroadcast ? 'AdminLog.ChangeTitleChannel' : 'AdminLog.ChangeTitleGroup', [action.new_value]],
    channelAdminLogEventActionChangePhoto: ({isBroadcast}) => [isBroadcast ? 'AdminLog.ChangePhotoChannel' : 'AdminLog.ChangePhotoGroup'],
    channelAdminLogEventActionParticipantJoin: ({isBroadcast}) => [isBroadcast ? 'AdminLog.ParticipantJoinedChannel' : 'AdminLog.ParticipantJoinedGroup'],
    channelAdminLogEventActionParticipantLeave: ({isBroadcast}) => [isBroadcast ? 'AdminLog.ParticipantLeftChannel' : 'AdminLog.ParticipantLeftGroup'],
    channelAdminLogEventActionChangeStickerSet: () => ['AdminLog.ChangeStickerSet'],
    channelAdminLogEventActionChangeLinkedChat: () => ['AdminLog.ChangeLinkedChat'],
    channelAdminLogEventActionChangeLocation: ({isBroadcast}) => [isBroadcast ? 'AdminLog.ChangeLocationChannel' : 'AdminLog.ChangeLocationGroup'],
    channelAdminLogEventActionStartGroupCall: () => ['AdminLog.StartGroupCall'],
    channelAdminLogEventActionDiscardGroupCall: () => ['AdminLog.DiscardGroupCall'],
    channelAdminLogEventActionParticipantJoinByInvite: () => ['AdminLog.ParticipantJoinedByInvite'],
    channelAdminLogEventActionExportedInviteDelete: () => ['AdminLog.ExportedInviteDeleted'],
    channelAdminLogEventActionExportedInviteRevoke: () => ['AdminLog.ExportedInviteRevoked'],
    channelAdminLogEventActionExportedInviteEdit: () => ['AdminLog.ExportedInviteEdit'],
    channelAdminLogEventActionChangeAvailableReactions: () => ['AdminLog.ChangeAvailableReactions'],
    channelAdminLogEventActionChangeUsernames: () => ['AdminLog.ChangeUsernames'],
    channelAdminLogEventActionChangePeerColor: () => ['AdminLog.ChangePeerColor'],
    channelAdminLogEventActionChangeProfilePeerColor: () => ['AdminLog.ChangeProfilePeerColor'],
    channelAdminLogEventActionChangeWallpaper: () => ['AdminLog.ChangeWallpaper'],
    channelAdminLogEventActionChangeEmojiStatus: () => ['AdminLog.ChangeEmojiStatus'],
    channelAdminLogEventActionChangeEmojiStickerSet: () => ['AdminLog.ChangeEmojiStickerSet'],
    channelAdminLogEventActionParticipantSubExtend: () => ['AdminLog.ParticipantSubscriptionExtended']
};

const toggleActions = {
    channelAdminLogEventActionToggleInvites: ['new_value', 'AdminLog.ToggleInvitesEnabled', 'AdminLog.ToggleInvitesDisabled'],
    channelAdminLogEventActionToggleSignatures: ['new_value', 'AdminLog.ToggleSignaturesEnabled', 'AdminLog.ToggleSignaturesDisabled'],
    channelAdminLogEventActionTogglePreHistoryHidden: ['new_value', 'AdminLog.TogglePreHistoryHiddenEnabled', 'AdminLog.TogglePreHistoryHiddenDisabled'],
    channelAdminLogEventActionToggleGroupCallSetting: ['join_muted', 'AdminLog.ToggleGroupCallSettingEnabled', 'AdminLog.ToggleGroupCallSettingDisabled'],
    channelAdminLogEventActionToggleNoForwards: ['new_value', 'AdminLog.ToggleNoForwardsEnabled', 'AdminLog.ToggleNoForwardsDisabled'],
    channelAdminLogEventActionToggleForum: ['new_value', 'AdminLog.ToggleForumEnabled', 'AdminLog.ToggleForumDisabled'],
    channelAdminLogEventActionToggleAntiSpam: ['new_value', 'AdminLog.ToggleAntiSpamEnabled', 'AdminLog.ToggleAntiSpamDisabled'],
    channelAdminLogEventActionToggleSignatureProfiles: ['new_value', 'AdminLog.ToggleSignatureProfilesEnabled', 'AdminLog.ToggleSignatureProfilesDisabled'],
    channelAdminLogEventActionToggleAutotranslation: ['new_value', 'AdminLog.ToggleAutoTranslationEnabled', 'AdminLog.ToggleAutoTranslationDisabled']
};

const defaultMessageActions = {
    channelAdminLogEventActionDeleteMessage: ['message', 'AdminLog.DeletedMessage'],
    channelAdminLogEventActionStopPoll: ['message', 'AdminLog.PollStopped'],
    channelAdminLogEventActionSendMessage: ['message', 'AdminLog.MessageSent']
};

function resolveRegular(args) {
    const {action, actionKind, event, peerId, makePeerTitle, makeMessagePeerTitle, isOut, middleware} = args;
    if(actionKind === AdminLogActionKind.CHANGE_ABOUT) {
        const key = args.isBroadcast ? 'AdminLog.ChangeAboutChannel' : 'AdminLog.ChangeAboutGroup';
        const children = [wrapRichText(action.new_value), makeSpace(), makeReply({colorPeerId: peerId, title: i18n('AdminRecentActions.PreviousDescription'), text: action.prev_value, middleware})];
        return {
            type: 'regular', bubbleClass: defaultBubbleClass,
            getCopyText: () => createPreviousValueCopyText(event.date, peerId, title => I18n.format(key, true, [title]), action.new_value, action.prev_value, () => I18n.format('AdminRecentActions.PreviousDescription', true)),
            nativeContent: [makeServiceText(key, [makePeerTitle(peerId)]), makeMinimalContent({date: makeDateFromTimestamp(event.date), name: isOut ? null : makeMessagePeerTitle(peerId), children})]
        };
    }
    if(actionKind === AdminLogActionKind.CHANGE_USERNAME) {
        const key = action.new_value ? (args.isBroadcast ? 'AdminLog.ChangeLinkChannel' : 'AdminLog.ChangeLinkGroup') : (args.isBroadcast ? 'AdminLog.RemovedLinkChannel' : 'AdminLog.RemovedLinkGroup');
        const children = [];
        if(action.new_value) {
            const link = `t.me/${action.new_value}`;
            const anchor = wrapTelegramUrlToAnchor(link);
            anchor.textContent = link;
            children.push(anchor);
        }
        if(action.prev_value) children.push(makeSpace(), makeReply({colorPeerId: peerId, title: i18n('AdminRecentActions.PreviousLink'), text: `https://t.me/${action.prev_value}`, middleware}));
        return {
            type: 'regular', bubbleClass: defaultBubbleClass,
            nativeContent: [makeServiceText(key, [makePeerTitle(peerId)]), makeMinimalContent({date: makeDateFromTimestamp(event.date), name: isOut ? null : makeMessagePeerTitle(peerId), children})],
            getCopyText: () => createMultiLineCopyText(event.date, peerId, (title, date) => {
                const lines = [`${I18n.format(key, true, [title])} [${date}]`];
                if(action.new_value) lines.push(`https://t.me/${action.new_value}`);
                if(action.prev_value) lines.push(`${I18n.format('AdminRecentActions.PreviousLink', true)}: https://t.me/${action.prev_value}`);
                return lines;
            })
        };
    }
    if(actionKind === AdminLogActionKind.PARTICIPANT_TOGGLE_BAN) {
        const changes = extractBanChanges(action, args.channelId, apiManagerProxy);
        const key = changes.username ? (changes.isBanned ? 'AdminLog.ParticipantBannedUsername' : 'AdminLog.ParticipantPermissionsToggledUsername') : (changes.isBanned ? 'AdminLog.ParticipantBanned' : 'AdminLog.ParticipantPermissionsToggled');
        const heading = i18n(key, [linkColor(makePeerTitle(changes.participantPeerId)), changes.username ? linkColor(`@${changes.username}`) : '']);
        return {
            type: 'regular', bubbleClass: defaultBubbleClass,
            nativeContent: [makeChangesContent({...args, heading, added: changes.isBanned ? [] : changes.added, removed: changes.isBanned ? [] : changes.removed})],
            getCopyText: async () => {
                const date = getDateTextForCopy(event.date);
                const participant = await getPeerTitle({peerId: changes.participantPeerId, plainText: true});
                const admin = await getPeerTitle({peerId, plainText: true});
                return {text: [ `${admin} [${date}]`, I18n.format(changes.isBanned ? 'AdminLog.ParticipantBanned' : 'AdminLog.ParticipantPermissionsToggled', true, [participant]), ...changes.added.map(value => `+ ${value}`), ...changes.removed.map(value => `- ${value}`) ].join('\n')};
            }
        };
    }
    if(actionKind === AdminLogActionKind.PARTICIPANT_TOGGLE_ADMIN) {
        const changes = extractAdminChanges(action, apiManagerProxy, args.isBroadcast);
        const key = changes.username ? 'AdminLog.AdminPermissionsChangedUsername' : 'AdminLog.AdminPermissionsChanged';
        const heading = i18n(key, [linkColor(makePeerTitle(changes.participantPeerId)), changes.username ? linkColor(`@${changes.username}`) : '']);
        return {
            type: 'regular', bubbleClass: defaultBubbleClass,
            nativeContent: [makeChangesContent({...args, heading, added: changes.added, removed: changes.removed})],
            getCopyText: () => createMultiLineCopyText(event.date, peerId, (title, date) => [`${title} [${date}]`, I18n.format('AdminLog.AdminPermissionsChanged', true, [changes.participantUser]), ...changes.added.map(value => `+ ${value}`), ...changes.removed.map(value => `- ${value}`)])
        };
    }
    if(actionKind === AdminLogActionKind.DEFAULT_BANNED_RIGHTS) {
        const changes = extractDefaultRightsChanges(action);
        const heading = i18n('AdminLog.DefaultBannedRightsChanged');
        return {
            type: 'regular', bubbleClass: defaultBubbleClass,
            nativeContent: [makeChangesContent({...args, heading, added: changes.added, removed: changes.removed})],
            getCopyText: () => createMultiLineCopyText(event.date, peerId, (title, date) => [`${title} [${date}]`, I18n.format('AdminLog.DefaultBannedRightsChanged', true, [title]), ...changes.added.map(value => `+ ${value}`), ...changes.removed.map(value => `- ${value}`)])
        };
    }
}

export function resolveAdminLog(args) {
    const action = args.event.action;
    const actionKind = backend.model.participant.adminLogActionKind(action);
    const common = {...args, action, actionKind};
    if(serviceActions[action._]) {
        const [key, extraArgs = []] = serviceActions[action._](common);
        return makeSimpleServiceEntry(key, args.peerId, args.event, args.makePeerTitle, extraArgs);
    }
    if(toggleActions[action._]) {
        const [property, enabled, disabled] = toggleActions[action._];
        return makeToggleServiceEntry(action[property], enabled, disabled, args.peerId, args.event, args.makePeerTitle);
    }
    if(defaultMessageActions[action._]) {
        const [property, key] = defaultMessageActions[action._];
        return isMessage(action[property]) ? makeDefaultMessageEntry(key, action[property], args.peerId, args.event, args.makePeerTitle) : null;
    }
    if(actionKind === AdminLogActionKind.UPDATE_PINNED) {
        if(!isMessage(action.message)) return null;
        return makeDefaultMessageEntry(backend.model.message.isRegular(action.message) && backend.model.message.isPinned(action.message) ? 'AdminLog.PinnedMessage' : 'AdminLog.UnpinnedMessage', action.message, args.peerId, args.event, args.makePeerTitle);
    }
    if(actionKind === AdminLogActionKind.EDIT_MESSAGE) {
        if(!isMessage(action.new_message)) return null;
        return {
            type: 'default', message: action.new_message, colorPeerId: args.peerId,
            originalMessage: isMessage(action.prev_message) ? action.prev_message : null,
            renderServiceContent: renderNode(i18n('AdminLog.EditedMessage', [args.makePeerTitle(args.peerId)])),
            getCopyText: () => createMessageWithPreviousCopyText(args.event.date, args.peerId, action.new_message, action.prev_message, title => I18n.format('AdminLog.EditedMessage', true, [title]), () => I18n.format('AdminRecentActions.PreviousMessage', true))
        };
    }
    if(actionKind === AdminLogActionKind.PARTICIPANT_INVITE) return makeTwoPeerServiceEntry('AdminLog.ParticipantInvited', args.peerId, backend.model.participant.peerId(action.participant), args.event, args.makePeerTitle);
    if(actionKind === AdminLogActionKind.PARTICIPANT_MUTE) return makeTwoPeerServiceEntry('AdminLog.ParticipantMuted', backend.model.peer.peerId(action.participant?.peer), args.peerId, args.event, args.makePeerTitle);
    if(actionKind === AdminLogActionKind.PARTICIPANT_UNMUTE) return makeTwoPeerServiceEntry('AdminLog.ParticipantUnmuted', backend.model.peer.peerId(action.participant?.peer), args.peerId, args.event, args.makePeerTitle);
    if(actionKind === AdminLogActionKind.PARTICIPANT_VOLUME) return makeTwoPeerServiceEntry('AdminLog.ParticipantVolumeChanged', backend.model.peer.peerId(action.participant?.peer), args.peerId, args.event, args.makePeerTitle);
    if(actionKind === AdminLogActionKind.PARTICIPANT_JOIN_BY_REQUEST) return makeTwoPeerServiceEntry('AdminLog.ParticipantJoinedByRequest', args.peerId, action.approved_by.toPeerId(), args.event, args.makePeerTitle);
    if(actionKind === AdminLogActionKind.TOGGLE_SLOW_MODE) return makeDurationToggleServiceEntry('AdminLog.ToggleSlowModeSet', 'AdminLog.ToggleSlowModeDisabled', action.new_value, args.peerId, args.event, args.makePeerTitle);
    if(actionKind === AdminLogActionKind.CHANGE_HISTORY_TTL) return makeDurationToggleServiceEntry('AdminLog.ChangeHistoryTTLEnabled', 'AdminLog.ChangeHistoryTTLDisabled', action.new_value, args.peerId, args.event, args.makePeerTitle);
    if(actionKind === AdminLogActionKind.CREATE_TOPIC || actionKind === AdminLogActionKind.EDIT_TOPIC || actionKind === AdminLogActionKind.DELETE_TOPIC || actionKind === AdminLogActionKind.PIN_TOPIC) {
        const topic = action.new_topic || action.topic || action.prev_topic;
        const key = actionKind === AdminLogActionKind.CREATE_TOPIC ? 'AdminLog.TopicCreated' : actionKind === AdminLogActionKind.EDIT_TOPIC ? 'AdminLog.TopicEdited' : actionKind === AdminLogActionKind.DELETE_TOPIC ? 'AdminLog.TopicDeleted' : action.new_topic ? 'AdminLog.TopicPinned' : 'AdminLog.TopicUnpinned';
        return makeTopicServiceEntry(key, topic, args.peerId, args.event, args.makePeerTitle, args.middleware);
    }
    if(actionKind === AdminLogActionKind.PARTICIPANT_EDIT_RANK) return makeRankServiceEntry(action, args.event, args.makePeerTitle);
    const regular = resolveRegular(common);
    if(regular?.nativeContent) regular.renderContent = container => container.append(...regular.nativeContent);
    return regular || null;
}
