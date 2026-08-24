import { Show } from 'solid-js';
import formatDuration from '@helpers/formatDuration';
import deepEqual from '@helpers/object/deepEqual';
import createMiddleware from '@helpers/solid/createMiddleware';
import { I18nTsx } from '@helpers/solid/i18n';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import { isBannedParticipant } from '@appManagers/utils/chats/isBannedParticipant';
import removeChatBannedRightsFromParticipant from '@appManagers/utils/chats/removeChatBannedRightsFromParticipant';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { i18n } from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import Space from '@components/space';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import { resolveAdminRightFlagI18n } from '@components/sidebarRight/tabs/adminRecentActions/adminRightsI18nResolver';
import { ChatPhoto } from '@components/sidebarRight/tabs/adminRecentActions/chatPhoto';
import { limitPeerTitleSymbols } from '@components/sidebarRight/tabs/adminRecentActions/constants';
import { BooleanKeyValue, InviteKeyValue, KeyValuePair, ParticipantKeyValue } from '@components/sidebarRight/tabs/adminRecentActions/keyValuePair';
import { LogDiff } from '@components/sidebarRight/tabs/adminRecentActions/logDiff';
import { participantRightsMap } from '@components/sidebarRight/tabs/adminRecentActions/participantRightsMap';
import { PreviewMessageButtons } from '@components/sidebarRight/tabs/adminRecentActions/previewMessageButtons';
import { TopicName } from '@components/sidebarRight/tabs/adminRecentActions/topicName';
import { diffFlags, getPhoto, useParticipantClickHandler } from '@components/sidebarRight/tabs/adminRecentActions/utils';
const logEntriesMap = {
    'channelAdminLogEventActionChangeTitle': ({ action, isBroadcast }) => ({
        group: 'info',
        Message: () => i18n(isBroadcast ? 'AdminRecentActionMessage.ChangeTitleChannel' : 'AdminRecentActionMessage.ChangeTitleGroup'),
        ExpandableContent: () => <LogDiff added={action.new_value} removed={action.prev_value}/>
    }),
    'channelAdminLogEventActionChangeAbout': ({ action, isBroadcast }) => ({
        group: 'info',
        Message: () => i18n(isBroadcast ? 'AdminRecentActionMessage.ChangeAboutChannel' : 'AdminRecentActionMessage.ChangeAboutGroup'),
        ExpandableContent: () => <LogDiff added={action.new_value} removed={action.prev_value}/>
    }),
    'channelAdminLogEventActionChangeUsername': ({ action, isBroadcast }) => ({
        group: 'identity',
        Message: () => i18n(isBroadcast ? 'AdminRecentActionMessage.ChangeUsernameChannel' : 'AdminRecentActionMessage.ChangeUsernameGroup'),
        ExpandableContent: () => <LogDiff added={action.new_value} removed={action.prev_value}/>
    }),
    'channelAdminLogEventActionChangePhoto': ({ action, isBroadcast, isForum }) => ({
        group: 'media',
        Message: () => i18n(isBroadcast ? 'AdminRecentActionMessage.ChangePhotoChannel' : 'AdminRecentActionMessage.ChangePhotoGroup'),
        ExpandableContent: () => {
            var _a, _b;
            return (<LogDiff vertical added={((_a = action.new_photo) === null || _a === void 0 ? void 0 : _a._) === 'photo' && <ChatPhoto photo={action.new_photo} rounded isForum={isForum}/>} removed={((_b = action.prev_photo) === null || _b === void 0 ? void 0 : _b._) === 'photo' && <ChatPhoto photo={action.prev_photo} rounded isForum={isForum}/>}/>);
        }
    }),
    'channelAdminLogEventActionToggleInvites': ({ action }) => ({
        group: 'invites',
        Message: () => i18n('AdminRecentActionMessage.ToggleInvites'),
        ExpandableContent: () => (<BooleanKeyValue value={action.new_value}/>)
    }),
    'channelAdminLogEventActionToggleSignatures': ({ action }) => ({
        group: 'identity',
        Message: () => i18n('AdminRecentActionMessage.ToggleSignatures'),
        ExpandableContent: () => (<BooleanKeyValue value={action.new_value}/>)
    }),
    'channelAdminLogEventActionUpdatePinned': ({ channelId, action }) => ({
        group: 'pinned',
        Message: () => i18n('AdminRecentActionMessage.UpdatePinnedMessage'),
        ExpandableContent: () => {
            var _a, _b, _c;
            const photo = getPhoto(action.message);
            const justMessage = ((_a = action.message) === null || _a === void 0 ? void 0 : _a._) === 'message' ? action.message : undefined;
            const hasPhotoDiff = photo;
            const hasMessageDiff = justMessage === null || justMessage === void 0 ? void 0 : justMessage.message;
            const middleware = createMiddleware().get();
            const pinned = ((_b = action.message) === null || _b === void 0 ? void 0 : _b._) === 'message' && ((_c = action.message.pFlags) === null || _c === void 0 ? void 0 : _c.pinned);
            return <>
        <Show when={hasPhotoDiff}>
          <LogDiff vertical added={pinned && photo && <ChatPhoto photo={photo}/>} removed={!pinned && photo && <ChatPhoto photo={photo}/>}/>
        </Show>

        {(hasPhotoDiff && hasMessageDiff) && <Space amount='4px'/>}

        <Show when={hasMessageDiff}>
          <LogDiff added={pinned && justMessage && wrapRichText(justMessage.message, { entities: justMessage.entities, middleware })} removed={!pinned && justMessage && wrapRichText(justMessage.message, { entities: justMessage.entities, middleware })}/>
        </Show>

        <Space amount='8px'/>

        <PreviewMessageButtons channelId={channelId} added={pinned ? action.message : undefined} removed={pinned ? undefined : action.message} addedKey='AdminRecentActions.ViewPinned' removedKey='AdminRecentActions.ViewUnpinned'/>
      </>;
        }
    }),
    'channelAdminLogEventActionEditMessage': ({ channelId, action }) => ({
        group: 'messages',
        Message: () => i18n('AdminRecentActionMessage.EditedMessage'),
        ExpandableContent: () => {
            var _a, _b;
            const prevPhoto = getPhoto(action.prev_message);
            const newPhoto = getPhoto(action.new_message);
            const prevMessage = ((_a = action.prev_message) === null || _a === void 0 ? void 0 : _a._) === 'message' ? action.prev_message : undefined;
            const newMessage = ((_b = action.new_message) === null || _b === void 0 ? void 0 : _b._) === 'message' ? action.new_message : undefined;
            const hasPhotoDiff = (prevPhoto === null || prevPhoto === void 0 ? void 0 : prevPhoto.id) !== (newPhoto === null || newPhoto === void 0 ? void 0 : newPhoto.id);
            const hasMessageDiff = (prevMessage === null || prevMessage === void 0 ? void 0 : prevMessage.message) !== (newMessage === null || newMessage === void 0 ? void 0 : newMessage.message) || !deepEqual(prevMessage === null || prevMessage === void 0 ? void 0 : prevMessage.entities, newMessage === null || newMessage === void 0 ? void 0 : newMessage.entities);
            const middleware = createMiddleware().get();
            return <>
        <Show when={hasPhotoDiff}>
          <LogDiff vertical added={newPhoto && <ChatPhoto photo={newPhoto}/>} removed={prevPhoto && <ChatPhoto photo={prevPhoto}/>}/>
        </Show>

        <Show when={hasPhotoDiff && hasMessageDiff}>
          <Space amount='4px'/>
        </Show>

        <Show when={hasMessageDiff}>
          <LogDiff added={newMessage && wrapRichText(newMessage.message, { entities: newMessage.entities, middleware })} removed={prevMessage && wrapRichText(prevMessage.message, { entities: prevMessage.entities, middleware })}/>
        </Show>

        <Space amount='8px'/>

        <PreviewMessageButtons channelId={channelId} added={action.new_message} removed={action.prev_message} addedKey='AdminRecentActions.ViewUpdatedMessage' removedKey='AdminRecentActions.ViewPreviousMessage'/>
      </>;
        }
    }),
    'channelAdminLogEventActionDeleteMessage': ({ channelId, action }) => ({
        group: 'messages',
        Message: () => i18n('AdminRecentActionMessage.DeletedMessage'),
        ExpandableContent: () => {
            var _a, _b;
            const prevPhoto = getPhoto(action.message);
            const prevMessage = ((_a = action.message) === null || _a === void 0 ? void 0 : _a._) === 'message' ? structuredClone(action.message) : undefined;
            const hasPhotoDiff = prevPhoto;
            const hasMessageDiff = prevMessage === null || prevMessage === void 0 ? void 0 : prevMessage.message;
            const middleware = createMiddleware().get();
            if (prevMessage && ((_b = prevMessage.media) === null || _b === void 0 ? void 0 : _b._) === 'messageMediaPoll') {
                if (!prevMessage.media.poll.pFlags)
                    prevMessage.media.poll.pFlags = {};
                prevMessage.media.poll.pFlags.closed = true;
            }
            return <>
        <Show when={hasPhotoDiff}>
          <LogDiff vertical removed={prevPhoto && <ChatPhoto photo={prevPhoto}/>}/>
        </Show>

        {(hasPhotoDiff && hasMessageDiff) && <Space amount='4px'/>}

        <Show when={hasMessageDiff}>
          <LogDiff removed={prevMessage && wrapRichText(prevMessage.message, { entities: prevMessage.entities, middleware })}/>
        </Show>

        <Space amount='8px'/>

        <PreviewMessageButtons channelId={channelId} removed={prevMessage || action.message} removedKey='AdminRecentActions.ViewDeletedMessage'/>
      </>;
        }
    }),
    'channelAdminLogEventActionParticipantJoin': ({ isBroadcast }) => ({
        group: 'join',
        Message: () => i18n(isBroadcast ? 'AdminRecentActionMessage.ParticipantJoinedChannel' : 'AdminRecentActionMessage.ParticipantJoinedGroup')
    }),
    'channelAdminLogEventActionParticipantLeave': ({ isBroadcast }) => ({
        group: 'leave',
        Message: () => i18n(isBroadcast ? 'AdminRecentActionMessage.ParticipantLeftChannel' : 'AdminRecentActionMessage.ParticipantLeftGroup')
    }),
    'channelAdminLogEventActionParticipantInvite': ({ action }) => ({
        group: 'invites',
        Message: () => i18n('AdminRecentActionMessage.ParticipantInvited'),
        ExpandableContent: () => (<ParticipantKeyValue peerId={getParticipantPeerId(action.participant)}/>)
    }),
    'channelAdminLogEventActionParticipantToggleBan': ({ channelId, action }) => ({
        group: 'permissions',
        Message: () => i18n(isBannedParticipant(action.new_participant) ?
            'AdminRecentActionMessage.ParticipantBanned' :
            'AdminRecentActionMessage.ParticipantPermissionsToggled'),
        ExpandableContent: () => {
            var _a, _b, _c, _d;
            const { apiManagerProxy } = useHotReloadGuard();
            const prevBannedParticipant = ((_a = action.prev_participant) === null || _a === void 0 ? void 0 : _a._) === 'channelParticipantBanned' ? action.prev_participant : undefined;
            const newBannedParticipant = ((_b = action.new_participant) === null || _b === void 0 ? void 0 : _b._) === 'channelParticipantBanned' ? action.new_participant : undefined;
            const channel = apiManagerProxy.getChat(channelId);
            const removeDefaultRights = (rights) => (channel === null || channel === void 0 ? void 0 : channel._) === 'channel' && rights ?
                removeChatBannedRightsFromParticipant(channel, rights) :
                rights;
            const peerId = getParticipantPeerId(action.prev_participant || action.new_participant);
            const diff = diffFlags((_c = removeDefaultRights(prevBannedParticipant === null || prevBannedParticipant === void 0 ? void 0 : prevBannedParticipant.banned_rights)) === null || _c === void 0 ? void 0 : _c.pFlags, (_d = removeDefaultRights(newBannedParticipant === null || newBannedParticipant === void 0 ? void 0 : newBannedParticipant.banned_rights)) === null || _d === void 0 ? void 0 : _d.pFlags);
            return (<>
          <ParticipantKeyValue peerId={peerId}/>

          <Show when={!isBannedParticipant(action.new_participant)}>
            <Space amount='4px'/>

            <LogDiff 
            // yes, they need to be inversed here
            removed={diff.new.map(key => participantRightsMap[key])
                    .filter(Boolean).map(key => i18n(key))} added={diff.old.map(key => participantRightsMap[key])
                    .filter(Boolean).map(key => i18n(key))}/>
          </Show>
        </>);
        }
    }),
    'channelAdminLogEventActionParticipantToggleAdmin': ({ action, isBroadcast }) => ({
        group: 'permissions',
        Message: () => i18n('AdminRecentActionMessage.AdminToggled'),
        ExpandableContent: () => {
            const { PeerTitleTsx } = useHotReloadGuard();
            const prevParticipantRights = 'admin_rights' in action.prev_participant ? action.prev_participant.admin_rights : null;
            const newParticipantRights = 'admin_rights' in action.new_participant ? action.new_participant.admin_rights : null;
            const diff = diffFlags(prevParticipantRights === null || prevParticipantRights === void 0 ? void 0 : prevParticipantRights.pFlags, newParticipantRights === null || newParticipantRights === void 0 ? void 0 : newParticipantRights.pFlags);
            const peerId = getParticipantPeerId(action.prev_participant || action.new_participant);
            return <>
        <Show when={peerId}>
          <KeyValuePair label={i18n('AdminRecentActions.ChangedPermissionsToUser')} value={<PeerTitleTsx peerId={peerId} limitSymbols={limitPeerTitleSymbols}/>} onClick={useParticipantClickHandler(peerId)}/>
          <Space amount='4px'/>
        </Show>
        <LogDiff added={diff.new.map(key => i18n(resolveAdminRightFlagI18n(key, { isBroadcast })))} removed={diff.old.map(key => i18n(resolveAdminRightFlagI18n(key, { isBroadcast })))}/>
      </>;
        }
    }),
    'channelAdminLogEventActionChangeStickerSet': () => ({
        group: 'appearance',
        Message: () => i18n('AdminRecentActionMessage.ChangeStickerSet')
    }),
    'channelAdminLogEventActionTogglePreHistoryHidden': () => ({
        group: 'permissions',
        Message: () => i18n('AdminRecentActionMessage.TogglePreHistoryHidden')
    }),
    'channelAdminLogEventActionDefaultBannedRights': ({ action }) => ({
        group: 'permissions',
        Message: () => i18n('AdminRecentActionMessage.DefaultBannedRightsChanged'),
        ExpandableContent: () => {
            var _a, _b;
            const diff = diffFlags((_a = action.prev_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags, (_b = action.new_banned_rights) === null || _b === void 0 ? void 0 : _b.pFlags);
            return (<LogDiff 
            // yes, they need to be inversed here
            removed={diff.new.map(key => participantRightsMap[key])
                    .filter(Boolean).map(key => i18n(key))} added={diff.old.map(key => participantRightsMap[key])
                    .filter(Boolean).map(key => i18n(key))}/>);
        }
    }),
    'channelAdminLogEventActionStopPoll': ({ channelId, action }) => ({
        group: 'messages',
        Message: () => i18n('AdminRecentActionMessage.PollStopped'),
        ExpandableContent: () => (<PreviewMessageButtons channelId={channelId} removed={action.message} removedKey='AdminRecentActions.ViewStopped'/>)
    }),
    'channelAdminLogEventActionChangeLinkedChat': ({ action }) => ({
        group: 'links',
        Message: () => i18n('AdminRecentActionMessage.ChangeLinkedChat'),
        ExpandableContent: () => {
            const { PeerTitleTsx } = useHotReloadGuard();
            return (<KeyValuePair label={<I18nTsx key='DiscussionController.Channel.Title'/>} value={action.new_value ?
                    <PeerTitleTsx peerId={action.new_value.toPeerId(true)} limitSymbols={limitPeerTitleSymbols}/> :
                    i18n('AdminRecentActions.Disabled')}/>);
        }
    }),
    'channelAdminLogEventActionChangeLocation': ({ isBroadcast, action }) => ({
        group: 'location',
        Message: () => i18n(isBroadcast ? 'AdminRecentActionMessage.ChangeLocationChannel' : 'AdminRecentActionMessage.ChangeLocationGroup'),
        ExpandableContent: () => {
            var _a, _b;
            const prevLocation = ((_a = action.prev_value) === null || _a === void 0 ? void 0 : _a._) === 'channelLocation' ? action.prev_value : undefined;
            const newLocation = ((_b = action.new_value) === null || _b === void 0 ? void 0 : _b._) === 'channelLocation' ? action.new_value : undefined;
            return (<LogDiff added={newLocation === null || newLocation === void 0 ? void 0 : newLocation.address} removed={prevLocation === null || prevLocation === void 0 ? void 0 : prevLocation.address}/>);
        }
    }),
    'channelAdminLogEventActionToggleSlowMode': ({ action }) => ({
        group: 'permissions',
        Message: () => i18n('AdminRecentActionMessage.ToggleSlowMode'),
        ExpandableContent: () => (<KeyValuePair label={<I18nTsx key={'AdminRecentActions.SlowModeDuration'}/>} value={action.new_value ?
                wrapFormattedDuration(formatDuration(action.new_value)) :
                i18n('AdminRecentActions.Disabled')}/>)
    }),
    'channelAdminLogEventActionStartGroupCall': () => ({
        group: 'calls',
        Message: () => i18n('AdminRecentActionMessage.StartGroupCall')
    }),
    'channelAdminLogEventActionDiscardGroupCall': () => ({
        group: 'calls',
        Message: () => i18n('AdminRecentActionMessage.DiscardGroupCall')
    }),
    'channelAdminLogEventActionParticipantMute': ({ action }) => ({
        group: 'calls',
        Message: () => i18n('AdminRecentActionMessage.ParticipantMuted'),
        ExpandableContent: () => { var _a; return <ParticipantKeyValue peerId={getPeerId((_a = action.participant) === null || _a === void 0 ? void 0 : _a.peer)}/>; }
    }),
    'channelAdminLogEventActionParticipantUnmute': ({ action }) => ({
        group: 'calls',
        Message: () => i18n('AdminRecentActionMessage.ParticipantUnmuted'),
        ExpandableContent: () => { var _a; return <ParticipantKeyValue peerId={getPeerId((_a = action.participant) === null || _a === void 0 ? void 0 : _a.peer)}/>; }
    }),
    'channelAdminLogEventActionToggleGroupCallSetting': ({ action }) => ({
        group: 'calls',
        Message: () => i18n('AdminRecentActionMessage.ToggleGroupCallSetting'),
        ExpandableContent: () => (<BooleanKeyValue label={<I18nTsx key={'AdminRecentActions.JoinMuted'}/>} value={action.join_muted}/>)
    }),
    'channelAdminLogEventActionParticipantJoinByInvite': ({ action }) => ({
        group: 'join',
        Message: () => i18n('AdminRecentActionMessage.ParticipantJoinedByInvite'),
        ExpandableContent: () => <InviteKeyValue invite={action.invite}/>
    }),
    'channelAdminLogEventActionExportedInviteDelete': ({ action }) => ({
        group: 'invites',
        Message: () => i18n('AdminRecentActionMessage.ExportedInviteDeleted'),
        ExpandableContent: () => <InviteKeyValue invite={action.invite}/>
    }),
    'channelAdminLogEventActionExportedInviteRevoke': ({ action }) => ({
        group: 'invites',
        Message: () => i18n('AdminRecentActionMessage.ExportedInviteRevoked'),
        ExpandableContent: () => <InviteKeyValue invite={action.invite}/>
    }),
    'channelAdminLogEventActionExportedInviteEdit': ({ action }) => ({
        group: 'invites',
        Message: () => i18n('AdminRecentActionMessage.ExportedInviteEdited'),
        ExpandableContent: () => <InviteKeyValue invite={action.new_invite}/>
    }),
    'channelAdminLogEventActionParticipantVolume': ({ action }) => ({
        group: 'calls',
        Message: () => i18n('AdminRecentActionMessage.ParticipantVolumeChanged'),
        ExpandableContent: () => { var _a; return <ParticipantKeyValue peerId={getPeerId((_a = action.participant) === null || _a === void 0 ? void 0 : _a.peer)}/>; }
    }),
    'channelAdminLogEventActionChangeHistoryTTL': ({ action }) => ({
        group: 'messages',
        Message: () => i18n('AdminRecentActionMessage.ChangeHistoryTTL'),
        ExpandableContent: () => (<KeyValuePair label={<I18nTsx key={'AdminRecentActions.AutoDeleteTimer'}/>} value={action.new_value ?
                wrapFormattedDuration(formatDuration(action.new_value)) :
                i18n('AdminRecentActions.Disabled')}/>)
    }),
    'channelAdminLogEventActionParticipantJoinByRequest': ({ action }) => ({
        group: 'participants',
        Message: () => i18n('AdminRecentActionMessage.ParticipantJoinedByRequest'),
        ExpandableContent: () => (<ParticipantKeyValue label={i18n('AdminRecentActions.ApprovedBy')} peerId={action.approved_by.toPeerId()}/>)
    }),
    'channelAdminLogEventActionToggleNoForwards': ({ action }) => ({
        group: 'permissions',
        Message: () => action.new_value ?
            i18n('AdminRecentActionMessage.ToggleNoForwardsEnabled') :
            i18n('AdminRecentActionMessage.ToggleNoForwardsDisabled')
    }),
    'channelAdminLogEventActionSendMessage': ({ action, channelId }) => ({
        group: 'messages',
        Message: () => i18n('AdminRecentActionMessage.MessageSent'),
        ExpandableContent: () => (<PreviewMessageButtons channelId={channelId} added={action.message} addedKey='AdminRecentActions.ViewSentMessage'/>)
    }),
    'channelAdminLogEventActionChangeAvailableReactions': () => ({
        group: 'reactions',
        Message: () => i18n('AdminRecentActionMessage.ChangeAvailableReactions')
    }),
    'channelAdminLogEventActionChangeUsernames': () => ({
        group: 'identity',
        Message: () => i18n('AdminRecentActionMessage.ChangeUsernames')
    }),
    'channelAdminLogEventActionToggleForum': ({ action }) => ({
        group: 'forum',
        Message: () => i18n('AdminRecentActionMessage.ToggleForum'),
        ExpandableContent: () => (<BooleanKeyValue value={action.new_value}/>)
    }),
    'channelAdminLogEventActionCreateTopic': ({ action }) => ({
        group: 'topics',
        Message: () => i18n('AdminRecentActionMessage.TopicCreated'),
        ExpandableContent: () => (<LogDiff added={<TopicName topic={action.topic}/>}/>)
    }),
    'channelAdminLogEventActionEditTopic': ({ action }) => ({
        group: 'topics',
        Message: () => i18n('AdminRecentActionMessage.TopicEdited'),
        ExpandableContent: () => (<LogDiff added={<TopicName topic={action.new_topic}/>} removed={<TopicName topic={action.prev_topic}/>}/>)
    }),
    'channelAdminLogEventActionDeleteTopic': ({ action }) => ({
        group: 'topics',
        Message: () => i18n('AdminRecentActionMessage.TopicDeleted'),
        ExpandableContent: () => (<LogDiff removed={<TopicName topic={action.topic}/>}/>)
    }),
    'channelAdminLogEventActionPinTopic': ({ action }) => ({
        group: 'topics',
        Message: () => i18n(action.new_topic ? 'AdminRecentActionMessage.TopicPinned' : 'AdminRecentActionMessage.TopicUnpinned'),
        ExpandableContent: () => (<LogDiff added={action.new_topic ? <TopicName topic={action.new_topic}/> : undefined} removed={action.prev_topic ? <TopicName topic={action.prev_topic}/> : undefined}/>)
    }),
    'channelAdminLogEventActionToggleAntiSpam': ({ action }) => ({
        group: 'permissions',
        Message: () => i18n('AdminRecentActionMessage.ToggleAntiSpam'),
        ExpandableContent: () => (<BooleanKeyValue value={action.new_value}/>)
    }),
    'channelAdminLogEventActionChangePeerColor': () => ({
        group: 'appearance',
        Message: () => i18n('AdminRecentActionMessage.ChangePeerColor')
    }),
    'channelAdminLogEventActionChangeProfilePeerColor': () => ({
        group: 'appearance',
        Message: () => i18n('AdminRecentActionMessage.ChangeProfilePeerColor')
    }),
    'channelAdminLogEventActionChangeWallpaper': () => ({
        group: 'appearance',
        Message: () => i18n('AdminRecentActionMessage.ChangeWallpaper')
    }),
    'channelAdminLogEventActionChangeEmojiStatus': () => ({
        group: 'appearance',
        Message: () => i18n('AdminRecentActionMessage.ChangeEmojiStatus')
    }),
    'channelAdminLogEventActionChangeEmojiStickerSet': () => ({
        group: 'appearance',
        Message: () => i18n('AdminRecentActionMessage.ChangeEmojiStickerSet')
    }),
    'channelAdminLogEventActionToggleSignatureProfiles': ({ action }) => ({
        group: 'identity',
        Message: () => i18n('AdminRecentActionMessage.ToggleSignatureProfiles'),
        ExpandableContent: () => (<BooleanKeyValue value={action.new_value}/>)
    }),
    'channelAdminLogEventActionParticipantSubExtend': ({ action }) => ({
        group: 'participants',
        Message: () => i18n('AdminRecentActionMessage.ParticipantSubscriptionExtended'),
        ExpandableContent: () => (<ParticipantKeyValue peerId={getParticipantPeerId(action.new_participant)}/>)
    }),
    'channelAdminLogEventActionToggleAutotranslation': ({ action }) => ({
        group: 'translations',
        Message: () => i18n('AdminRecentActionMessage.ToggleAutoTranslation'),
        ExpandableContent: () => (<BooleanKeyValue value={action.new_value}/>)
    }),
    'channelAdminLogEventActionParticipantEditRank': ({ action }) => ({
        group: 'permissions',
        Message: () => i18n('AdminRecentActionMessage.ChangeRank')
    })
};
export const resolveLogEntry = ({ channelId, event, isBroadcast, isForum }) => {
    const resolver = logEntriesMap[event.action._];
    if (!resolver) {
        return null;
    }
    return resolver({ channelId, action: event.action, isBroadcast, isForum });
};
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
