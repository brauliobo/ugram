import PopupWebAppLocationAccess from '@components/popups/webAppLocationAccess';
import appSidebarRight from '@components/sidebarRight';
import {appImManager} from '@lib/appImManagerInstance';
import rootScope from '@lib/rootScope';
import {dispatchWebViewEvent, getBotId, getBotPeerId} from './helpers';

const LOCATION_PERMISSION_KEY = 'locationPermission';

async function queryGeolocationPermission() {
  try {
    return await navigator.permissions?.query?.({name: 'geolocation'});
  } catch{
    return undefined;
  }
}

export function createLocationHandlers(webApp) {
  let isPopupOpen = false;

  const sendCurrentLocation = () => {
    if(!navigator.geolocation?.getCurrentPosition) {
      dispatchWebViewEvent(webApp, 'location_requested', {available: false});
      return;
    }
    navigator.geolocation.getCurrentPosition((pos) => {
      dispatchWebViewEvent(webApp, 'location_requested', {
        available: true,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        altitude: pos.coords.altitude ?? null,
        course: pos.coords.heading ?? null,
        speed: pos.coords.speed ?? null,
        horizontal_accuracy: pos.coords.accuracy ?? null,
        vertical_accuracy: pos.coords.altitudeAccuracy ?? null,
        course_accuracy: null,
        speed_accuracy: null
      });
    }, () => {
      dispatchWebViewEvent(webApp, 'location_requested', {available: false});
    });
  };

  return {
    handlers: {
      web_app_check_location: async() => {
        if(!navigator.geolocation) {
          dispatchWebViewEvent(webApp, 'location_checked', {available: false});
          return;
        }
        const browserPermission = await queryGeolocationPermission();
        if(browserPermission?.state === 'denied') {
          dispatchWebViewEvent(webApp, 'location_checked', {available: false});
          return;
        }
        const botId = getBotId(webApp);
        const botPermission = await webApp.managers.appBotsManager.readBotInternalStorage(
          botId,
          LOCATION_PERMISSION_KEY
        );
        dispatchWebViewEvent(webApp, 'location_checked', {
          available: true,
          access_requested: botPermission != null,
          access_granted: botPermission === 'true'
        });
      },

      web_app_open_location_settings: async() => {
        const botId = getBotId(webApp);
        const botPermission = await webApp.managers.appBotsManager.readBotInternalStorage(
          botId,
          LOCATION_PERMISSION_KEY
        );
        if(botPermission == null) return;
        const botPeerId = getBotPeerId(webApp);
        if(botPeerId !== undefined) {
          appImManager.setInnerPeer({peerId: botPeerId});
          appSidebarRight.toggleSidebar(true);
        }
      },

      web_app_request_location: async() => {
        if(!navigator.geolocation) {
          dispatchWebViewEvent(webApp, 'location_requested', {available: false});
          return;
        }
        const botId = getBotId(webApp);
        const botPeerId = getBotPeerId(webApp);
        const botPermission = await webApp.managers.appBotsManager.readBotInternalStorage(
          botId,
          LOCATION_PERMISSION_KEY
        );
        if(botPermission == null) {
          if(isPopupOpen) return;
          isPopupOpen = true;
          const popup = new PopupWebAppLocationAccess({
            botId: botPeerId,
            myId: rootScope.myId
          });
          popup.addEventListener('finish', async(result) => {
            isPopupOpen = false;
            const allowed = !!result;
            await webApp.managers.appBotsManager.writeBotInternalStorage(
              botId,
              LOCATION_PERMISSION_KEY,
              String(allowed)
            );
            if(allowed) {
              sendCurrentLocation();
            } else {
              dispatchWebViewEvent(webApp, 'location_requested', {available: false});
            }
          });
          return;
        }
        if(botPermission === 'true') {
          sendCurrentLocation();
        } else {
          dispatchWebViewEvent(webApp, 'location_requested', {available: false});
        }
      }
    },
    cleanup: () => {
      isPopupOpen = false;
    }
  };
}
