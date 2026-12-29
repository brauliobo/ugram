import {getHexColorFromTelegramColor} from '@helpers/color';
import {isDeletedOrEmptyPeer} from '@helpers/isDeletedOrUnavailableError';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';

export function asProfileText(value) {
  if(value === undefined || value === null) return '';
  if(typeof value === 'string') return value;
  return value.textContent || String(value);
}

export function profilePeerKey(value) {
  return value?.toString?.() || String(value || '');
}

export function isProfileSelf(peerId, myId) {
  return profilePeerKey(peerId) === profilePeerKey(myId);
}

export function getProfilePeerName(peer) {
  if(!peer || isDeletedOrEmptyPeer(peer)) return '';
  if(peer.title) return peer.title;
  return [peer.first_name, peer.last_name].filter(Boolean).join(' ').trim();
}

export function getProfileInitials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export function isAnonymousPhoneNumber(phone, prefixes = ['888']) {
  if(!phone) return false;
  const digits = String(phone).replace(/\D/g, '');
  return prefixes.some((prefix) => digits.startsWith(String(prefix)));
}

/**
 * Radial glow emanating from behind the avatar for collectible emoji statuses,
 * matching official Telegram clients (center_color inside -> edge_color outside).
 */
export function getProfileHeaderStyle(peer) {
  const emojiStatus = peer?.emoji_status;
  if(emojiStatus?._ !== 'emojiStatusCollectible') return;
  if(emojiStatus.center_color === undefined || emojiStatus.edge_color === undefined) return;
  const center = getHexColorFromTelegramColor(emojiStatus.center_color);
  const edge = getHexColorFromTelegramColor(emojiStatus.edge_color);
  return {
    background: `radial-gradient(farthest-side at 50% var(--profile-avatar-center-y, 92px), ${center}, ${edge})`
  };
}

/**
 * Formats the peer ID and optional data center ID shown in profiles when
 * `settings.showPeerIds` is enabled.
 */
export function getProfilePeerIdDetails(peerId, peer, fullPeer, {showPeerIds, isTopic} = {}) {
  if(!showPeerIds || isTopic || peerId === undefined || peerId === null) return;
  let numericId;
  if(typeof peerId === 'number') {
    numericId = Math.abs(peerId);
  } else if(typeof peerId?.toUserId === 'function' && peerId?.isUser?.()) {
    numericId = Math.abs(peerId.toUserId());
  } else if(typeof peerId?.toChatId === 'function') {
    numericId = Math.abs(peerId.toChatId());
  } else if(peer?.id !== undefined) {
    numericId = Math.abs(Number(peer.id));
  } else {
    const parsed = Number(String(peerId).replace(/[^\d-]/g, ''));
    if(!Number.isNaN(parsed)) numericId = Math.abs(parsed);
  }
  if(!numericId) return;

  const photo = peer ? getPeerPhoto(peer) : undefined;
  const dcId = photo?._ === 'userProfilePhoto' && photo.pFlags?.personal ?
    fullPeer?.profile_photo?.dc_id :
    photo?.dc_id;

  return {
    id: String(numericId),
    dcId
  };
}

export function getProfileStatus(peer) {
  if(!peer || peer._ !== 'user') return '';
  if(peer.pFlags?.deleted) return 'last seen a long time ago';
  if(peer.pFlags?.bot) return 'Bot';
  if(peer.pFlags?.support) return 'Support';
  switch(peer.status?._) {
    case 'userStatusOnline':
      return 'online';
    case 'userStatusRecently':
      return 'last seen recently';
    case 'userStatusLastWeek':
      return 'last seen within a week';
    case 'userStatusLastMonth':
      return 'last seen within a month';
    case 'userStatusOffline': {
      const date = peer.status.was_online;
      if(!date) return 'last seen a long time ago';
      return `last seen ${new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(date * 1000))}`;
    }
    default:
      return 'last seen a long time ago';
  }
}

export function getProfileBirthdayDetails(birthday) {
  if(!birthday) return;
  const date = new Date(Date.UTC(birthday.year || 2000, birthday.month - 1, birthday.day));
  const label = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'long',
    year: birthday.year ? 'numeric' : undefined,
    timeZone: 'UTC'
  }).format(date);
  let age;
  if(birthday.year) {
    const today = new Date();
    age = today.getUTCFullYear() - birthday.year;
    const beforeBirthday = today.getUTCMonth() + 1 < birthday.month ||
      today.getUTCMonth() + 1 === birthday.month && today.getUTCDate() < birthday.day;
    if(beforeBirthday) age--;
  }
  return {
    age,
    isToday: new Date().getMonth() + 1 === birthday.month && new Date().getDate() === birthday.day,
    label: age === undefined ? label : `${label} (${age} years old)`
  };
}

export function getProfileMusicDetails(music) {
  if(!music) return;
  const audio = music.attributes?.find((attribute) => attribute._ === 'documentAttributeAudio');
  const filename = music.attributes?.find((attribute) => attribute._ === 'documentAttributeFilename');
  const performer = asProfileText(audio?.performer);
  const title = asProfileText(audio?.title) || asProfileText(filename?.file_name);
  return {
    performer,
    title,
    label: [performer, title].filter(Boolean).join(' — ')
  };
}

export function getProfilePinnedGifts(gifts) {
  return (gifts || []).filter((gift) => gift?.saved?.pFlags?.pinned_to_top || gift?.pFlags?.pinned_to_top);
}

export function getProfileStoryItems(peerStories) {
  const stories = peerStories?.stories || [];
  return stories.slice(-3).reverse().map((story) => ({
    id: story.id,
    isUnread: story.id > (peerStories.max_read_id || peerStories.maxReadId || 0),
    media: story.media
  }));
}
