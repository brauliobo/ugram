import error from './error.js';
import localSettings from '@/backends/shared/localSettings/defaults';
import {validateModel} from '@backend/model/contract.js';
import auth from './auth.js';
import call from './call.js';
import chatInvite from './chatInvite.js';
import dialog from './dialog.js';
import entity from './entity.js';
import gift from './gift.js';
import input from './input/index.js';
import keyboard from './keyboard.js';
import media from './media.js';
import message from './message.js';
import notification from './notification.js';
import participant from './participant.js';
import payment from './payment.js';
import peer from './peer.js';
import poll from './poll.js';
import privacy from './privacy.js';
import reaction from './reaction.js';
import richDocument from './richDocument.js';
import story from './story.js';
import wallpaper from './wallpaper.js';

const telegramModel = validateModel(Object.freeze({
  error,
  peer,
  message,
  media,
  dialog,
  entity,
  richDocument,
  reaction,
  participant,
  privacy,
  story,
  gift,
  payment,
  call,
  keyboard,
  auth,
  poll,
  notification,
  chatInvite,
  localSettings,
  wallpaper,
  input
}));

export {
  auth,
  call,
  chatInvite,
  dialog,
  entity,
  gift,
  input,
  keyboard,
  media,
  message,
  notification,
  participant,
  payment,
  peer,
  poll,
  privacy,
  reaction,
  richDocument,
  story,
  wallpaper
};

export default telegramModel;
