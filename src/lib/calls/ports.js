let callDevicePreferencesPort = null;
let callAudioAssetPort = null;
let groupCallAudioAssetPort = null;
let pttControllerPort = null;

export function registerCallDevicePreferencesPort(port) {
  if(!port || typeof port.getPrefs !== 'function' || typeof port.clearStaleDevice !== 'function') {
    throw new Error('Call device preferences port must implement getPrefs and clearStaleDevice');
  }
  callDevicePreferencesPort = port;
  return () => {
    if(callDevicePreferencesPort === port) {
      callDevicePreferencesPort = null;
    }
  };
}

export function getCallDevicePreferencesPort() {
  if(!callDevicePreferencesPort) {
    throw new Error('Call device preferences port has not been registered');
  }
  return callDevicePreferencesPort;
}

export function registerCallAudioAssetPort(getAudioAsset) {
  if(typeof getAudioAsset !== 'function') {
    throw new Error('Call audio asset port must be a function');
  }
  callAudioAssetPort = getAudioAsset;
  return () => {
    if(callAudioAssetPort === getAudioAsset) {
      callAudioAssetPort = null;
    }
  };
}

export function getCallAudioAssetPort() {
  if(!callAudioAssetPort) {
    throw new Error('Call audio asset port has not been registered');
  }
  return callAudioAssetPort;
}

export function registerGroupCallAudioAssetPort(getAudioAsset) {
  if(typeof getAudioAsset !== 'function') {
    throw new Error('Group call audio asset port must be a function');
  }
  groupCallAudioAssetPort = getAudioAsset;
  return () => {
    if(groupCallAudioAssetPort === getAudioAsset) {
      groupCallAudioAssetPort = null;
    }
  };
}

export function getGroupCallAudioAssetPort() {
  if(!groupCallAudioAssetPort) {
    throw new Error('Group call audio asset port has not been registered');
  }
  return groupCallAudioAssetPort;
}

export function registerPttControllerPort(createPttController) {
  if(typeof createPttController !== 'function') {
    throw new Error('PTT controller port must be a function');
  }
  pttControllerPort = createPttController;
  return () => {
    if(pttControllerPort === createPttController) {
      pttControllerPort = null;
    }
  };
}

export function getPttControllerPort() {
  if(!pttControllerPort) {
    throw new Error('PTT controller port has not been registered');
  }
  return pttControllerPort;
}
