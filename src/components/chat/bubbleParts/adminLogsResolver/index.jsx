var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { For, Show } from 'solid-js';
import { makeDateFromTimestamp } from '@helpers/date/makeDateFromTimestamp';
import formatDuration from '@helpers/formatDuration';
import { I18nTsx } from '@helpers/solid/i18n';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import { isBannedParticipant } from '@appManagers/utils/chats/isBannedParticipant';
import removeChatBannedRightsFromParticipant from '@appManagers/utils/chats/removeChatBannedRightsFromParticipant';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import I18n, { i18n } from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTelegramUrlToAnchor from '@lib/richTextProcessor/wrapTelegramUrlToAnchor';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { resolveAdminRightFlagI18n } from '@components/sidebarRight/tabs/adminRecentActions/adminRightsI18nResolver';
import { participantRightsMap } from '@components/sidebarRight/tabs/adminRecentActions/participantRightsMap';
import { TopicName } from '@components/sidebarRight/tabs/adminRecentActions/topicName';
import { diffFlags } from '@components/sidebarRight/tabs/adminRecentActions/utils';
import Space from '@components/space';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import { isMessage, linkColor } from '@components/chat/utils';
import { MinimalBubbleMessageContent } from '@components/chat/bubbleParts/minimalBubbleMessageContent';
import { Reply } from '@components/chat/bubbleParts/adminLogsResolver/reply';
import { createMessageCopyText, createMessageWithPreviousCopyText, createMultiLineCopyText, createPreviousValueCopyText, createSimpleServiceCopyText, createTwoPeerCopyText, extractAdminChanges, extractBanChanges, extractDefaultRightsChanges, formatDurationAsText, getDateTextForCopy } from '@components/chat/bubbleParts/adminLogsResolver/copyTextHelpers';
const defaultBubbleClass = 'can-have-tail has-fake-service is-forced-rounded';
function makeSimpleServiceEntry(key, peerId, event, makePeerTitle) {
    return {
        type: 'service',
        Content: () => i18n(key, [makePeerTitle(peerId)]),
        getCopyText: () => createSimpleServiceCopyText(event.date, peerId, (peerTitle) => I18n.format(key, true, [peerTitle]))
    };
}
function makeSimpleServiceEntryWithArgs(key, peerId, event, makePeerTitle, extraArgs) {
    return {
        type: 'service',
        Content: () => i18n(key, [makePeerTitle(peerId), ...extraArgs]),
        getCopyText: () => createSimpleServiceCopyText(event.date, peerId, (peerTitle) => I18n.format(key, true, [peerTitle, ...extraArgs]))
    };
}
function makeToggleServiceEntry(condition, trueKey, falseKey, peerId, event, makePeerTitle) {
    const key = condition ? trueKey : falseKey;
    return makeSimpleServiceEntry(key, peerId, event, makePeerTitle);
}
function makeTwoPeerServiceEntry(key, peerId, secondPeerId, event, makePeerTitle) {
    return {
        type: 'service',
        Content: () => i18n(key, [makePeerTitle(peerId), makePeerTitle(secondPeerId)]),
        getCopyText: () => createTwoPeerCopyText(event.date, peerId, secondPeerId, (peerTitle, secondTitle) => I18n.format(key, true, [peerTitle, secondTitle]))
    };
}
function makeDefaultMessageEntry(key, message, peerId, event, makePeerTitle) {
    return {
        type: 'default',
        message,
        ServiceContent: () => i18n(key, [makePeerTitle(peerId)]),
        getCopyText: () => createMessageCopyText(event.date, peerId, message, (peerTitle) => I18n.format(key, true, [peerTitle]))
    };
}
function makeTopicServiceEntry(key, topic, peerId, event, makePeerTitle) {
    return {
        type: 'service',
        Content: () => <I18nTsx key={key} args={[makePeerTitle(peerId), <TopicName topic={topic}/>]}/>,
        getCopyText: () => createSimpleServiceCopyText(event.date, peerId, (peerTitle) => {
            const topicTitle = topic._ === 'forumTopicDeleted' ? '' : topic.title;
            return I18n.format(key, true, [peerTitle, topicTitle]);
        })
    };
}
function makeDurationToggleServiceEntry(enabledKey, disabledKey, durationValue, peerId, event, makePeerTitle) {
    const key = durationValue ? enabledKey : disabledKey;
    return {
        type: 'service',
        Content: () => {
            if (durationValue) {
                const duration = wrapFormattedDuration(formatDuration(durationValue));
                return i18n(key, [makePeerTitle(peerId), duration]);
            }
            else {
                return i18n(key, [makePeerTitle(peerId)]);
            }
        },
        getCopyText: () => __awaiter(this, void 0, void 0, function* () {
            const { getPeerTitle } = useHotReloadGuard();
            const dateText = getDateTextForCopy(event.date);
            const peerTitle = yield getPeerTitle({ peerId, plainText: true });
            if (durationValue) {
                const duration = formatDurationAsText(durationValue);
                const text = I18n.format(key, true, [peerTitle, duration]);
                return { text: `${text} [${dateText}]` };
            }
            else {
                const text = I18n.format(key, true, [peerTitle]);
                return { text: `${text} [${dateText}]` };
            }
        })
    };
}
function makeRankServiceEntry(action, event, makePeerTitle) {
    let key;
    if (action.user_id === event.user_id) {
        if (action.new_rank) {
            key = action.prev_rank ? 'EventLogRankSelfEdit' : 'EventLogRankSelfAdd';
        }
        else {
            key = 'EventLogRankSelfRemove';
        }
    }
    else {
        if (action.new_rank) {
            key = action.prev_rank ? 'EventLogRankEdit' : 'EventLogRankAdd';
        }
        else {
            key = 'EventLogRankRemove';
        }
    }
    const adminPeerId = event.user_id.toPeerId(false);
    const targetPeerId = action.user_id.toPeerId(false);
    const prevRank = action.prev_rank || '';
    const newRank = action.new_rank || '';
    return {
        type: 'service',
        Content: () => i18n(key, [makePeerTitle(adminPeerId), makePeerTitle(targetPeerId), prevRank, newRank]),
        getCopyText: () => createTwoPeerCopyText(event.date, adminPeerId, targetPeerId, (peerTitle, secondTitle) => I18n.format(key, true, [peerTitle, secondTitle, prevRank, newRank]))
    };
}
const adminLogsMap = {
    'channelAdminLogEventActionChangeTitle': ({ isBroadcast, action, peerId, makePeerTitle, event }) => makeSimpleServiceEntryWithArgs(isBroadcast ? 'AdminLog.ChangeTitleChannel' : 'AdminLog.ChangeTitleGroup', peerId, event, makePeerTitle, [action.new_value]),
    'channelAdminLogEventActionChangeAbout': ({ isBroadcast, action, event, peerId, makePeerTitle, makeMessagePeerTitle, isOut }) => {
        const key = isBroadcast ? 'AdminLog.ChangeAboutChannel' : 'AdminLog.ChangeAboutGroup';
        return {
            type: 'regular',
            bubbleClass: defaultBubbleClass,
            Content: () => {
                return (<>
            <div class='service-msg'>
              <I18nTsx key={key} args={[makePeerTitle(peerId)]}/>
            </div>
            <MinimalBubbleMessageContent date={makeDateFromTimestamp(event.date)} name={isOut ? null : makeMessagePeerTitle(peerId)}>
              {wrapRichText(action.new_value)}
              <Space amount='0.5rem'/>
              <Reply colorPeerId={peerId} title={i18n('AdminRecentActions.PreviousDescription')} text={action.prev_value}/>
            </MinimalBubbleMessageContent>
          </>);
            },
            getCopyText: () => createPreviousValueCopyText(event.date, peerId, (peerTitle) => I18n.format(key, true, [peerTitle]), action.new_value, action.prev_value, () => I18n.format('AdminRecentActions.PreviousDescription', true))
        };
    },
    'channelAdminLogEventActionChangeUsername': ({ isBroadcast, event, action, peerId, makePeerTitle, makeMessagePeerTitle, isOut }) => {
        const key = action.new_value ?
            (isBroadcast ? 'AdminLog.ChangeLinkChannel' : 'AdminLog.ChangeLinkGroup') :
            (isBroadcast ? 'AdminLog.RemovedLinkChannel' : 'AdminLog.RemovedLinkGroup');
        return {
            type: 'regular',
            bubbleClass: defaultBubbleClass,
            Content: () => {
                const anchor = (() => {
                    if (!action.new_value)
                        return;
                    const link = `t.me/${action.new_value}`;
                    const anchor = wrapTelegramUrlToAnchor(link);
                    anchor.textContent = link;
                    return anchor;
                })();
                return (<>
            <div class='service-msg'>
              <I18nTsx key={key} args={[makePeerTitle(peerId)]}/>
            </div>
            <MinimalBubbleMessageContent date={makeDateFromTimestamp(event.date)} name={isOut ? null : makeMessagePeerTitle(peerId)}>
              <Show when={anchor}>
                {anchor}
                <Space amount='0.5rem'/>
              </Show>
              <Show when={action.prev_value}>
                <Reply colorPeerId={peerId} title={i18n('AdminRecentActions.PreviousLink')} text={`https://t.me/${action.prev_value}`}/>
              </Show>
            </MinimalBubbleMessageContent>
          </>);
            },
            getCopyText: () => createMultiLineCopyText(event.date, peerId, (peerTitle, dateText) => {
                const previousLabel = I18n.format('AdminRecentActions.PreviousLink', true);
                const lines = [`${I18n.format(key, true, [peerTitle])} [${dateText}]`];
                if (action.new_value) {
                    lines.push(`https://t.me/${action.new_value}`);
                }
                if (action.prev_value) {
                    lines.push(`${previousLabel}: https://t.me/${action.prev_value}`);
                }
                return lines;
            })
        };
    },
    'channelAdminLogEventActionChangePhoto': ({ isBroadcast, peerId, makePeerTitle, event }) => makeSimpleServiceEntry(isBroadcast ? 'AdminLog.ChangePhotoChannel' : 'AdminLog.ChangePhotoGroup', peerId, event, makePeerTitle),
    'channelAdminLogEventActionToggleInvites': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.ToggleInvitesEnabled', 'AdminLog.ToggleInvitesDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionToggleSignatures': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.ToggleSignaturesEnabled', 'AdminLog.ToggleSignaturesDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionUpdatePinned': ({ action, peerId, makePeerTitle, event }) => {
        var _a;
        if (!isMessage(action.message))
            return null;
        const pinned = action.message._ === 'message' && ((_a = action.message.pFlags) === null || _a === void 0 ? void 0 : _a.pinned);
        const key = pinned ? 'AdminLog.PinnedMessage' : 'AdminLog.UnpinnedMessage';
        return makeDefaultMessageEntry(key, action.message, peerId, event, makePeerTitle);
    },
    'channelAdminLogEventActionEditMessage': ({ action, peerId, makePeerTitle, event }) => {
        if (!isMessage(action.new_message))
            return null;
        const key = 'AdminLog.EditedMessage';
        return {
            type: 'default',
            message: action.new_message,
            colorPeerId: peerId,
            originalMessage: isMessage(action.prev_message) ? action.prev_message : null,
            ServiceContent: () => i18n(key, [makePeerTitle(peerId)]),
            getCopyText: () => createMessageWithPreviousCopyText(event.date, peerId, action.new_message, action.prev_message, (peerTitle) => I18n.format(key, true, [peerTitle]), () => I18n.format('AdminRecentActions.PreviousMessage', true))
        };
    },
    'channelAdminLogEventActionDeleteMessage': ({ action, peerId, makePeerTitle, event }) => isMessage(action.message) ? makeDefaultMessageEntry('AdminLog.DeletedMessage', action.message, peerId, event, makePeerTitle) : null,
    'channelAdminLogEventActionParticipantJoin': ({ isBroadcast, peerId, makePeerTitle, event }) => makeSimpleServiceEntry(isBroadcast ? 'AdminLog.ParticipantJoinedChannel' : 'AdminLog.ParticipantJoinedGroup', peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantLeave': ({ isBroadcast, peerId, makePeerTitle, event }) => makeSimpleServiceEntry(isBroadcast ? 'AdminLog.ParticipantLeftChannel' : 'AdminLog.ParticipantLeftGroup', peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantInvite': ({ peerId, action, makePeerTitle, event }) => makeTwoPeerServiceEntry('AdminLog.ParticipantInvited', peerId, getParticipantPeerId(action.participant), event, makePeerTitle),
    'channelAdminLogEventActionParticipantToggleBan': ({ event, action, channelId, peerId, makeMessagePeerTitle, makePeerTitle, isOut }) => ({
        type: 'regular',
        bubbleClass: defaultBubbleClass,
        Content: () => {
            var _a, _b, _c, _d;
            const isBanned = isBannedParticipant(action.new_participant);
            const { apiManagerProxy } = useHotReloadGuard();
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
            const removed = diff.new.map(key => participantRightsMap[key])
                .filter(Boolean).map(key => i18n(key));
            const added = diff.old.map(key => participantRightsMap[key])
                .filter(Boolean).map(key => i18n(key));
            return (<>
          <MinimalBubbleMessageContent date={makeDateFromTimestamp(event.date)} name={isOut ? null : makeMessagePeerTitle(peerId)}>
            <Show when={isBanned}>
              <I18nTsx key={username ? 'AdminLog.ParticipantBannedUsername' : 'AdminLog.ParticipantBanned'} args={[linkColor(makePeerTitle(participantPeerId)), username ? linkColor(`@${username}`) : '']}/>
            </Show>
            <Show when={!isBanned}>
              <I18nTsx key={username ? 'AdminLog.ParticipantPermissionsToggledUsername' : 'AdminLog.ParticipantPermissionsToggled'} args={[linkColor(makePeerTitle(participantPeerId)), username ? linkColor(`@${username}`) : '']}/>
            </Show>
            <Show when={!isBanned}>
              <Space amount='0.5rem'/>
              <For each={added}>
                {key => <div>+ {key}</div>}
              </For>
              <For each={removed}>
                {key => <div>- {key}</div>}
              </For>
            </Show>
          </MinimalBubbleMessageContent>
        </>);
        },
        getCopyText: () => __awaiter(void 0, void 0, void 0, function* () {
            const dateText = getDateTextForCopy(event.date);
            const { apiManagerProxy, getPeerTitle } = useHotReloadGuard();
            const { isBanned, participantPeerId, added, removed } = extractBanChanges(action, channelId, apiManagerProxy);
            const participantName = yield getPeerTitle({ peerId: participantPeerId, plainText: true });
            const adminName = yield getPeerTitle({ peerId, plainText: true });
            const lines = [`${adminName} [${dateText}]`];
            lines.push(I18n.format(isBanned ? 'AdminLog.ParticipantBanned' : 'AdminLog.ParticipantPermissionsToggled', true, [participantName]));
            added.forEach(perm => lines.push(`+ ${perm}`));
            removed.forEach(perm => lines.push(`- ${perm}`));
            return { text: lines.join('\n') };
        })
    }),
    'channelAdminLogEventActionParticipantToggleAdmin': ({ event, action, peerId, makePeerTitle, makeMessagePeerTitle, isBroadcast, isOut }) => ({
        type: 'regular',
        bubbleClass: defaultBubbleClass,
        Content: () => {
            const { apiManagerProxy } = useHotReloadGuard();
            const prevParticipantRights = 'admin_rights' in action.prev_participant ? action.prev_participant.admin_rights : null;
            const newParticipantRights = 'admin_rights' in action.new_participant ? action.new_participant.admin_rights : null;
            const diff = diffFlags(prevParticipantRights === null || prevParticipantRights === void 0 ? void 0 : prevParticipantRights.pFlags, newParticipantRights === null || newParticipantRights === void 0 ? void 0 : newParticipantRights.pFlags);
            const participantPeerId = getParticipantPeerId(action.prev_participant || action.new_participant);
            const participantUser = apiManagerProxy.getUser(participantPeerId.toUserId());
            const username = (participantUser === null || participantUser === void 0 ? void 0 : participantUser.username) || '';
            const added = diff.new.map(key => i18n(resolveAdminRightFlagI18n(key, { isBroadcast })));
            const removed = diff.old.map(key => i18n(resolveAdminRightFlagI18n(key, { isBroadcast })));
            return (<>
          <MinimalBubbleMessageContent date={makeDateFromTimestamp(event.date)} name={isOut ? null : makeMessagePeerTitle(peerId)}>
            <I18nTsx key={username ? 'AdminLog.AdminPermissionsChangedUsername' : 'AdminLog.AdminPermissionsChanged'} args={[linkColor(makePeerTitle(participantPeerId)), username ? linkColor(`@${username}`) : '']}/>
            <Space amount='0.5rem'/>
            <For each={added}>
              {key => <div>+ {key}</div>}
            </For>
            <For each={removed}>
              {key => <div>- {key}</div>}
            </For>
          </MinimalBubbleMessageContent>
        </>);
        },
        getCopyText: () => __awaiter(void 0, void 0, void 0, function* () {
            const dateText = getDateTextForCopy(event.date);
            const { apiManagerProxy, getPeerTitle } = useHotReloadGuard();
            const { participantPeerId, added, removed } = extractAdminChanges(action, apiManagerProxy, isBroadcast);
            const participantName = yield getPeerTitle({ peerId: participantPeerId, plainText: true });
            const adminName = yield getPeerTitle({ peerId, plainText: true });
            const lines = [`${adminName} [${dateText}]`];
            lines.push(I18n.format('AdminLog.AdminPermissionsChanged', true, [participantName]));
            added.forEach(perm => lines.push(`+ ${perm}`));
            removed.forEach(perm => lines.push(`- ${perm}`));
            return { text: lines.join('\n') };
        })
    }),
    'channelAdminLogEventActionChangeStickerSet': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeStickerSet', peerId, event, makePeerTitle),
    'channelAdminLogEventActionTogglePreHistoryHidden': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.TogglePreHistoryHiddenEnabled', 'AdminLog.TogglePreHistoryHiddenDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionDefaultBannedRights': ({ event, action, peerId, makeMessagePeerTitle, isOut }) => ({
        type: 'regular',
        bubbleClass: defaultBubbleClass,
        Content: () => {
            var _a, _b;
            const diff = diffFlags((_a = action.prev_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags, (_b = action.new_banned_rights) === null || _b === void 0 ? void 0 : _b.pFlags);
            const added = diff.old.map(key => participantRightsMap[key])
                .filter(Boolean).map(key => i18n(key));
            const removed = diff.new.map(key => participantRightsMap[key])
                .filter(Boolean).map(key => i18n(key));
            return (<>
          <MinimalBubbleMessageContent date={makeDateFromTimestamp(event.date)} name={isOut ? null : makeMessagePeerTitle(peerId)}>
            <I18nTsx key={'AdminLog.DefaultBannedRightsChanged'}/>
            <Space amount='0.5rem'/>
            <For each={added}>
              {key => <div>+ {key}</div>}
            </For>
            <For each={removed}>
              {key => <div>- {key}</div>}
            </For>
          </MinimalBubbleMessageContent>
        </>);
        },
        getCopyText: () => __awaiter(void 0, void 0, void 0, function* () {
            const { getPeerTitle } = useHotReloadGuard();
            const dateText = getDateTextForCopy(event.date);
            const peerTitle = yield getPeerTitle({ peerId, plainText: true });
            const { added, removed } = extractDefaultRightsChanges(action);
            const lines = [`${peerTitle} [${dateText}]`];
            lines.push(I18n.format('AdminLog.DefaultBannedRightsChanged', true, [peerTitle]));
            added.forEach(perm => lines.push(`+ ${perm}`));
            removed.forEach(perm => lines.push(`- ${perm}`));
            return { text: lines.join('\n') };
        })
    }),
    'channelAdminLogEventActionStopPoll': ({ action, peerId, makePeerTitle, event }) => isMessage(action.message) ? makeDefaultMessageEntry('AdminLog.PollStopped', action.message, peerId, event, makePeerTitle) : null,
    'channelAdminLogEventActionChangeLinkedChat': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeLinkedChat', peerId, event, makePeerTitle),
    'channelAdminLogEventActionChangeLocation': ({ isBroadcast, peerId, makePeerTitle, event }) => makeSimpleServiceEntry(isBroadcast ? 'AdminLog.ChangeLocationChannel' : 'AdminLog.ChangeLocationGroup', peerId, event, makePeerTitle),
    'channelAdminLogEventActionToggleSlowMode': ({ action, peerId, makePeerTitle, event }) => makeDurationToggleServiceEntry('AdminLog.ToggleSlowModeSet', 'AdminLog.ToggleSlowModeDisabled', action.new_value, peerId, event, makePeerTitle),
    'channelAdminLogEventActionStartGroupCall': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.StartGroupCall', peerId, event, makePeerTitle),
    'channelAdminLogEventActionDiscardGroupCall': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.DiscardGroupCall', peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantMute': ({ peerId, action, makePeerTitle, event }) => {
        var _a;
        return makeTwoPeerServiceEntry('AdminLog.ParticipantMuted', getPeerId((_a = action.participant) === null || _a === void 0 ? void 0 : _a.peer), peerId, event, makePeerTitle);
    },
    'channelAdminLogEventActionParticipantUnmute': ({ peerId, action, makePeerTitle, event }) => {
        var _a;
        return makeTwoPeerServiceEntry('AdminLog.ParticipantUnmuted', getPeerId((_a = action.participant) === null || _a === void 0 ? void 0 : _a.peer), peerId, event, makePeerTitle);
    },
    'channelAdminLogEventActionToggleGroupCallSetting': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.join_muted, 'AdminLog.ToggleGroupCallSettingEnabled', 'AdminLog.ToggleGroupCallSettingDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantJoinByInvite': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ParticipantJoinedByInvite', peerId, event, makePeerTitle),
    'channelAdminLogEventActionExportedInviteDelete': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ExportedInviteDeleted', peerId, event, makePeerTitle),
    'channelAdminLogEventActionExportedInviteRevoke': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ExportedInviteRevoked', peerId, event, makePeerTitle),
    'channelAdminLogEventActionExportedInviteEdit': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ExportedInviteEdit', peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantVolume': ({ peerId, action, makePeerTitle, event }) => {
        var _a;
        return makeTwoPeerServiceEntry('AdminLog.ParticipantVolumeChanged', getPeerId((_a = action.participant) === null || _a === void 0 ? void 0 : _a.peer), peerId, event, makePeerTitle);
    },
    'channelAdminLogEventActionChangeHistoryTTL': ({ action, peerId, makePeerTitle, event }) => makeDurationToggleServiceEntry('AdminLog.ChangeHistoryTTLEnabled', 'AdminLog.ChangeHistoryTTLDisabled', action.new_value, peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantJoinByRequest': ({ peerId, action, makePeerTitle, event }) => makeTwoPeerServiceEntry('AdminLog.ParticipantJoinedByRequest', peerId, action.approved_by.toPeerId(), event, makePeerTitle),
    'channelAdminLogEventActionToggleNoForwards': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.ToggleNoForwardsEnabled', 'AdminLog.ToggleNoForwardsDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionSendMessage': ({ action, peerId, makePeerTitle, event }) => isMessage(action.message) ? makeDefaultMessageEntry('AdminLog.MessageSent', action.message, peerId, event, makePeerTitle) : null,
    'channelAdminLogEventActionChangeAvailableReactions': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeAvailableReactions', peerId, event, makePeerTitle),
    'channelAdminLogEventActionChangeUsernames': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeUsernames', peerId, event, makePeerTitle),
    'channelAdminLogEventActionToggleForum': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.ToggleForumEnabled', 'AdminLog.ToggleForumDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionCreateTopic': ({ peerId, action, makePeerTitle, event }) => makeTopicServiceEntry('AdminLog.TopicCreated', action.topic, peerId, event, makePeerTitle),
    'channelAdminLogEventActionEditTopic': ({ peerId, action, makePeerTitle, event }) => makeTopicServiceEntry('AdminLog.TopicEdited', action.new_topic, peerId, event, makePeerTitle),
    'channelAdminLogEventActionDeleteTopic': ({ peerId, action, makePeerTitle, event }) => makeTopicServiceEntry('AdminLog.TopicDeleted', action.topic, peerId, event, makePeerTitle),
    'channelAdminLogEventActionPinTopic': ({ action, peerId, makePeerTitle, event }) => {
        const pinned = !!action.new_topic;
        const key = pinned ? 'AdminLog.TopicPinned' : 'AdminLog.TopicUnpinned';
        const topic = action.new_topic ? action.new_topic : action.prev_topic;
        return makeTopicServiceEntry(key, topic, peerId, event, makePeerTitle);
    },
    'channelAdminLogEventActionToggleAntiSpam': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.ToggleAntiSpamEnabled', 'AdminLog.ToggleAntiSpamDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionChangePeerColor': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangePeerColor', peerId, event, makePeerTitle),
    'channelAdminLogEventActionChangeProfilePeerColor': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeProfilePeerColor', peerId, event, makePeerTitle),
    'channelAdminLogEventActionChangeWallpaper': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeWallpaper', peerId, event, makePeerTitle),
    'channelAdminLogEventActionChangeEmojiStatus': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeEmojiStatus', peerId, event, makePeerTitle),
    'channelAdminLogEventActionChangeEmojiStickerSet': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ChangeEmojiStickerSet', peerId, event, makePeerTitle),
    'channelAdminLogEventActionToggleSignatureProfiles': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.ToggleSignatureProfilesEnabled', 'AdminLog.ToggleSignatureProfilesDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantSubExtend': ({ peerId, makePeerTitle, event }) => makeSimpleServiceEntry('AdminLog.ParticipantSubscriptionExtended', peerId, event, makePeerTitle),
    'channelAdminLogEventActionToggleAutotranslation': ({ action, peerId, makePeerTitle, event }) => makeToggleServiceEntry(action.new_value, 'AdminLog.ToggleAutoTranslationEnabled', 'AdminLog.ToggleAutoTranslationDisabled', peerId, event, makePeerTitle),
    'channelAdminLogEventActionParticipantEditRank': ({ action, makePeerTitle, event }) => makeRankServiceEntry(action, event, makePeerTitle)
};
export const resolveAdminLog = (args) => {
    const { event } = args;
    const resolver = adminLogsMap[event.action._];
    if (!resolver) {
        return null;
    }
    return resolver(Object.assign(Object.assign({}, args), { action: event.action }));
};
