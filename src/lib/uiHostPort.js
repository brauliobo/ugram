let navigationPort = null;
let lockScreenPort = null;
let notificationPort = null;

export function registerNavigationPort(port) {
  if(!port || typeof port.reload !== 'function' || typeof port.navigateToUrl !== 'function') {
    throw new Error('Navigation port must implement reload and navigateToUrl');
  }
  navigationPort = port;
  return () => {
    if(navigationPort === port) {
      navigationPort = null;
    }
  };
}

export function getNavigationPort() {
  if(!navigationPort) {
    throw new Error('Navigation port has not been registered');
  }
  return navigationPort;
}

export function registerLockScreenPort(port) {
  if(!port || typeof port.lock !== 'function' || typeof port.unlock !== 'function') {
    throw new Error('Lock screen port must implement lock and unlock');
  }
  lockScreenPort = port;
  return () => {
    if(lockScreenPort === port) {
      lockScreenPort = null;
    }
  };
}

export function getLockScreenPort() {
  if(!lockScreenPort) {
    throw new Error('Lock screen port has not been registered');
  }
  return lockScreenPort;
}

export function registerNotificationPort(port) {
  notificationPort = port;
  return () => {
    if(notificationPort === port) {
      notificationPort = null;
    }
  };
}

export function getNotificationPort() {
  if(!notificationPort) {
    throw new Error('Notification port has not been registered');
  }
  return notificationPort;
}
