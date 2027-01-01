import deepEqual from '@helpers/object/deepEqual';
import formatDuration from '@helpers/formatDuration';
import {DURATION_LANG_KEYS} from '@helpers/durationLangKeys';
import {resolveAdminRightFlagI18n} from '@components/sidebarRight/tabs/adminRecentActions/adminRightsI18nResolver';
import {participantRightsMap} from '@components/sidebarRight/tabs/adminRecentActions/participantRightsMap';
import {diffFlags, getPhoto} from '@components/sidebarRight/tabs/adminRecentActions/logEntryPrimitives';
import backend from '@backend';

export const groupToIconMap = {
  info: 'info',
  identity: 'username',
  media: 'image',
  permissions: 'permissions',
  messages: 'message',
  participants: 'group',
  join: 'adduser',
  invites: 'link',
  leave: 'deleteuser',
  links: 'link',
  location: 'location',
  calls: 'phone',
  topics: 'topics',
  appearance: 'brush',
  reactions: 'reactions',
  forum: 'comments',
  translations: 'language',
  pinned: 'pin',
  other: 'more'
};

const text = (key, args = []) => ({kind: 'i18n', key, args, entities: []});
const richText = (value, entities = []) => ({kind: 'rich-text', text: value || '', entities: entities || []});
const plain = (value) => value === undefined || value === null || value === false ? null : ({kind: 'plain', text: String(value)});
const photo = (value, options = {}) => backend.model.media.isPhoto(value) ? ({kind: 'photo', photo: value, ...options}) : null;
const topic = (value) => backend.model.dialog.isForumTopic(value) ? ({kind: 'topic', topic: value}) : null;
const peer = (peerId, labelKey = 'AdminRecentActions.Participant') => peerId ? ({
  kind: 'peer',
  peerId,
  label: text(labelKey),
  intent: {type: 'open-participant-permissions', peerId}
}) : null;
const diff = (added, removed, vertical = false) => ({
  kind: 'diff',
  vertical,
  added: (Array.isArray(added) ? added : [added]).filter(Boolean),
  removed: (Array.isArray(removed) ? removed : [removed]).filter(Boolean)
});
const keyValue = (label, value, intent) => ({kind: 'key-value', label, value, intent});
const booleanValue = (value, label = text('AdminRecentActions.ChangedTo')) => keyValue(
  label,
  text(value ? 'AdminRecentActions.Enabled' : 'AdminRecentActions.Disabled')
);
const invite = (value) => backend.model.chatInvite.isExported(value) ? keyValue(text('InviteLink'), plain(value.link)) : null;
const duration = (seconds) => ({
  kind: 'duration',
  parts: formatDuration(seconds).map((part) => ({key: DURATION_LANG_KEYS[part.type], value: part.duration}))
});
const preview = (channelId, message, tone, labelKey) => message && (backend.model.message.isRegular(message) || backend.model.message.isService(message)) ? ({
  kind: 'message-preview',
  channelId,
  message,
  tone,
  label: text(labelKey),
  intent: {type: 'open-log-message', channelId, message}
}) : null;
const stack = (...items) => items.flat().filter(Boolean);

function rightsDiff(prev, next, mapKey) {
  const changed = diffFlags(prev, next);
  return diff(
    changed.new.map(mapKey).filter(Boolean).map(text),
    changed.old.map(mapKey).filter(Boolean).map(text)
  );
}

function messageContent(message) {
  return backend.model.message.isRegular(message) ? richText(message.message, message.entities) : null;
}

function messageDiff(channelId, previous, next, options = {}) {
  const previousPhoto = getPhoto(previous);
  const nextPhoto = getPhoto(next);
  const changedPhoto = previousPhoto?.id !== nextPhoto?.id;
  const changedText = previous?.message !== next?.message || !deepEqual(previous?.entities, next?.entities);
  return stack(
    changedPhoto && diff(photo(nextPhoto), photo(previousPhoto), true),
    changedText && diff(messageContent(next), messageContent(previous)),
    options.nextLabel && preview(channelId, next, 'added', options.nextLabel),
    options.previousLabel && preview(channelId, previous, 'removed', options.previousLabel)
  );
}

