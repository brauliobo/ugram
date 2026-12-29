export const TEST_RESEND_RPC = undefined;
export const TEST_NO_ACKS = false;
export const TEST_HTTP_DROPPING_REQUESTS = import.meta.env.VITE_MTPROTO_HAS_HTTP && false;
export const HTTP_POLLING_NEEDED_FOR_FILES = true;
export const CHECK_CONNECTION_MAX_PERIOD = TEST_HTTP_DROPPING_REQUESTS ? 0 : 15;
export const DRAIN_TIMEOUT = 10000;

export const NETWORKER_DELAYS = {
  client: {
    disconnectDelayMin: 7,
    disconnectDelayMax: 20,
    pingInterval: 2000,
    pingMaxTime: 5,
    connectionTimeout: 5000
  },
  file: {
    disconnectDelayMin: 10,
    disconnectDelayMax: 24,
    pingInterval: 3000,
    pingMaxTime: 7,
    connectionTimeout: 7500
  }
};

// * don't clean these messages in `cleanupSent`,
// * can ask the server to resend the response
export const RESEND_OPTIONS = {notContentRelated: true, noSchedule: true};
export const HTTP_WAIT_OPTIONS = {notContentRelated: true, canCleanup: true, longPoll: true};
