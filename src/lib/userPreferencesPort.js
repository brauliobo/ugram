let userPreferencesPort = null;

export function registerUserPreferencesPort(port) {
  if(!port) {
    throw new Error('User preferences port must be provided');
  }
  userPreferencesPort = port;
  return () => {
    if(userPreferencesPort === port) {
      userPreferencesPort = null;
    }
  };
}

export function getUserPreferencesPort() {
  if(!userPreferencesPort) {
    throw new Error('User preferences port has not been registered');
  }
  return userPreferencesPort;
}

export function getOptionalUserPreferencesPort() {
  return userPreferencesPort;
}