const simpleActions = {
  channelAdminLogEventActionChangeStickerSet: ['appearance', 'AdminRecentActionMessage.ChangeStickerSet'],
  channelAdminLogEventActionTogglePreHistoryHidden: ['permissions', 'AdminRecentActionMessage.TogglePreHistoryHidden'],
  channelAdminLogEventActionStartGroupCall: ['calls', 'AdminRecentActionMessage.StartGroupCall'],
  channelAdminLogEventActionDiscardGroupCall: ['calls', 'AdminRecentActionMessage.DiscardGroupCall'],
  channelAdminLogEventActionChangeAvailableReactions: ['reactions', 'AdminRecentActionMessage.ChangeAvailableReactions'],
  channelAdminLogEventActionChangeUsernames: ['identity', 'AdminRecentActionMessage.ChangeUsernames'],
  channelAdminLogEventActionChangePeerColor: ['appearance', 'AdminRecentActionMessage.ChangePeerColor'],
  channelAdminLogEventActionChangeProfilePeerColor: ['appearance', 'AdminRecentActionMessage.ChangeProfilePeerColor'],
  channelAdminLogEventActionChangeWallpaper: ['appearance', 'AdminRecentActionMessage.ChangeWallpaper'],
  channelAdminLogEventActionChangeEmojiStatus: ['appearance', 'AdminRecentActionMessage.ChangeEmojiStatus'],
  channelAdminLogEventActionChangeEmojiStickerSet: ['appearance', 'AdminRecentActionMessage.ChangeEmojiStickerSet'],
  channelAdminLogEventActionParticipantEditRank: ['permissions', 'AdminRecentActionMessage.ChangeRank']
};

