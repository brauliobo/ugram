import {NotificationSoundKind} from '@backend/model/kinds.js';
import isMutedUtil from '@appManagers/utils/notify/isMuted';

const SOUND_KIND_MAP = Object.freeze({
  notificationSoundDefault: NotificationSoundKind.DEFAULT,
  notificationSoundNone: NotificationSoundKind.NONE,
  notificationSoundRingtone: NotificationSoundKind.RINGTONE,
  notificationSoundLocal: NotificationSoundKind.LOCAL
});

export default Object.freeze({
  soundKind: (sound) => (sound && SOUND_KIND_MAP[sound._]) || NotificationSoundKind.UNKNOWN,
  isMuted: (settings) => !!isMutedUtil(settings),
  isNotifyPeer: (entity) => entity?._ === 'notifyPeer',
  isSavedRingtones: (entity) => entity?._ === 'account.savedRingtones',
  isReactionNotificationsFromAll: (entity) => entity?._ === 'reactionNotificationsFromAll'
});
