import PopupDeleteMessages from '@components/popups/deleteMessages';
import showForwardPopup from '@components/popups/forward';
import {showSelectedMessagesReport} from '@components/popups/reportAd';
import PopupSendNow from '@components/popups/sendNow';

export const accumulateMapSet = (map) => {
  return [...map.values()].reduce((acc, v) => acc + v.size, 0);
};

export const buildForwardPeerMids = (selectedMids) => {
  const obj = {};
  for(const [fromPeerId, mids] of selectedMids) {
    obj[fromPeerId] = Array.from(mids).sort((a, b) => a - b);
  }
  return obj;
};

export const getAppNavigationController = () => {
  return import('@components/appNavigationController').then(({default: appNavigationController}) => appNavigationController);
};

const createPopup = (Popup, ...args) => {
  return import('@components/popups').then(({default: PopupElement}) => {
    PopupElement.createPopup(Popup, ...args);
  });
};

export const showDeleteMessagesPopup = (...args) => createPopup(PopupDeleteMessages, ...args);

export const showForwardMessagesPopup = (...args) => {
  return Promise.resolve(showForwardPopup(...args));
};

export const showReportMessagesPopup = (...args) => {
  return Promise.resolve(showSelectedMessagesReport(...args));
};

export const showSendNowPopup = (...args) => createPopup(PopupSendNow, ...args);
