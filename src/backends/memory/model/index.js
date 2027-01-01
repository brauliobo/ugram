import localSettings from '@/backends/shared/localSettings/defaults';
import {BackendErrorKind, PeerStatusKind} from '@backend/model/kinds.js';
import autoDownload from '@/backends/shared/localSettings/autoDownload';
import localWallPaper from '@/backends/shared/localSettings/wallPaper';
import {
  memoryAuthModel,
  memoryDialogModel,
  memoryEntityModel,
  memoryInputModel,
  memoryMediaModel,
  memoryMessageModel,
  memoryNotificationModel,
  memoryParticipantModel,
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
  error: Object.freeze({
    kind: () => BackendErrorKind.UNKNOWN,
    retryAfterSeconds: () => undefined
  }),
  peer: Object.freeze({
    ...memoryPeerModel,
    statusKind: (peerOrStatus) =>
      STATUS_KINDS[typeof peerOrStatus === 'string' ? peerOrStatus : peerOrStatus?.status] || PeerStatusKind.EMPTY,
    statusSortKey: (peerOrStatus) => {
      const status = typeof peerOrStatus === 'string' ? peerOrStatus : peerOrStatus?.status;
      switch(status) {
        case 'online': return 5;
        case 'offline': return 4;
        case 'recently': return 3;
        case 'lastWeek': return 2;
        case 'lastMonth': return 1;
        default: return 0;
      }
    },
    lastSeenAt: () => undefined
  }),
  message: memoryMessageModel,
  media: memoryMediaModel,
  gift: Object.freeze({
    wrap: (gift) => gift,
    fromMessage: (message) => message.serviceAction?.gift,
    fromWebPage: (webPage) => webPage.gift
  }),
  dialog: Object.freeze({
    ...memoryDialogModel,
    isPinned: (dialog) => Boolean(dialog?.flags?.pinned),
    isUnreadMark: (dialog) => Boolean(dialog?.flags?.unreadMark)
  }),
  entity: memoryEntityModel,
  auth: memoryAuthModel,
  notification: memoryNotificationModel,
  input: memoryInputModel,
  participant: memoryParticipantModel,
  privacy: autoDownload,
  localSettings,
  wallpaper: localWallPaper
});

export default memoryModel;
