import {
  memoryDialogModel,
  memoryEntityModel,
  memoryMediaModel,
  memoryMessageModel,
  memoryPeerModel,
  memoryRichDocumentModel
} from './core';

const memoryNotificationModel = Object.freeze({
  isMuted: (settingsOrDialog) => Boolean(settingsOrDialog?.notifyMuted)
});

const memoryModel = Object.freeze({
  peer: memoryPeerModel,
  message: memoryMessageModel,
  media: memoryMediaModel,
  dialog: memoryDialogModel,
  entity: memoryEntityModel,
  richDocument: memoryRichDocumentModel,
  notification: memoryNotificationModel
});

export default memoryModel;
