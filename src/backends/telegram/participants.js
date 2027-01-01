import {ParticipantsFilterKind} from '@backend/model/input.js';
import {ParticipantRole} from '@backend/model/kinds.js';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import {chatPeerId, peerRefFromId, userPeerId} from './model/values';
import {fromAdminRights, fromRestrictions, toAdminRights, toRestrictions} from './rights';

const PARTICIPANTS_FILTER_MAP = Object.freeze({
  [ParticipantsFilterKind.ADMINS]: 'channelParticipantsAdmins',
  [ParticipantsFilterKind.RECENT]: 'channelParticipantsRecent',
  [ParticipantsFilterKind.SEARCH]: 'channelParticipantsSearch',
  [ParticipantsFilterKind.KICKED]: 'channelParticipantsKicked',
  [ParticipantsFilterKind.BANNED]: 'channelParticipantsBanned',
  [ParticipantsFilterKind.BOTS]: 'channelParticipantsBots',
  [ParticipantsFilterKind.MENTIONS]: 'channelParticipantsMentions',
  [ParticipantsFilterKind.CONTACTS]: 'channelParticipantsContacts'
});

export function toParticipantsFilter({filterKind, query}) {
  const _ = PARTICIPANTS_FILTER_MAP[filterKind];
  if(!_) throw new Error(`Unknown participants filter: ${filterKind}`);
  return query === undefined ? {_} : {_, q: query};
}

function role(participant) {
  if(!participant) return ParticipantRole.EMPTY;
  switch(participant._) {
    case 'channelParticipantCreator':
    case 'chatParticipantCreator':
      return ParticipantRole.CREATOR;
    case 'channelParticipantAdmin':
    case 'chatParticipantAdmin':
      return ParticipantRole.ADMIN;
    case 'channelParticipantBanned':
      return ParticipantRole.BANNED;
    case 'channelParticipantLeft':
      return ParticipantRole.LEFT;
    case 'channelParticipant':
    case 'channelParticipantSelf':
    case 'chatParticipant':
      return ParticipantRole.MEMBER;
    default:
      return ParticipantRole.EMPTY;
  }
}

export function fromParticipant(member) {
  if(!member) return;
  return {
    peerId: getParticipantPeerId(member),
    role: role(member),
    channel: member._.startsWith('channelParticipant'),
    self: member._ === 'channelParticipantSelf' || !!member.pFlags?.self,
    left: member._ === 'channelParticipantLeft' || !!member.pFlags?.left,
    canEdit: !!member.pFlags?.can_edit,
    date: member.date,
    rank: member.rank,
    invitedBy: userPeerId(member.inviter_id),
    promotedBy: userPeerId(member.promoted_by),
    removedBy: userPeerId(member.kicked_by),
    subscriptionUntil: member.subscription_until_date,
    adminRights: fromAdminRights(member.admin_rights),
    restrictions: fromRestrictions(member.banned_rights)
  };
}

export function toMember(member) {
  if(typeof member !== 'object') return member;
  const {peerId, role, date, rank, self, channel, invitedBy, promotedBy, removedBy, canEdit, left} = member;
  const base = {user_id: peerId.toUserId(), date, rank, inviter_id: invitedBy?.toUserId()};
  switch(role) {
    case ParticipantRole.BANNED:
      return {
        _: 'channelParticipantBanned', peer: peerRefFromId(peerId), date, pFlags: {left},
        kicked_by: removedBy?.toUserId(), banned_rights: toRestrictions(member.restrictions)
      };
    case ParticipantRole.LEFT:
      return {_: 'channelParticipantLeft', peer: peerRefFromId(peerId)};
    case ParticipantRole.CREATOR:
    case ParticipantRole.ADMIN: {
      const creator = role === ParticipantRole.CREATOR;
      if(!channel) return {...base, _: creator ? 'chatParticipantCreator' : 'chatParticipantAdmin'};
      return {
        ...base, _: creator ? 'channelParticipantCreator' : 'channelParticipantAdmin',
        pFlags: {self, can_edit: canEdit}, promoted_by: promotedBy?.toUserId(),
        admin_rights: toAdminRights(member.adminRights)
      };
    }
    case ParticipantRole.MEMBER:
      return {...base, _: channel ? (self ? 'channelParticipantSelf' : 'channelParticipant') : 'chatParticipant',
        subscription_until_date: member.subscriptionUntil};
    default:
      throw new Error('Unknown participant role');
  }
}

export function fromParticipantUpdate(update) {
  return {
    chatPeerId: chatPeerId(update.channel_id ?? update.chat_id),
    userPeerId: userPeerId(update.user_id),
    previous: fromParticipant(update.prev_participant),
    next: fromParticipant(update.new_participant)
  };
}

function fromAdminLog(event) {
  const {action} = event;
  const entry = {...event, peerId: userPeerId(event.user_id)};
  switch(action._) {
    case 'channelAdminLogEventActionParticipantToggleAdmin':
    case 'channelAdminLogEventActionParticipantSubExtend':
    case 'channelAdminLogEventActionParticipantToggleBan':
      entry.action = {...action,
        prev_participant: fromParticipant(action.prev_participant),
        new_participant: fromParticipant(action.new_participant)
      };
      break;
    case 'channelAdminLogEventActionParticipantInvite':
      entry.action = {...action, participant: fromParticipant(action.participant)};
      break;
    case 'channelAdminLogEventActionDefaultBannedRights':
      entry.action = {...action,
        prev_banned_rights: fromRestrictions(action.prev_banned_rights),
        new_banned_rights: fromRestrictions(action.new_banned_rights)
      };
      break;
  }
  return entry;
}

export function fromAdminLogs(page) {
  return {...page, items: page.items.map(fromAdminLog)};
}
