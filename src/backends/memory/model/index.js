import {PeerStatusKind} from '@backend/model/kinds.js';
import {
  memoryAuthModel,
  memoryDialogModel,
  memoryEntityModel,
  memoryInputModel,
  memoryMediaModel,
  memoryMessageModel,
  memoryNotificationModel,
  memoryPeerModel
} from './core';

const STATUS_KINDS = Object.freeze({
  online: PeerStatusKind.ONLINE,
  offline: PeerStatusKind.OFFLINE,
  recently: PeerStatusKind.RECENTLY,
  lastWeek: PeerStatusKind.LAST_WEEK,
  lastMonth: PeerStatusKind.LAST_MONTH
});

const memoryModel = Object.freeze({
  peer: Object.freeze({
    ...memoryPeerModel,
    statusKind: (peerOrStatus) =>
      STATUS_KINDS[typeof peerOrStatus === 'string' ? peerOrStatus : peerOrStatus?.status] || PeerStatusKind.EMPTY
  }),
  message: memoryMessageModel,
  media: memoryMediaModel,
  dialog: Object.freeze({
    ...memoryDialogModel,
    isPinned: (dialog) => Boolean(dialog?.flags?.pinned),
    isUnreadMark: (dialog) => Boolean(dialog?.flags?.unreadMark)
  }),
  entity: memoryEntityModel,
  auth: memoryAuthModel,
  notification: memoryNotificationModel,
  input: memoryInputModel
});

export default memoryModel;