const resolvers = {
  channelAdminLogEventActionChangeTitle: ({action, isBroadcast}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['info', isBroadcast ? 'AdminRecentActionMessage.ChangeTitleChannel' : 'AdminRecentActionMessage.ChangeTitleGroup', [diff(plain(next), plain(previous))]];
  },
  channelAdminLogEventActionChangeAbout: ({action, isBroadcast}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['info', isBroadcast ? 'AdminRecentActionMessage.ChangeAboutChannel' : 'AdminRecentActionMessage.ChangeAboutGroup', [diff(plain(next), plain(previous))]];
  },
  channelAdminLogEventActionChangeUsername: ({action, isBroadcast}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['identity', isBroadcast ? 'AdminRecentActionMessage.ChangeUsernameChannel' : 'AdminRecentActionMessage.ChangeUsernameGroup', [diff(plain(next), plain(previous))]];
  },
  channelAdminLogEventActionChangePhoto: ({action, isBroadcast, isForum}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['media', isBroadcast ? 'AdminRecentActionMessage.ChangePhotoChannel' : 'AdminRecentActionMessage.ChangePhotoGroup', [diff(photo(next, {rounded: true, isForum}), photo(previous, {rounded: true, isForum}), true)]];
  },
  channelAdminLogEventActionToggleInvites: ({action}) => ['invites', 'AdminRecentActionMessage.ToggleInvites', [booleanValue(backend.model.participant.adminLogChange(action).next)]],
  channelAdminLogEventActionToggleSignatures: ({action}) => ['identity', 'AdminRecentActionMessage.ToggleSignatures', [booleanValue(backend.model.participant.adminLogChange(action).next)]],
  channelAdminLogEventActionUpdatePinned: ({action, channelId}) => {
    const pinned = backend.model.message.isRegular(action.message) && backend.model.message.isPinned(action.message);
    const messagePhoto = getPhoto(action.message);
    return ['pinned', 'AdminRecentActionMessage.UpdatePinnedMessage', stack(
      messagePhoto && diff(pinned && photo(messagePhoto), !pinned && photo(messagePhoto), true),
      action.message?.message && diff(pinned && messageContent(action.message), !pinned && messageContent(action.message)),
      preview(channelId, action.message, pinned ? 'added' : 'removed', pinned ? 'AdminRecentActions.ViewPinned' : 'AdminRecentActions.ViewUnpinned')
    )];
  },
  channelAdminLogEventActionEditMessage: ({action, channelId}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['messages', 'AdminRecentActionMessage.EditedMessage', messageDiff(channelId, previous, next, {nextLabel: 'AdminRecentActions.ViewUpdatedMessage', previousLabel: 'AdminRecentActions.ViewPreviousMessage'})];
  },
  channelAdminLogEventActionDeleteMessage: ({action, channelId}) => {
    const removed = backend.model.message.cloneWithClosedPoll(action.message);
    return ['messages', 'AdminRecentActionMessage.DeletedMessage', stack(
      getPhoto(removed) && diff(null, photo(getPhoto(removed)), true),
      removed?.message && diff(null, messageContent(removed)),
      preview(channelId, removed, 'removed', 'AdminRecentActions.ViewDeletedMessage')
    )];
  },
  channelAdminLogEventActionParticipantJoin: ({isBroadcast}) => ['join', isBroadcast ? 'AdminRecentActionMessage.ParticipantJoinedChannel' : 'AdminRecentActionMessage.ParticipantJoinedGroup'],
  channelAdminLogEventActionParticipantLeave: ({isBroadcast}) => ['leave', isBroadcast ? 'AdminRecentActionMessage.ParticipantLeftChannel' : 'AdminRecentActionMessage.ParticipantLeftGroup'],
  channelAdminLogEventActionParticipantInvite: ({action}) => ['invites', 'AdminRecentActionMessage.ParticipantInvited', [peer(backend.model.participant.peerId(action.participant))]],
  channelAdminLogEventActionParticipantToggleBan: ({action, channel}) => {
    const {previous: prevParticipant, next: nextParticipant} = backend.model.participant.adminLogChange(action);
    const previous = backend.model.participant.isBannedRecord(prevParticipant) ? prevParticipant : undefined;
    const next = backend.model.participant.isBannedRecord(nextParticipant) ? nextParticipant : undefined;
    const isActiveChannel = backend.model.peer.isChannel(channel) && !backend.model.peer.isForbidden(channel);
    const normalize = (rights) => isActiveChannel && rights ? backend.model.participant.removeChatBannedRights(channel, rights) : rights;
    const changed = diffFlags(
      backend.model.participant.rightsFlags(normalize(backend.model.participant.bannedRights(previous))),
      backend.model.participant.rightsFlags(normalize(backend.model.participant.bannedRights(next)))
    );
    const isBanned = backend.model.participant.isBanned(nextParticipant);
    return ['permissions', isBanned ? 'AdminRecentActionMessage.ParticipantBanned' : 'AdminRecentActionMessage.ParticipantPermissionsToggled', stack(
      peer(backend.model.participant.peerId(prevParticipant || nextParticipant)),
      !isBanned && diff(
        changed.old.map((key) => participantRightsMap[key]).filter(Boolean).map(text),
        changed.new.map((key) => participantRightsMap[key]).filter(Boolean).map(text)
      )
    )];
  },
  channelAdminLogEventActionParticipantToggleAdmin: ({action, isBroadcast}) => {
    const {previous: prevParticipant, next: nextParticipant} = backend.model.participant.adminLogChange(action);
    const previous = backend.model.participant.adminRights(prevParticipant) ?? null;
    const next = backend.model.participant.adminRights(nextParticipant) ?? null;
    return ['permissions', 'AdminRecentActionMessage.AdminToggled', stack(
      peer(backend.model.participant.peerId(prevParticipant || nextParticipant), 'AdminRecentActions.ChangedPermissionsToUser'),
      rightsDiff(backend.model.participant.rightsFlags(previous), backend.model.participant.rightsFlags(next), (key) => resolveAdminRightFlagI18n(key, {isBroadcast}))
    )];
  },
  channelAdminLogEventActionDefaultBannedRights: ({action}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['permissions', 'AdminRecentActionMessage.DefaultBannedRightsChanged', [rightsDiff(backend.model.participant.rightsFlags(next), backend.model.participant.rightsFlags(previous), (key) => participantRightsMap[key])]];
  },
  channelAdminLogEventActionStopPoll: ({action, channelId}) => ['messages', 'AdminRecentActionMessage.PollStopped', [preview(channelId, action.message, 'removed', 'AdminRecentActions.ViewStopped')]],
  channelAdminLogEventActionChangeLinkedChat: ({action}) => {
    const nextValue = backend.model.participant.adminLogChange(action).next;
    return ['links', 'AdminRecentActionMessage.ChangeLinkedChat', [keyValue(text('DiscussionController.Channel.Title'), nextValue ? ({kind: 'peer-title', peerId: nextValue.toPeerId(true)}) : text('AdminRecentActions.Disabled'))]];
  },
  channelAdminLogEventActionChangeLocation: ({action, isBroadcast}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['location', isBroadcast ? 'AdminRecentActionMessage.ChangeLocationChannel' : 'AdminRecentActionMessage.ChangeLocationGroup', [diff(plain(backend.model.peer.isChannelLocation(next) && next.address), plain(backend.model.peer.isChannelLocation(previous) && previous.address))]];
  },
  channelAdminLogEventActionToggleSlowMode: ({action}) => {
    const nextValue = backend.model.participant.adminLogChange(action).next;
    return ['permissions', 'AdminRecentActionMessage.ToggleSlowMode', [keyValue(text('AdminRecentActions.SlowModeDuration'), nextValue ? duration(nextValue) : text('AdminRecentActions.Disabled'))]];
  },
  channelAdminLogEventActionParticipantMute: ({action}) => ['calls', 'AdminRecentActionMessage.ParticipantMuted', [peer(backend.model.peer.peerId(action.participant?.peer))]],
  channelAdminLogEventActionParticipantUnmute: ({action}) => ['calls', 'AdminRecentActionMessage.ParticipantUnmuted', [peer(backend.model.peer.peerId(action.participant?.peer))]],
  channelAdminLogEventActionToggleGroupCallSetting: ({action}) => ['calls', 'AdminRecentActionMessage.ToggleGroupCallSetting', [booleanValue(backend.model.participant.adminLogChange(action).joinMuted, text('AdminRecentActions.JoinMuted'))]],
  channelAdminLogEventActionParticipantJoinByInvite: ({action}) => ['join', 'AdminRecentActionMessage.ParticipantJoinedByInvite', [invite(action.invite)]],
  channelAdminLogEventActionExportedInviteDelete: ({action}) => ['invites', 'AdminRecentActionMessage.ExportedInviteDeleted', [invite(action.invite)]],
  channelAdminLogEventActionExportedInviteRevoke: ({action}) => ['invites', 'AdminRecentActionMessage.ExportedInviteRevoked', [invite(action.invite)]],
  channelAdminLogEventActionExportedInviteEdit: ({action}) => ['invites', 'AdminRecentActionMessage.ExportedInviteEdited', [invite(backend.model.participant.adminLogChange(action).next)]],
  channelAdminLogEventActionParticipantVolume: ({action}) => ['calls', 'AdminRecentActionMessage.ParticipantVolumeChanged', [peer(backend.model.peer.peerId(action.participant?.peer))]],
  channelAdminLogEventActionChangeHistoryTTL: ({action}) => {
    const nextValue = backend.model.participant.adminLogChange(action).next;
    return ['messages', 'AdminRecentActionMessage.ChangeHistoryTTL', [keyValue(text('AdminRecentActions.AutoDeleteTimer'), nextValue ? duration(nextValue) : text('AdminRecentActions.Disabled'))]];
  },
  channelAdminLogEventActionParticipantJoinByRequest: ({action}) => ['participants', 'AdminRecentActionMessage.ParticipantJoinedByRequest', [peer(backend.model.participant.adminLogChange(action).approvedByPeerId, 'AdminRecentActions.ApprovedBy')]],
  channelAdminLogEventActionToggleNoForwards: ({action}) => ['permissions', backend.model.participant.adminLogChange(action).next ? 'AdminRecentActionMessage.ToggleNoForwardsEnabled' : 'AdminRecentActionMessage.ToggleNoForwardsDisabled'],
  channelAdminLogEventActionSendMessage: ({action, channelId}) => ['messages', 'AdminRecentActionMessage.MessageSent', [preview(channelId, action.message, 'added', 'AdminRecentActions.ViewSentMessage')]],
  channelAdminLogEventActionToggleForum: ({action}) => ['forum', 'AdminRecentActionMessage.ToggleForum', [booleanValue(backend.model.participant.adminLogChange(action).next)]],
  channelAdminLogEventActionCreateTopic: ({action}) => ['topics', 'AdminRecentActionMessage.TopicCreated', [diff(topic(action.topic), null)]],
  channelAdminLogEventActionEditTopic: ({action}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['topics', 'AdminRecentActionMessage.TopicEdited', [diff(topic(next), topic(previous))]];
  },
  channelAdminLogEventActionDeleteTopic: ({action}) => ['topics', 'AdminRecentActionMessage.TopicDeleted', [diff(null, topic(action.topic))]],
  channelAdminLogEventActionPinTopic: ({action}) => {
    const {previous, next} = backend.model.participant.adminLogChange(action);
    return ['topics', next ? 'AdminRecentActionMessage.TopicPinned' : 'AdminRecentActionMessage.TopicUnpinned', [diff(topic(next), topic(previous))]];
  },
  channelAdminLogEventActionToggleAntiSpam: ({action}) => ['permissions', 'AdminRecentActionMessage.ToggleAntiSpam', [booleanValue(backend.model.participant.adminLogChange(action).next)]],
  channelAdminLogEventActionToggleSignatureProfiles: ({action}) => ['identity', 'AdminRecentActionMessage.ToggleSignatureProfiles', [booleanValue(backend.model.participant.adminLogChange(action).next)]],
  channelAdminLogEventActionParticipantSubExtend: ({action}) => ['participants', 'AdminRecentActionMessage.ParticipantSubscriptionExtended', [peer(backend.model.participant.peerId(backend.model.participant.adminLogChange(action).next))]],
  channelAdminLogEventActionToggleAutotranslation: ({action}) => ['translations', 'AdminRecentActionMessage.ToggleAutoTranslation', [booleanValue(backend.model.participant.adminLogChange(action).next)]]
};

