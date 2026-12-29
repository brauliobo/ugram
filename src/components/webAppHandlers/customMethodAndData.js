import {dispatchWebViewEvent, getBotId} from './helpers';

function parseCustomMethodResult(rawResult) {
  if(rawResult === undefined) return undefined;
  if(rawResult && typeof rawResult === 'object' && typeof rawResult.data === 'string') {
    try {
      return JSON.parse(rawResult.data);
    } catch{
      return rawResult.data;
    }
  }
  return rawResult;
}

export function createCustomMethodAndDataHandlers(webApp) {
  return {
    web_app_invoke_custom_method: async(payload = {}) => {
      const {req_id, method, params} = payload;
      const botId = getBotId(webApp);
      let result;
      let error;
      try {
        const rawResult = await webApp.managers.appAttachMenuBotsManager.invokeWebViewCustomMethod(
          botId,
          method,
          params
        );
        result = parseCustomMethodResult(rawResult);
      } catch(err) {
        error = err?.type || err?.message || 'UNKNOWN_ERROR';
      }
      const eventData = error !== undefined ?
        {req_id, error} :
        {req_id, result};
      dispatchWebViewEvent(webApp, 'custom_method_invoked', eventData);
    },

    web_app_data_send: (payload = {}) => {
      const {data} = payload;
      if(!webApp.webViewOptions?.isSimpleWebView || webApp.webViewOptions?.fromSwitchWebView) {
        return;
      }
      const botId = getBotId(webApp);
      webApp.forceHide?.();
      return webApp.managers.appAttachMenuBotsManager.sendWebViewData(
        botId,
        webApp.webViewOptions.buttonText,
        data
      );
    },

    web_app_device_storage_save_key: async({req_id, key, value} = {}) => {
      const botId = getBotId(webApp);
      const error = await webApp.managers.appBotsManager.writeBotDeviceStorage(botId, key, value);
      if(error) {
        dispatchWebViewEvent(webApp, 'device_storage_failed', {req_id, error});
      } else {
        dispatchWebViewEvent(webApp, 'device_storage_key_saved', {req_id});
      }
    },

    web_app_device_storage_get_key: async({req_id, key} = {}) => {
      const botId = getBotId(webApp);
      const value = await webApp.managers.appBotsManager.readBotDeviceStorage(botId, key);
      dispatchWebViewEvent(webApp, 'device_storage_key_received', {
        req_id,
        value: value ?? null
      });
    },

    web_app_device_storage_clear: async({req_id} = {}) => {
      const botId = getBotId(webApp);
      await webApp.managers.appBotsManager.clearBotDeviceStorage(botId);
      dispatchWebViewEvent(webApp, 'device_storage_cleared', {req_id});
    },

    web_app_secure_storage_save_key: ({req_id} = {}) => {
      dispatchWebViewEvent(webApp, 'secure_storage_failed', {req_id, error: 'UNSUPPORTED'});
    },

    web_app_secure_storage_get_key: ({req_id} = {}) => {
      dispatchWebViewEvent(webApp, 'secure_storage_failed', {req_id, error: 'UNSUPPORTED'});
    },

    web_app_secure_storage_restore_key: ({req_id} = {}) => {
      dispatchWebViewEvent(webApp, 'secure_storage_failed', {req_id, error: 'UNSUPPORTED'});
    },

    web_app_secure_storage_clear: ({req_id} = {}) => {
      dispatchWebViewEvent(webApp, 'secure_storage_failed', {req_id, error: 'UNSUPPORTED'});
    },

    web_app_biometry_get_info: () => {
      dispatchWebViewEvent(webApp, 'biometry_info_received', {
        available: false,
        access_requested: false,
        access_granted: false,
        token_saved: false,
        device_id: ''
      });
    },

    web_app_add_to_home_screen: () => {
      dispatchWebViewEvent(webApp, 'home_screen_failed', {error: 'UNSUPPORTED'});
    },

    web_app_check_home_screen: () => {
      dispatchWebViewEvent(webApp, 'home_screen_checked', {status: 'unsupported'});
    },

    web_app_open_scan_qr_popup: () => {
      dispatchWebViewEvent(webApp, 'scan_qr_popup_closed', {});
    }
  };
}