export const supportedAdminLogActionTypes = Object.freeze([
  ...Object.keys(simpleActions),
  ...Object.keys(resolvers)
]);

function collectDescriptors(value, targets, navigationIntents) {
  if(!value || typeof value !== 'object') return;
  if(value.kind === 'peer' || value.kind === 'peer-title') targets.push({kind: 'peer', peerId: value.peerId});
  if(value.kind === 'message-preview') targets.push({kind: 'message', channelId: value.channelId, message: value.message});
  if(value.kind === 'topic') targets.push({kind: 'topic', topic: value.topic});
  if(value.intent) navigationIntents.push(value.intent);
  if(Array.isArray(value)) value.forEach((item) => collectDescriptors(item, targets, navigationIntents));
  else Object.values(value).forEach((item) => collectDescriptors(item, targets, navigationIntents));
}

export function resolveAdminLogEntryModel({channelId, event, isBroadcast = false, isForum = false, channel}) {
  const actionType = backend.model.participant.adminLogActionType(event);
  const simple = simpleActions[actionType];
  const resolved = simple ? [simple[0], simple[1]] : resolvers[actionType]?.({
    action: event.action,
    channelId,
    isBroadcast,
    isForum,
    channel
  });
  if(!resolved) return null;
  const actorPeerId = backend.model.participant.peerId(event);
  const actorIntent = {type: 'open-participant-permissions', channelId, peerId: actorPeerId};
  const model = {
    id: event.id,
    actionType,
    group: resolved[0],
    icon: groupToIconMap[resolved[0]],
    actor: {peerId: actorPeerId, intent: actorIntent},
    actionText: text(resolved[1]),
    expandable: (resolved[2] || []).filter(Boolean),
    timestamp: event.date,
    targets: [{kind: 'actor', peerId: actorPeerId}],
    navigationIntents: [actorIntent]
  };
  collectDescriptors(model.expandable, model.targets, model.navigationIntents);
  return model;
}
